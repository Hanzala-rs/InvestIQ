"""Read-only stock and macro endpoints (P3.1). DB only, no live price feeds."""

import datetime as dt
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.db import get_session
from app.models.market import Instrument, MacroSeries, PriceDaily
from app.models.scores import StockScore

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]


class Stock(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    ticker: str
    name: str
    sector_id: int
    is_shariah: bool
    listed: bool


class Price(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    date: dt.date
    open: float
    high: float
    low: float
    close: float
    volume: int


class StockScorePoint(BaseModel):
    date: dt.date
    rule_version: str
    total: float
    components: dict[str, Any]


class MacroPoint(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    period: dt.date
    release_date: dt.date
    value: float
    unit: str  # per point: a series can change unit or source over time
    source: str


class Macro(BaseModel):
    series_id: str
    as_of: dt.date
    points: list[MacroPoint]


def _instrument(session: Session, ticker: str) -> Instrument:
    inst = session.get(Instrument, ticker)
    if inst is None:
        raise HTTPException(404, f"unknown ticker {ticker}")
    return inst


@router.get("/stocks", response_model=list[Stock])
def list_stocks(
    session: SessionDep,
    sector_id: int | None = None,
    shariah: bool | None = None,
    listed: bool | None = True,
) -> list[Instrument]:
    q = select(Instrument).order_by(Instrument.ticker)
    if sector_id is not None:
        q = q.where(Instrument.sector_id == sector_id)
    if shariah is not None:
        q = q.where(Instrument.is_shariah == shariah)
    if listed is not None:
        q = q.where(Instrument.listed == listed)
    return list(session.scalars(q))


@router.get("/stocks/{ticker}", response_model=Stock)
def get_stock(ticker: str, session: SessionDep) -> Instrument:
    return _instrument(session, ticker)


@router.get("/stocks/{ticker}/prices", response_model=list[Price])
def get_prices(
    ticker: str, session: SessionDep, start: dt.date | None = None, end: dt.date | None = None
) -> list[PriceDaily]:
    _instrument(session, ticker)
    end = end or today_pkt()
    year = dt.timedelta(days=365)
    start = start or (end - year if end - dt.date.min > year else dt.date.min)  # no underflow
    if start > end:
        raise HTTPException(422, "start must be on or before end")
    q = (
        select(PriceDaily)
        .where(PriceDaily.ticker == ticker, PriceDaily.date.between(start, end))
        .order_by(PriceDaily.date)
    )
    return list(session.scalars(q))


@router.get(
    "/stocks/{ticker}/scores",
    response_model=list[StockScorePoint],
    summary="One stock's score history for a single rule version",
    responses={404: {"description": "Unknown ticker"}},
)
def stock_score_history(
    ticker: str,
    session: SessionDep,
    rule_version: str,
    limit: Annotated[int, Query(ge=1, le=365)] = 30,
    as_of: dt.date | None = None,
) -> list[StockScorePoint]:
    _instrument(session, ticker)
    # One rule version only (never mixed), nothing dated after as_of.
    rows = session.scalars(
        select(StockScore)
        .where(
            StockScore.ticker == ticker,
            StockScore.rule_version == rule_version,
            StockScore.date <= (as_of or today_pkt()),
        )
        .order_by(StockScore.date.desc())
        .limit(limit)
    )
    return [
        StockScorePoint(
            date=s.date, rule_version=s.rule_version, total=float(s.total), components=s.components
        )
        for s in rows
    ]


@router.get("/macro/{series_id}", response_model=Macro)
def get_macro(series_id: str, session: SessionDep, as_of: dt.date | None = None) -> Macro:
    as_of = as_of or today_pkt()
    # Point-in-time: per period, the latest vintage already released on as_of.
    q = (
        select(MacroSeries)
        .where(MacroSeries.series_id == series_id, MacroSeries.release_date <= as_of)
        .ext(distinct_on(MacroSeries.period))
        .order_by(MacroSeries.period, MacroSeries.release_date.desc())
    )
    rows = list(session.scalars(q))
    if not rows:
        raise HTTPException(404, f"no {series_id} data released by {as_of}")
    return Macro(
        series_id=series_id,
        as_of=as_of,
        points=[MacroPoint.model_validate(r) for r in rows],
    )
