"""Rate simulator (P5.7): re-run the real macro scoring with the policy rate shifted.

A what-if on the scoring rules, not a forecast. It calls the same macro_factor + compose the
pipeline uses (ADR-019), on point-in-time data (release_date <= as_of), so it stays
deterministic and carries rule_version.
"""

import dataclasses
import datetime as dt
from functools import cache
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.db import get_session
from app.models.market import MacroSeries, Sector
from pipeline.rules.loader import V1, RuleSet, load_rules
from pipeline.scoring.composer import compose
from pipeline.scoring.macro import Observation, macro_factor
from pipeline.scoring.signals import signal_label

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]
NOTE = "A what-if on our scoring rules, not a forecast."


class SimItem(BaseModel):
    sector_id: int
    name: str
    base_total: float
    simulated_total: float
    delta: float
    base_band: str
    simulated_band: str


class SimOut(BaseModel):
    as_of: dt.date
    change_bp: int
    rule_version: str
    note: str
    items: list[SimItem]


@cache
def _rules(version: str) -> RuleSet:
    path = V1.with_name(f"{version}.yaml")
    if not path.is_file():
        raise HTTPException(404, f"unknown rule_version {version!r}")
    return load_rules(path)


def _shift(obs: list[Observation], series_id: str, pp: float) -> list[Observation]:
    """Shift the latest published policy-rate value by pp percentage points, all else equal."""
    rate = [o for o in obs if o.series_id == series_id]
    if not rate:
        return obs
    last = max(rate, key=lambda o: (o.period, o.release_date))
    return [dataclasses.replace(o, value=o.value + pp) if o is last else o for o in obs]


@router.get("/simulate/policy-rate", response_model=SimOut)
def simulate_policy_rate(
    session: SessionDep,
    change_bp: Annotated[int, Query(ge=-500, le=500, multiple_of=25)] = -100,
    rule_version: Annotated[str, Query(pattern=r"^v\d+$")] = "v1",
    as_of: dt.date | None = None,
) -> SimOut:
    rules = _rules(rule_version)
    day = as_of or today_pkt()
    series = {s.series_id for s in rules.signals.values()}
    obs = [
        Observation(m.series_id, m.period, m.release_date, float(m.value))
        for m in session.scalars(
            select(MacroSeries).where(
                MacroSeries.series_id.in_(series), MacroSeries.release_date <= day
            )
        )
    ]
    sim_obs = _shift(obs, rules.signals["policy_rate"].series_id, change_bp / 100)
    base = compose(rules, {"macro": macro_factor(rules, obs, day)})
    sim = compose(rules, {"macro": macro_factor(rules, sim_obs, day)})
    items = []
    for sector in session.scalars(select(Sector).order_by(Sector.name)):
        group = rules.sector_map.get(sector.name)
        b, s = (base[group].total, sim[group].total) if group else (None, None)
        if b is None or s is None:
            continue
        items.append(
            SimItem(
                sector_id=sector.id,
                name=sector.name,
                base_total=b,
                simulated_total=s,
                delta=round(s - b, 4),
                base_band=signal_label(b, rules.signal_bands),
                simulated_band=signal_label(s, rules.signal_bands),
            )
        )
    items.sort(key=lambda i: (i.delta, i.name))
    return SimOut(
        as_of=day, change_bp=change_bp, rule_version=rules.version, note=NOTE, items=items
    )
