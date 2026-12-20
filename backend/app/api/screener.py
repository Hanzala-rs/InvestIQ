"""Stock screener (P3.6): filter listed stocks, optionally by one rule version's latest score."""

import datetime as dt
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.db import get_session
from app.models.market import Instrument, Sector
from app.models.scores import StockScore

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]


class ScreenerItem(BaseModel):
    ticker: str
    name: str
    sector_id: int
    sector_name: str
    is_shariah: bool
    score: float | None
    score_date: dt.date | None


class Screener(BaseModel):
    as_of: dt.date
    rule_version: str | None
    items: list[ScreenerItem]


@router.get("/screener", response_model=Screener, summary="Screen listed stocks by score")
def screener(
    session: SessionDep,
    rule_version: str | None = None,
    sector_id: int | None = None,
    shariah: bool | None = None,
    min_score: float | None = None,
    max_score: float | None = None,
    as_of: dt.date | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> Screener:
    if rule_version is None and (min_score is not None or max_score is not None):
        raise HTTPException(422, "min_score/max_score need rule_version")
    as_of = as_of or today_pkt()

    q = (
        select(Instrument, Sector.name)
        .join(Sector, Sector.id == Instrument.sector_id)
        .where(Instrument.listed.is_(True))
    )
    if sector_id is not None:
        q = q.where(Instrument.sector_id == sector_id)
    if shariah is not None:
        q = q.where(Instrument.is_shariah == shariah)

    if rule_version is None:
        rows = session.execute(q.order_by(Instrument.ticker).limit(limit))
        items = [_item(i, sector, None, None) for i, sector in rows]
        return Screener(as_of=as_of, rule_version=None, items=items)

    # Point-in-time, one rule version: each ticker's latest score dated on or before as_of.
    latest = (
        select(StockScore.ticker, StockScore.total, StockScore.date)
        .where(StockScore.rule_version == rule_version, StockScore.date <= as_of)
        .ext(distinct_on(StockScore.ticker))
        .order_by(StockScore.ticker, StockScore.date.desc())
        .subquery()
    )
    sq = q.add_columns(latest.c.total, latest.c.date).outerjoin(
        latest, latest.c.ticker == Instrument.ticker
    )
    if min_score is not None:
        sq = sq.where(latest.c.total >= min_score)
    if max_score is not None:
        sq = sq.where(latest.c.total <= max_score)
    rows2 = session.execute(
        sq.order_by(latest.c.total.desc().nulls_last(), Instrument.ticker).limit(limit)
    )
    items = [_item(i, sector, total, date) for i, sector, total, date in rows2]
    return Screener(as_of=as_of, rule_version=rule_version, items=items)


def _item(i: Instrument, sector: str, total: Decimal | None, date: dt.date | None) -> ScreenerItem:
    return ScreenerItem(
        ticker=i.ticker,
        name=i.name,
        sector_id=i.sector_id,
        sector_name=sector,
        is_shariah=i.is_shariah,
        score=float(total) if total is not None else None,
        score_date=date,
    )
