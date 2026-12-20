"""Redis Streams plumbing: `ticks` in, `alerts` out, consumer group with explicit XACK."""

from __future__ import annotations

import datetime as dt
from collections.abc import Sequence
from dataclasses import asdict
from decimal import Decimal
from typing import Any

from pipeline.feed import PriceFeed, Tick
from pipeline.live.triggers import Alert, TriggerEngine

TICKS = "ticks"
ALERTS = "alerts"
MAXLEN = 10_000


def publish_tick(r: Any, tick: Tick) -> None:
    fields = {**asdict(tick), "ts": tick.ts.isoformat(), "price": str(tick.price)}
    r.xadd(TICKS, fields, maxlen=MAXLEN, approximate=True)


async def publish_ticks(r: Any, feed: PriceFeed, tickers: Sequence[str], count: int) -> int:
    n = 0
    async for tick in feed.stream(tickers):
        publish_tick(r, tick)
        n += 1
        if n >= count:
            break
    return n


def _tick(f: dict[str, str]) -> Tick:
    ts = dt.datetime.fromisoformat(f["ts"])
    return Tick(f["ticker"], ts, Decimal(f["price"]), int(f["volume"]), f["source"])


def consume(
    r: Any, engine: TriggerEngine, group: str, consumer: str, block_ms: int | None = None
) -> list[Alert]:
    """Read new ticks for this group, evaluate triggers, XADD alerts, XACK each tick."""
    try:
        r.xgroup_create(TICKS, group, id="0", mkstream=True)
    except Exception as e:  # redis.ResponseError; fakeredis raises its own subclass
        if "BUSYGROUP" not in str(e):
            raise
    out: list[Alert] = []
    for _, entries in r.xreadgroup(group, consumer, {TICKS: ">"}, count=500, block=block_ms) or []:
        for msg_id, fields in entries:
            for a in engine.evaluate(_tick(fields)):
                r.xadd(ALERTS, {**asdict(a), "ts": a.ts.isoformat()}, maxlen=MAXLEN)
                out.append(a)
            r.xack(TICKS, group, msg_id)  # ack after alerts are written: crash = re-read
    return out
