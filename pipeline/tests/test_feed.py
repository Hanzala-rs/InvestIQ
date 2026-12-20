import asyncio
import datetime as dt
from decimal import Decimal

import pytest

from pipeline.feed import Tick, get_feed
from pipeline.feed.mock import MockFeed

T0 = dt.datetime(2026, 1, 5, 5, 0, tzinfo=dt.UTC)


def _take(feed: MockFeed, n: int) -> list[Tick]:
    async def run() -> list[Tick]:
        out: list[Tick] = []
        async for t in feed.stream(["LUCK", "HBL"]):
            out.append(t)
            if len(out) == n:
                return out
        return out

    return asyncio.run(run())


def test_same_seed_same_ticks() -> None:
    a = _take(MockFeed(seed=7, interval=0, start=T0), 50)
    assert a == _take(MockFeed(seed=7, interval=0, start=T0), 50)
    assert a != _take(MockFeed(seed=8, interval=0, start=T0), 50)


def test_ticks_are_valid() -> None:
    ticks = _take(MockFeed(seed=1, interval=0, start_prices={"LUCK": Decimal("0.02")}), 500)
    assert all(t.price > 0 and t.price.as_tuple().exponent == -2 for t in ticks)
    assert all(t.ts.utcoffset() == dt.timedelta(0) and t.source == "mock" for t in ticks)
    assert all(a.ts < b.ts for a, b in zip(ticks, ticks[1:], strict=False))


def test_unknown_provider_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("FEED_PROVIDER", "psx-live")
    with pytest.raises(RuntimeError, match="no licensed feed configured"):
        get_feed()
