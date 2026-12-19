"""signals_log / signal_outcomes writes against a fresh migrated database."""

import datetime as dt
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from pipeline.rules.loader import RuleSet
from pipeline.scoring.composer import CompositeScore
from pipeline.scoring.signals import log_signals, record_outcome

pytestmark = pytest.mark.db

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "backend" / "alembic.ini"
GROUPS = ("banks", "cement", "power")
RULES = RuleSet.model_validate(
    {
        "version": "t1",
        "effective_from": dt.date(2026, 1, 1),
        "signals": {"s": {"series_id": "S", "transform": "level"}},
        "rule_groups": list(GROUPS),
        "sector_map": {},
        "factor_weights": {"macro": 1.0},
        "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
        "rules": [
            {"id": f"{g}_s", "rule_group": g, "signal": "s", "direction": "tailwind",
             "weight": 1.0, "note": "n"}
            for g in GROUPS
        ],
    }
)  # fmt: skip


def comps(**totals: float | None) -> dict[str, CompositeScore]:
    return {g: CompositeScore(g, t, {}, "t1") for g, t in totals.items()}


@pytest.fixture
def session(scratch_db_url: str) -> Iterator[Session]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    try:
        with Session(engine) as s:
            yield s
    finally:
        engine.dispose()


def rows(s: Session) -> list[tuple[object, ...]]:
    sql = "SELECT id, entity, signal, score, rule_version FROM signals_log ORDER BY id"
    return [(i, e, sig, float(str(sc)), v) for i, e, sig, sc, v in s.execute(sa.text(sql))]


def test_logs_label_changes_only(session: Session) -> None:
    assert log_signals(session, RULES, comps(banks=70.5, cement=30.0, power=None)) == 2
    session.commit()
    first = rows(session)
    assert [r[1:] for r in first] == [
        ("banks", "tailwind", 70.5, "t1"),
        ("cement", "headwind", 30.0, "t1"),
    ]
    # Same labels (different scores) insert nothing.
    assert log_signals(session, RULES, comps(banks=65.0, cement=35.0)) == 0
    # cement flips to neutral: one new row, old rows untouched.
    assert log_signals(session, RULES, comps(banks=70.5, cement=50.0)) == 1
    session.commit()
    after = rows(session)
    assert after[:2] == first
    assert after[2][1:] == ("cement", "neutral", 50.0, "t1")


@pytest.mark.parametrize(
    "bad",
    [
        {"banks": CompositeScore("cement", 70.0, {}, "t1")},
        {"autos": CompositeScore("autos", 70.0, {}, "t1")},
        {"banks": CompositeScore("banks", 70.0, {}, "t0")},
        {"banks": CompositeScore("banks", 70.0, {}, "t1"),
         "cement": CompositeScore("cement", 101.0, {}, "t1")},
    ],
)  # fmt: skip
def test_invalid_composites_write_nothing(session: Session, bad: dict[str, CompositeScore]) -> None:
    with pytest.raises(ValueError):
        log_signals(session, RULES, bad)
    assert rows(session) == []


def test_record_outcome(session: Session) -> None:
    log_signals(session, RULES, comps(banks=70.0))
    session.commit()
    signal_id = rows(session)[0][0]
    assert isinstance(signal_id, int)
    record_outcome(session, signal_id, "1m", 0.0123)
    session.commit()
    got = session.execute(sa.text("SELECT signal_id, horizon, value FROM signal_outcomes")).one()
    assert (got[0], got[1], float(str(got[2]))) == (signal_id, "1m", 0.0123)

    with pytest.raises(ValueError, match="horizon"):
        record_outcome(session, signal_id, "2m", 0.1)
    with pytest.raises(ValueError, match="value"):
        record_outcome(session, signal_id, "3m", float("nan"))
    with pytest.raises(IntegrityError):
        record_outcome(session, signal_id, "1m", 0.5)
