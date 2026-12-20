"""Event calendar (P5.6): scheduled macro releases + the sector groups our rules link them to.

Dates come from a hand-maintained YAML (pipeline/calendar/events.yaml), never scraped.
`affected_groups` lists the sectors that tend to react to this release under our rules
(v1.yaml directions); it is not a prediction of what the release will be.
"""

import datetime as dt
from functools import cache
from pathlib import Path
from typing import Annotated, Literal

import yaml
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.api.me import NOT_SIGNED_IN, UserDep
from app.db import get_session
from app.models.auth import Watchlist
from app.models.market import Instrument, Sector
from pipeline.rules.loader import V1, load_rules

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]
EVENTS = Path(__file__).resolve().parents[3] / "pipeline" / "calendar" / "events.yaml"
Direction = Literal["tailwind", "headwind"]


class Affected(BaseModel):
    group: str
    direction: Direction


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: dt.date
    kind: Literal["policy_rate_meeting", "cpi_release", "other"]
    indicator: str | None = None
    title: str
    source_url: str
    note: str = ""
    confirmed: bool = False


class EventOut(Event):
    affected_groups: list[Affected]


class Exposure(BaseModel):
    ticker: str
    sector: str
    group: str
    direction: Direction


class MyEventOut(EventOut):
    exposure: list[Exposure]


@cache
def _events() -> list[EventOut]:
    rules = load_rules(V1)
    raw = yaml.safe_load(EVENTS.read_text(encoding="utf-8"))["events"]
    out = []
    for e in sorted((Event.model_validate(r) for r in raw), key=lambda e: e.date):
        groups = {r.rule_group: r.direction for r in rules.rules if r.signal == e.indicator}
        affected = [Affected(group=g, direction=d) for g, d in sorted(groups.items())]
        out.append(EventOut(**e.model_dump(), affected_groups=affected))
    return out


def _in_range(start: dt.date | None, end: dt.date | None) -> list[EventOut]:
    start = start or today_pkt()
    end = end or start + dt.timedelta(days=60)
    return [e for e in _events() if start <= e.date <= end]


FromQ = Annotated[dt.date | None, Query(alias="from")]
ToQ = Annotated[dt.date | None, Query(alias="to")]


@router.get("/calendar", response_model=list[EventOut], summary="Upcoming macro events")
def calendar(start: FromQ = None, end: ToQ = None) -> list[EventOut]:
    return _in_range(start, end)


@router.get(
    "/me/calendar",
    response_model=list[MyEventOut],
    summary="Upcoming macro events with my watchlist exposure",
    responses=NOT_SIGNED_IN,
)
def my_calendar(
    user: UserDep, session: SessionDep, start: FromQ = None, end: ToQ = None
) -> list[MyEventOut]:
    # shortcut: "portfolio" = the watchlist (no holdings table yet); switch when holdings land.
    mine = session.execute(
        select(Instrument.ticker, Sector.name, Sector.rule_group)
        .join(Watchlist, Watchlist.ticker == Instrument.ticker)
        .join(Sector, Sector.id == Instrument.sector_id)
        .where(Watchlist.user_id == user.id)
        .order_by(Instrument.ticker)
    ).all()
    out = []
    for e in _in_range(start, end):
        hit = {a.group: a.direction for a in e.affected_groups}
        exp = [
            Exposure(ticker=t, sector=s, group=g, direction=hit[g]) for t, s, g in mine if g in hit
        ]
        out.append(MyEventOut(**e.model_dump(), exposure=exp))
    return out
