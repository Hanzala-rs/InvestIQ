"""Feed interface. A licensed feed plugs in by implementing `PriceFeed`; never scrape live PSX."""

from __future__ import annotations

import datetime as dt
import os
from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass
from decimal import Decimal
from typing import Protocol

import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.models import PriceDaily


@dataclass(frozen=True)
class Tick:
    ticker: str
    ts: dt.datetime  # aware UTC
    price: Decimal
    volume: int
    source: str  # "mock" until a licensed feed exists


class PriceFeed(Protocol):
    name: str

    def stream(self, tickers: Sequence[str]) -> AsyncIterator[Tick]: ...


def last_closes(session: Session, tickers: Sequence[str]) -> dict[str, Decimal]:
    """Latest daily close per ticker, used as the mock walk's starting price."""
    latest = (
        sa.select(PriceDaily.ticker, sa.func.max(PriceDaily.date).label("d"))
        .where(PriceDaily.ticker.in_(tickers))
        .group_by(PriceDaily.ticker)
        .subquery()
    )
    rows = session.execute(
        sa.select(PriceDaily.ticker, PriceDaily.close).join(
            latest, sa.and_(PriceDaily.ticker == latest.c.ticker, PriceDaily.date == latest.c.d)
        )
    )
    return {t: c for t, c in rows}


def get_feed(session: Session | None = None, tickers: Sequence[str] = ()) -> PriceFeed:
    provider = os.environ.get("FEED_PROVIDER", "mock")
    if provider != "mock":
        raise RuntimeError(f"FEED_PROVIDER={provider!r}: no licensed feed configured (use 'mock')")
    from pipeline.feed.mock import MockFeed

    return MockFeed(
        seed=int(os.environ.get("MOCK_FEED_SEED", "42")),
        interval=float(os.environ.get("MOCK_FEED_INTERVAL_SECONDS", "1")),
        start_prices=last_closes(session, tickers) if session is not None else {},
    )
