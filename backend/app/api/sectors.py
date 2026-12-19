"""Read-only sector endpoints: sector list, latest sector scores, one sector's score history."""

import datetime as dt
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.db import get_session
from app.models.market import Sector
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
    sector_id: int, session: SessionDep, limit: Annotated[int, Query(ge=1, le=365)] = 30
) -> list[SectorScorePoint]:
    if session.get(Sector, sector_id) is None:
        raise HTTPException(404, "sector not found")
    rows = session.scalars(
        select(SectorScore)
        .where(SectorScore.sector_id == sector_id)
        .order_by(SectorScore.date.desc(), SectorScore.rule_version)
        .limit(limit)
    )
    return [
        SectorScorePoint(
            date=s.date, rule_version=s.rule_version, total=float(s.total), components=s.components
        )
        for s in rows
    ]
