"""Read-only sector endpoints: sector list, latest sector scores, one sector's score history."""

import datetime as dt
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.db import get_session
from app.models.market import FlowDaily, Sector
from app.models.scores import SectorScore

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]


class SectorOut(BaseModel):
    id: int
    name: str
    rule_group: str


class SectorScoreOut(BaseModel):
    sector_id: int
    name: str
    rule_version: str
    total: float
    components: dict[str, Any]


class SectorScoresOut(BaseModel):
    date: dt.date
    items: list[SectorScoreOut]


class SectorScorePoint(BaseModel):
    date: dt.date
    rule_version: str
    total: float
    components: dict[str, Any]


class FlowPoint(BaseModel):
    date: dt.date
    investor_type: str
    net_usd: float
    net_pkr: float | None


@router.get("/sectors", response_model=list[SectorOut])
def list_sectors(session: SessionDep) -> list[Sector]:
    return list(session.scalars(select(Sector).order_by(Sector.name)))


@router.get("/scores/sectors", response_model=SectorScoresOut)
def latest_sector_scores(
    session: SessionDep, date: dt.date | None = None, rule_version: str | None = None
) -> SectorScoresOut:
    """Scores from the latest scoring date on or before `date` (default: today)."""
    cutoff = date or today_pkt()
    filters = [SectorScore.date <= cutoff]
    if rule_version:
        filters.append(SectorScore.rule_version == rule_version)
    latest = session.scalar(select(func.max(SectorScore.date)).where(*filters))
    if latest is None:
        raise HTTPException(404, "no sector scores on or before this date")
    rows = session.execute(
        select(SectorScore, Sector.name)
        .join(Sector, Sector.id == SectorScore.sector_id)
        .where(*filters, SectorScore.date == latest)
        .order_by(SectorScore.total.desc(), Sector.name)
    )
    items = [
        SectorScoreOut(
            sector_id=s.sector_id,
            name=name,
            rule_version=s.rule_version,
            total=float(s.total),
            components=s.components,
        )
        for s, name in rows
    ]
    return SectorScoresOut(date=latest, items=items)


@router.get("/sectors/{sector_id}/scores", response_model=list[SectorScorePoint])
def sector_score_history(
    sector_id: int,
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=365)] = 30,
    rule_version: str | None = None,
) -> list[SectorScorePoint]:
    if session.get(Sector, sector_id) is None:
        raise HTTPException(404, "sector not found")
    filters = [SectorScore.sector_id == sector_id]
    if rule_version:  # filter before LIMIT, so other versions can't crowd out the approved one
        filters.append(SectorScore.rule_version == rule_version)
    rows = session.scalars(
        select(SectorScore)
        .where(*filters)
        .order_by(SectorScore.date.desc(), SectorScore.rule_version)
        .limit(limit)
    )
    return [
        SectorScorePoint(
            date=s.date, rule_version=s.rule_version, total=float(s.total), components=s.components
        )
        for s in rows
    ]


@router.get(
    "/sectors/{sector_id}/flows",
    response_model=list[FlowPoint],
    summary="Daily net investor flows for one sector",
    responses={404: {"description": "Unknown sector"}},
)
def sector_flows(
    sector_id: int,
    session: SessionDep,
    days: Annotated[int, Query(ge=1, le=365)] = 30,
    as_of: dt.date | None = None,
) -> list[FlowPoint]:
    if session.get(Sector, sector_id) is None:
        raise HTTPException(404, "sector not found")
    end = as_of or today_pkt()
    rows = session.scalars(
        select(FlowDaily)
        .where(
            FlowDaily.sector_id == sector_id,
            FlowDaily.date > end - dt.timedelta(days=days),
            FlowDaily.date <= end,
        )
        .order_by(FlowDaily.date.desc(), FlowDaily.investor_type)
    )
    return [
        FlowPoint(
            date=f.date,
            investor_type=f.investor_type,
            net_usd=float(f.net_usd),
            net_pkr=None if f.net_pkr is None else float(f.net_pkr),
        )
        for f in rows
    ]
