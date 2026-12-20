"""CLI: stream mock ticks through Redis and print trigger alerts. Needs REDIS_URL.

PYTHONPATH=backend uv run python -m pipeline.live.run --tickers LUCK,HBL --seconds 10
"""

from __future__ import annotations

import argparse
import asyncio
import os
import time

import redis

from pipeline.feed import get_feed
from pipeline.live.streams import consume, publish_tick
from pipeline.live.triggers import TriggerEngine, load_triggers


async def _run(tickers: list[str], seconds: float) -> None:
    r = redis.Redis.from_url(
        os.environ.get("REDIS_URL", "redis://localhost:6379/0"), decode_responses=True
    )
    engine = TriggerEngine(load_triggers())
    end = time.monotonic() + seconds
    async for tick in get_feed().stream(tickers):  # mock only; never scrape live PSX
        publish_tick(r, tick)
        for a in consume(r, engine, "triggers", "cli"):
            print(f"{a.ts.isoformat()} [{a.rule_id}@{a.rule_version}] {a.message}")
        if time.monotonic() >= end:
            return


def main() -> None:
    p = argparse.ArgumentParser(description="Live trigger alerts over the mock feed.")
    p.add_argument("--tickers", required=True, help="comma-separated, e.g. LUCK,HBL")
    p.add_argument("--seconds", type=float, default=10)
    args = p.parse_args()
    asyncio.run(_run([t.strip().upper() for t in args.tickers.split(",")], args.seconds))


if __name__ == "__main__":
    main()
