"""SSE live prices: fakeredis only, no network, no DB."""

import asyncio
import datetime as dt
from decimal import Decimal
from typing import Any

import fakeredis
from fastapi.testclient import TestClient

from app.api.live import get_redis, tick_events
from app.db import get_session
from app.main import app
from pipeline.feed import Tick
from pipeline.live.streams import publish_tick


def test_published_tick_arrives_as_sse_event() -> None:
    server = fakeredis.FakeServer()
    pub = fakeredis.FakeRedis(server=server, decode_responses=True)
    sub = fakeredis.FakeAsyncRedis(server=server, decode_responses=True)
    ts = dt.datetime(2026, 12, 20, 5, 0, tzinfo=dt.UTC)
    publish_tick(pub, Tick("LUCK", ts, Decimal("700.5"), 10, "mock"))  # old: must be skipped

    async def run() -> list[str]:
        gen = tick_events(sub, "LUCK", max_events=1, block_ms=50)
        first = asyncio.ensure_future(anext(gen))
        await asyncio.sleep(0.1)
        publish_tick(pub, Tick("HBL", ts, Decimal("150"), 5, "mock"))  # other ticker: filtered
        publish_tick(pub, Tick("LUCK", ts, Decimal("701.25"), 20, "mock"))
        return [await first] + [e async for e in gen]

    frames = [f for f in asyncio.run(run()) if not f.startswith(":")]
    assert frames == [
        'event: tick\ndata: {"ticker": "LUCK", "ts": "2026-12-20T05:00:00+00:00", '
        '"price": 701.25, "volume": 20, "source": "mock"}\n\n'
    ]


def test_unknown_ticker_404() -> None:
    class NoRows:
        def get(self, *_: Any) -> None:
            return None

    app.dependency_overrides[get_session] = lambda: NoRows()
    app.dependency_overrides[get_redis] = lambda: None
    try:
        assert TestClient(app).get("/api/live/NOPE").status_code == 404
    finally:
        app.dependency_overrides.clear()
