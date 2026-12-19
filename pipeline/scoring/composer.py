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
    """One CompositeScore per rule_group: Σ(w·score)/Σw over factors that have a score.

    Each factor's mapping must be keyed by rule group, matching FactorScore.entity, and every
    score must be in 0..100; anything else raises ValueError.
    """
    if unknown := set(factors) - set(rules.factor_weights):
        raise ValueError(f"factors not in rules.factor_weights: {sorted(unknown)}")
    for name, by_group in factors.items():
        for key, f in by_group.items():
            if key not in rules.rule_groups or key != f.entity:
                raise ValueError(
                    f"factor {name}: key {key!r} is not a rule group matching entity {f.entity!r}"
                )
            if f.score is not None and not 0 <= f.score <= 100:  # also rejects NaN and inf
                raise ValueError(f"factor {name}, group {key}: score {f.score!r} not in 0..100")
            if f.rule_version != rules.version:
                raise ValueError(
                    f"factor {name}: rule_version {f.rule_version!r} != {rules.version!r}"
                )
    result = {}
    for group in rules.rule_groups:
        components: dict[str, Any] = {}
        present: list[tuple[float, float]] = []  # (weight, score)
        for name in sorted(rules.factor_weights):  # sorted: float sums independent of order
            w = rules.factor_weights[name]
            fs = factors.get(name, {}).get(group)
            if fs is None or fs.score is None:
                components[name] = {
                    "weight": w,
                    "missing": "not supplied" if fs is None else "no score",
                }
                continue
            present.append((w, fs.score))
            components[name] = {
                "score": fs.score,
                "weight": w,
                "settings": dict(fs.settings),
                "components": copy.deepcopy(fs.components),
            }
        total = None
        if present:
            # Divide by the largest weight first so huge weights can't overflow the sums.
            top = max(w for w, _ in present)
            num = sum(w / top * score for w, score in present)
            den = sum(w / top for w, _ in present)
            total = round(num / den, 4)
            if not 0 <= total <= 100:
                raise ValueError(f"{group}: composite {total!r} not in 0..100")
        result[group] = CompositeScore(group, total, components, rules.version)
    return result


def write_sector_scores(
    session: Session,
    as_of: dt.date,
    rules: RuleSet,
    composites: Mapping[str, CompositeScore],
) -> int:
    """Upsert one sector_scores row per mapped sector with a total. Caller commits.

    Every composites key must be a rule group equal to its CompositeScore.rule_group, with a
    total that is None or in 0..100; everything is validated before anything is written.
    A composite present with total None deletes any stored row for (as_of, sector,
    rules.version), so a stale score doesn't stay queryable; groups absent from composites
    leave stored rows alone. Returns the number of rows upserted (deletes are not counted).
    """
    # shortcut: stock_scores is not written yet; stock-level factors (valuation, momentum,
    # quality) need PSX price/fundamentals data. Add write_stock_scores when they exist.
    for key, c in composites.items():
        if key not in rules.rule_groups or key != c.rule_group:
            raise ValueError(f"key {key!r} is not a rule group matching {c.rule_group!r}")
        if c.rule_version != rules.version:
            raise ValueError(f"{key}: rule_version {c.rule_version!r} != {rules.version!r}")
        if c.total is not None and not 0 <= c.total <= 100:  # also rejects NaN and inf
            raise ValueError(f"{key}: total {c.total!r} not in 0..100")
    rows = []
    stale = []
    for sector in session.scalars(sa.select(Sector).order_by(Sector.id)):
        group = rules.sector_map.get(sector.name)
        comp = composites.get(group) if group else None
        if comp is None:
            continue
        if comp.total is None:
            stale.append(sector.id)
            continue
        rows.append(
            {
                "date": as_of,
                "sector_id": sector.id,
                "rule_version": rules.version,
                "total": comp.total,
                "components": comp.components,
            }
        )
    if stale:
        session.execute(
            sa.delete(SectorScore).where(
                SectorScore.date == as_of,
                SectorScore.rule_version == rules.version,
                SectorScore.sector_id.in_(stale),
            )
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
