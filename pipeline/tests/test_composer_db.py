"""Composer writes against a fresh migrated database (`scratch_db_url` from the root conftest)."""

import datetime as dt
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.orm import Session

from pipeline.rules.loader import RuleSet
from pipeline.scoring.composer import CompositeScore, write_sector_scores

pytestmark = pytest.mark.db

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "backend" / "alembic.ini"
AS_OF = dt.date(2026, 12, 15)
RULES = RuleSet.model_validate(
    {
        "version": "t1",
        "effective_from": dt.date(2026, 1, 1),
        "signals": {"s": {"series_id": "S", "transform": "level"}},
        "rule_groups": ["banks", "cement"],
        "sector_map": {"COMMERCIAL BANKS": "banks", "CEMENT": "cement"},
        "factor_weights": {"macro": 1.0},
        "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
        "rules": [
            {"id": f"{g}_s", "rule_group": g, "signal": "s", "direction": "tailwind",
             "weight": 1.0, "note": "n"}
            for g in ("banks", "cement")
        ],
    }
)  # fmt: skip
COMPONENTS = {"macro": {"score": 61.25, "weight": 1.0, "settings": {"window": 36},
                        "components": {"banks_s": {"z": 0.45}}}}  # fmt: skip
COMPOSITES = {
    "banks": CompositeScore("banks", 61.25, COMPONENTS, "t1"),
    "cement": CompositeScore("cement", None, {"macro": {"weight": 1.0, "missing": "x"}}, "t1"),
}


@pytest.fixture
def session(scratch_db_url: str) -> Iterator[Session]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    try:
        with Session(engine) as s:
            s.execute(
                sa.text(
                    "INSERT INTO sectors (name, rule_group) VALUES "
                    "('COMMERCIAL BANKS', 'unmapped'), ('CEMENT', 'unmapped'), "
                    "('REAL ESTATE INVESTMENT TRUST', 'unmapped')"
                )
            )
            yield s
    finally:
        engine.dispose()


def rows(s: Session) -> list[tuple[object, ...]]:
    sql = (
        "SELECT sc.date, se.name, sc.rule_version, sc.total, sc.components FROM sector_scores sc "
        "JOIN sectors se ON se.id = sc.sector_id ORDER BY se.name"
    )
    return [tuple(r) for r in s.execute(sa.text(sql))]


def test_writes_mapped_sectors_with_totals_and_is_idempotent(session: Session) -> None:
    # CEMENT is mapped but has no total; the REIT sector isn't in sector_map: both skipped.
    assert write_sector_scores(session, AS_OF, RULES, COMPOSITES) == 1
    first = rows(session)
    assert len(first) == 1
    date, name, version, total, components = first[0]
    assert (date, name, version, float(str(total))) == (AS_OF, "COMMERCIAL BANKS", "t1", 61.25)
    assert components == COMPONENTS

    assert write_sector_scores(session, AS_OF, RULES, COMPOSITES) == 1
    assert rows(session) == first


def test_rerun_overwrites_same_key(session: Session) -> None:
    write_sector_scores(session, AS_OF, RULES, COMPOSITES)
    newer = {"banks": CompositeScore("banks", 70.0, {"macro": {"score": 70.0}}, "t1")}
    write_sector_scores(session, AS_OF, RULES, newer)
    assert [(r[3], r[4]) for r in rows(session)] == [(70, {"macro": {"score": 70.0}})]


def all_rows(s: Session) -> list[tuple[object, ...]]:
    sql = "SELECT date, sector_id, rule_version FROM sector_scores ORDER BY 1, 2, 3"
    return [tuple(r) for r in s.execute(sa.text(sql))]


def test_explicit_none_total_deletes_only_that_key(session: Session) -> None:
    banks = {"banks": CompositeScore("banks", 61.25, COMPONENTS, "t1")}
    other_version = RULES.model_copy(update={"version": "t0"})
    write_sector_scores(session, AS_OF, RULES, banks)
    write_sector_scores(session, AS_OF - dt.timedelta(days=1), RULES, banks)
    write_sector_scores(session, AS_OF, other_version,
                        {"banks": CompositeScore("banks", 50.0, {}, "t0")})  # fmt: skip
    before = all_rows(session)
    assert len(before) == 3

    gone = {"banks": CompositeScore("banks", None, {}, "t1")}
    assert write_sector_scores(session, AS_OF, RULES, gone) == 0
    after = all_rows(session)
    assert [r for r in before if r not in after] == [(AS_OF, before[1][1], "t1")]
    assert len(after) == 2  # other date and other rule_version untouched


def test_absent_group_keeps_existing_row(session: Session) -> None:
    write_sector_scores(session, AS_OF, RULES, COMPOSITES)
    first = rows(session)
    assert write_sector_scores(session, AS_OF, RULES, {}) == 0
    assert (
        write_sector_scores(
            session, AS_OF, RULES, {"cement": CompositeScore("cement", None, {}, "t1")}
        )
        == 0
    )
    assert rows(session) == first


@pytest.mark.parametrize("bad_key", ["cement", "steel"])
def test_bad_keys_write_nothing(session: Session, bad_key: str) -> None:
    write_sector_scores(session, AS_OF, RULES, COMPOSITES)
    first = rows(session)
    composites = {
        "banks": CompositeScore("banks", 99.0, {}, "t1"),  # valid, listed first
        bad_key: CompositeScore("banks", 10.0, {}, "t1"),  # swapped / unknown key
    }
    with pytest.raises(ValueError, match="rule group"):
        write_sector_scores(session, AS_OF, RULES, composites)
    assert rows(session) == first
