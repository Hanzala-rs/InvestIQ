"""PR #23 review: score quantised before labelling; concurrent writers serialised."""

import datetime as dt
import threading
from decimal import Decimal
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.orm import Session

from pipeline.rules.loader import RuleSet
from pipeline.scoring.composer import CompositeScore
from pipeline.scoring.signals import log_signals

pytestmark = pytest.mark.db

RULES = RuleSet.model_validate(
    {
        "version": "t1",
        "effective_from": dt.date(2026, 1, 1),
        "signals": {"s": {"series_id": "S", "transform": "level"}},
        "rule_groups": ["banks"],
        "sector_map": {},
        "factor_weights": {"macro": 1.0},
        "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
        "rules": [{"id": "b", "rule_group": "banks", "signal": "s",
                   "direction": "tailwind", "weight": 1.0, "note": "n"}],
    }
)  # fmt: skip
ROWS = sa.text("SELECT signal, score FROM signals_log")


@pytest.fixture
def engine(scratch_db_url: str):  # type: ignore[no-untyped-def]
    cfg = Config(str(Path(__file__).resolve().parents[2] / "backend" / "alembic.ini"))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    eng = sa.create_engine(scratch_db_url)
    yield eng
    eng.dispose()


@pytest.mark.parametrize(
    ("total", "score", "signal"),
    [(39.99999, Decimal("40.0000"), "neutral"), (59.99999, Decimal("60.0000"), "tailwind")],
)
def test_label_uses_stored_score(
    engine: sa.Engine, total: float, score: Decimal, signal: str
) -> None:
    with Session(engine) as s:
        log_signals(s, RULES, {"banks": CompositeScore("banks", total, {}, "t1")})
        s.commit()
        assert s.execute(ROWS).all() == [(signal, score)]


def test_second_writer_waits_then_inserts_nothing(engine: sa.Engine) -> None:
    comps = {"banks": CompositeScore("banks", 70.0, {}, "t1")}
    out: list[object] = []
    with Session(engine) as a, Session(engine) as b:
        assert log_signals(a, RULES, comps) == 1  # A holds the lock, uncommitted
        b.execute(sa.text("SET lock_timeout = '10s'"))

        def run_b() -> None:
            try:
                out.append(log_signals(b, RULES, comps))
            except Exception as e:
                out.append(e)

        t = threading.Thread(target=run_b)
        t.start()
        t.join(0.5)
        assert t.is_alive()  # B is blocked on A's lock
        a.commit()
        t.join(15)
        assert out == [0]
        b.commit()
        assert len(a.execute(ROWS).all()) == 1
