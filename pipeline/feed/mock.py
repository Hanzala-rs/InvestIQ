"""Deterministic seeded random-walk feed. Synthetic data only, every tick marked source="mock"."""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import random
from collections.abc import AsyncIterator, Mapping, Sequence
from decimal import ROUND_HALF_UP, Decimal

from pipeline.feed.base import Tick, get_feed

TICK_SIZE = Decimal("0.01")  # PSX price tick
DEFAULT_PRICE = Decimal("100.00")
MAX_STEP = 0.01  # each tick moves at most ±1%


class MockFeed:
    name = "mock"

    def __init__(
        self,
        seed: int = 42,
        interval: float = 1.0,
        start_prices: Mapping[str, Decimal] | None = None,
        start: dt.datetime | None = None,
    ) -> None:
        self.seed = seed
        self.interval = interval
        self.start_prices = dict(start_prices or {})
        self.start = start

    async def stream(self, tickers: Sequence[str]) -> AsyncIterator[Tick]:
        rng = random.Random(self.seed)
        prices = {t: self.start_prices.get(t, DEFAULT_PRICE) for t in tickers}
        t0 = self.start or dt.datetime.now(dt.UTC)
        # at least 1ms apart so timestamps stay strictly increasing even with interval=0
        step = dt.timedelta(seconds=max(self.interval, 0.001))
        n = 0
        while True:
            for ticker in tickers:
                move = Decimal(str(rng.uniform(-MAX_STEP, MAX_STEP)))
                new = (prices[ticker] * (1 + move)).quantize(TICK_SIZE, ROUND_HALF_UP)
                prices[ticker] = max(new, TICK_SIZE)
                yield Tick(ticker, t0 + step * n, prices[ticker], rng.randint(100, 10_000), "mock")
                n += 1
                if self.interval > 0:
                    await asyncio.sleep(self.interval)


async def _print_ticks(tickers: list[str], count: int) -> None:
    # shortcut: prints ticks; publishing to Redis Streams is P5.2.
    # shortcut: no DB lookup here, so tickers start at 100.00; give get_feed a session for closes.
    i = 0
    async for tick in get_feed().stream(tickers):
        print(f"{tick.ts.isoformat()} {tick.ticker} {tick.price} vol={tick.volume} [{tick.source}]")
        i += 1
        if i >= count:
            return


def main() -> None:
    p = argparse.ArgumentParser(description="Print ticks from the mock feed (synthetic data).")
    p.add_argument("--tickers", required=True, help="comma-separated, e.g. LUCK,HBL")
    p.add_argument("--count", type=int, default=5)
    args = p.parse_args()
    asyncio.run(_print_ticks([t.strip().upper() for t in args.tickers.split(",")], args.count))


if __name__ == "__main__":
    main()
