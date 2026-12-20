"""Side-by-side comparator (P3.1): 2–4 stocks, point-in-time as of a date, one rule_version."""

import datetime as dt
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from app.api import today_pkt
from app.db import get_session
from app.models.market import Instrument, PriceDaily
from app.models.scores import StockScore

router = APIRouter(prefix="/api")
SessionDep = Annotated[Session, Depends(get_session)]


class CompareScore(BaseModel):
    date: dt.date
    total: float
    components: dict[str, Any]


class CompareClose(BaseModel):
    date: dt.date
    close: float


class CompareItem(BaseModel):
    ticker: str
    name: str
    sector_id: int
    is_shariah: bool
    score: CompareScore | None
    close: CompareClose | None


class Comparison(BaseModel):
    as_of: dt.date
    rule_version: str
    items: list[CompareItem]


@router.get(
    "/compare",
    response_model=Comparison,
    summary="Compare 2–4 stocks side by side",
    responses={404: {"description": "Unknown ticker"}},
)
def compare(
    session: SessionDep,
    tickers: Annotated[str, Query(description="2–4 comma-separated tickers")],
    rule_version: str,
    as_of: dt.date | None = None,
) -> Comparison:
    wanted = [t.strip().upper() for t in tickers.split(",") if t.strip()]
    if not 2 <= len(wanted) <= 4 or len(set(wanted)) != len(wanted):
        raise HTTPException(422, "tickers must be 2 to 4 distinct symbols")
    as_of = as_of or today_pkt()

    insts = {
        i.ticker: i
        for i in session.scalars(select(Instrument).where(Instrument.ticker.in_(wanted)))
    }
    missing = [t for t in wanted if t not in insts]
    if missing:
        raise HTTPException(404, f"unknown ticker {', '.join(missing)}")

    # Point-in-time: per ticker, the latest row dated on or before as_of.
    scores = {
        s.ticker: s
        for s in session.scalars(
            select(StockScore)
            .where(
                StockScore.ticker.in_(wanted),
                StockScore.rule_version == rule_version,
                StockScore.date <= as_of,
            )
            .ext(distinct_on(StockScore.ticker))
            .order_by(StockScore.ticker, StockScore.date.desc())
        )
    }
    closes = {
        p.ticker: p
        for p in session.scalars(
            select(PriceDaily)
            .where(PriceDaily.ticker.in_(wanted), PriceDaily.date <= as_of)
            .ext(distinct_on(PriceDaily.ticker))
            .order_by(PriceDaily.ticker, PriceDaily.date.desc())
        )
    }

    items = []
    for t in wanted:
        i, s, p = insts[t], scores.get(t), closes.get(t)
        items.append(
            CompareItem(
                ticker=t,
                name=i.name,
                sector_id=i.sector_id,
                is_shariah=i.is_shariah,
                score=CompareScore(date=s.date, total=float(s.total), components=s.components)
                if s
                else None,
                close=CompareClose(date=p.date, close=float(p.close)) if p else None,
            )
        )
    return Comparison(as_of=as_of, rule_version=rule_version, items=items)
