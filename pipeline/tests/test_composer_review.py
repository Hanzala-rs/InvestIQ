"""Regression tests for Codex's PR #22 findings 2-4, written from the public contract only."""

import datetime as dt
import math
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.orm import Session

from pipeline.rules.loader import RuleSet
from pipeline.scoring.composer import CompositeScore, compose, write_sector_scores
from pipeline.scoring.macro import FactorScore

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "backend" / "alembic.ini"
D, D2 = dt.date(2026, 12, 15), dt.date(2026, 12, 16)


def ruleset(version: str = "v1", weight: float = 1.0) -> RuleSet:
    return RuleSet.model_validate(
        {
            "version": version,
            "effective_from": dt.date(2026, 1, 1),
            "signals": {"s": {"series_id": "S", "transform": "level"}},
            "rule_groups": ["a", "b"],
            "sector_map": {"SECTOR A": "a", "SECTOR B": "b"},
            "factor_weights": {"macro": weight},
            "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
            "rules": [
                {"id": f"{g}_s", "rule_group": g, "signal": "s", "direction": "tailwind",
                 "weight": 1.0, "note": "n"}
                for g in ("a", "b")
            ],
        }
    )  # fmt: skip


def fs(entity: str, score: float | None, version: str = "v1") -> FactorScore:
    return FactorScore(entity, score, {f"{entity}_s": {"z": 0.5}}, version, {"window": 36})


def cs(group: str, total: float | None, version: str = "v1") -> CompositeScore:
    return CompositeScore(group, total, {"macro": {"score": total, "weight": 1.0}}, version)


# Finding 2: group keys must match the entity / rule_group and be a known rule group.


@pytest.mark.parametrize(
    "factor",
    [
        {"a": fs("b", 80.0)},  # Codex's swap: b's score keyed under a
        {"a": fs("a", 80.0), "b": fs("a", 20.0)},
        {"zzz": fs("zzz", 80.0)},  # unknown group
        {"a": fs("a", 80.0), "zzz": fs("a", 80.0)},
    ],
)
def test_compose_rejects_mismatched_or_unknown_group(factor: dict[str, FactorScore]) -> None:
    with pytest.raises(ValueError):
        compose(ruleset(), {"macro": factor})


def test_compose_accepts_matching_groups() -> None:
    out = compose(ruleset(), {"macro": {"a": fs("a", 80.0), "b": fs("b", 20.0)}})
    assert (out["a"].total, out["b"].total) == (80.0, 20.0)
    assert out["a"].rule_group == "a" and out["b"].rule_group == "b"


# Finding 3: non-finite / out-of-range scores rejected; weights normalised.


@pytest.mark.parametrize("bad", [120.0, -0.1, 100.0001, math.nan, math.inf, -math.inf])
def test_compose_rejects_invalid_score(bad: float) -> None:
    with pytest.raises(ValueError):
        compose(ruleset(), {"macro": {"a": fs("a", bad), "b": fs("b", 50.0)}})


@pytest.mark.parametrize("edge", [0.0, 100.0])
def test_compose_accepts_boundary_scores(edge: float) -> None:
    assert compose(ruleset(), {"macro": {"a": fs("a", edge)}})["a"].total == edge


def test_huge_weight_does_not_overflow() -> None:
    total = compose(ruleset(weight=1e308), {"macro": {"a": fs("a", 80.0)}})["a"].total
    assert total == 80.0 and math.isfinite(total)


# Findings 2-4 at the database boundary.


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
                    "('SECTOR A', 'unmapped'), ('SECTOR B', 'unmapped')"
                )
            )
            yield s
    finally:
        engine.dispose()


def rows(s: Session) -> set[tuple[object, ...]]:
    sql = (
        "SELECT ss.date, se.name, ss.rule_version, ss.total::float FROM sector_scores ss "
        "JOIN sectors se ON se.id = ss.sector_id"
    )
    return {tuple(r) for r in s.execute(sa.text(sql))}


def seed(s: Session) -> set[tuple[object, ...]]:
    write_sector_scores(s, D, ruleset(), {"a": cs("a", 70.0), "b": cs("b", 30.0)})
    write_sector_scores(s, D2, ruleset(), {"a": cs("a", 71.0)})
    write_sector_scores(s, D, ruleset("v2"), {"a": cs("a", 72.0, "v2")})
    s.commit()
    before = rows(s)
    assert before == {
        (D, "SECTOR A", "v1", 70.0),
        (D, "SECTOR B", "v1", 30.0),
        (D2, "SECTOR A", "v1", 71.0),
        (D, "SECTOR A", "v2", 72.0),
    }
    return before


@pytest.mark.db
def test_explicit_none_deletes_only_that_key(session: Session) -> None:
    before = seed(session)
    write_sector_scores(session, D, ruleset(), {"a": cs("a", None)})  # b absent
    session.commit()
    assert rows(session) == before - {(D, "SECTOR A", "v1", 70.0)}


@pytest.mark.db
@pytest.mark.parametrize(
    "composites",
    [
        {"a": cs("a", 50.0), "b": cs("a", 10.0)},  # swapped key
        {"a": cs("b", 50.0)},
        {"a": cs("a", 50.0), "zzz": cs("zzz", 10.0)},  # unknown group
        {"a": cs("a", 50.0), "b": cs("b", 120.0)},
        {"a": cs("a", 50.0), "b": cs("b", -0.1)},
        {"a": cs("a", 50.0), "b": cs("b", math.nan)},
        {"a": cs("a", 50.0), "b": cs("b", math.inf)},
        {"a": cs("a", 50.0), "b": cs("b", -math.inf)},
    ],
)
def test_invalid_composites_write_nothing(
    session: Session, composites: dict[str, CompositeScore]
) -> None:
    before = seed(session)
    with pytest.raises(ValueError):
        write_sector_scores(session, D, ruleset(), composites)
    assert rows(session) == before  # same session: also catches flushed-but-uncommitted writes
