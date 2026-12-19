"""Score composer: rule-weighted mean of factor scores -> one composite per rule_group.

Deterministic (handoff §4): factor weights come from the rules file, every composite carries
rules.version, and each factor's score, weight and settings are kept in `components` so any
stored score can be replayed. Factors of different rule versions are never mixed.
"""

import copy
import datetime as dt
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import Sector, SectorScore
from pipeline.rules.loader import RuleSet
from pipeline.scoring.macro import FactorScore


@dataclass(frozen=True)
class CompositeScore:
    rule_group: str
    total: float | None  # 0..100, rounded to 4 dp; None if no factor had a score
    components: dict[str, Any]  # factor name -> {"score", "weight", "settings", "components"}
    rule_version: str


def compose(
    rules: RuleSet, factors: Mapping[str, Mapping[str, FactorScore]]
) -> dict[str, CompositeScore]:
    """One CompositeScore per rule_group: Σ(w·score)/Σw over factors that have a score."""
    if unknown := set(factors) - set(rules.factor_weights):
        raise ValueError(f"factors not in rules.factor_weights: {sorted(unknown)}")
    for name, by_group in factors.items():
        for f in by_group.values():
            if f.rule_version != rules.version:
                raise ValueError(
                    f"factor {name}: rule_version {f.rule_version!r} != {rules.version!r}"
                )
    result = {}
    for group in rules.rule_groups:
        components: dict[str, Any] = {}
        num = den = 0.0
        for name in sorted(rules.factor_weights):  # sorted: float sums independent of order
            w = rules.factor_weights[name]
            fs = factors.get(name, {}).get(group)
            if fs is None or fs.score is None:
                components[name] = {
                    "weight": w,
                    "missing": "not supplied" if fs is None else "no score",
                }
                continue
            num += w * fs.score
            den += w
            components[name] = {
                "score": fs.score,
                "weight": w,
                "settings": dict(fs.settings),
                "components": copy.deepcopy(fs.components),
            }
        total = round(num / den, 4) if den else None
        result[group] = CompositeScore(group, total, components, rules.version)
    return result


def write_sector_scores(
    session: Session,
    as_of: dt.date,
    rules: RuleSet,
    composites: Mapping[str, CompositeScore],
) -> int:
    """Upsert one sector_scores row per mapped sector with a total. Caller commits."""
    # shortcut: stock_scores is not written yet; stock-level factors (valuation, momentum,
    # quality) need PSX price/fundamentals data. Add write_stock_scores when they exist.
    rows = []
    for sector in session.scalars(sa.select(Sector).order_by(Sector.id)):
        group = rules.sector_map.get(sector.name)
        comp = composites.get(group) if group else None
        if comp is None or comp.total is None:
            continue
        if comp.rule_version != rules.version:
            raise ValueError(f"{group}: rule_version {comp.rule_version!r} != {rules.version!r}")
        rows.append(
            {
                "date": as_of,
                "sector_id": sector.id,
                "rule_version": rules.version,
                "total": comp.total,
                "components": comp.components,
            }
        )
    if rows:
        stmt = insert(SectorScore).values(rows)
        session.execute(
            stmt.on_conflict_do_update(
                index_elements=["date", "sector_id", "rule_version"],
                set_={"total": stmt.excluded.total, "components": stmt.excluded.components},
            )
        )
    return len(rows)
