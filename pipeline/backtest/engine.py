"""Backtester (P2.5): replay the live scoring code over past rebalance dates.

Point-in-time (handoff §4): each period's decision comes from the same macro_factor + compose
used live, and macro_factor only reads observations with release_date <= the rebalance date,
so the backtest has no look-ahead on macro data. Prices are only read at d and the next date.
"""

import datetime as dt
import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from pipeline.rules.loader import RuleSet
from pipeline.scoring.composer import compose
from pipeline.scoring.macro import Observation, macro_factor
from pipeline.scoring.signals import signal_label


@dataclass(frozen=True)
class BacktestResult:
    periods: list[dict[str, Any]]  # per rebalance: date, tailwind groups, returns, cost
    hit_rate: float | None  # share of tailwind/headwind calls right over the next period
    total_return: float  # compounded portfolio, after costs
    benchmark_return: float  # compounded benchmark
    max_drawdown: float  # of the portfolio equity curve, as a positive fraction
    rule_version: str


def run_backtest(
    rules: RuleSet,
    observations: Iterable[Observation],
    # shortcut: group prices are given directly (fixtures); build them from prices_daily once
    # P1.4 lands
    group_prices: Mapping[str, Mapping[dt.date, float]],
    benchmark: Mapping[dt.date, float],
    dates: Sequence[dt.date],
    *,
    cost_bps: float = 30.0,
) -> BacktestResult:
    """Equal weight over tailwind groups each period (cash if none), costs on turnover."""
    if len(dates) < 2 or list(dates) != sorted(set(dates)):
        raise ValueError("dates must be sorted, unique and at least 2")
    if not math.isfinite(cost_bps) or cost_bps < 0:
        raise ValueError(f"cost_bps must be finite and >= 0, got {cost_bps!r}")
    if missing := [d for d in dates if d not in benchmark]:
        raise ValueError(f"benchmark missing dates: {missing}")
    prices = [benchmark, *group_prices.values()]
    if any(not math.isfinite(v) or v <= 0 for series in prices for v in series.values()):
        raise ValueError("prices must be finite and > 0")
    obs = list(observations)
    periods: list[dict[str, Any]] = []
    old: dict[str, float] = {}
    hits = calls = 0
    equity = peak = bench_equity = 1.0
    max_dd = 0.0
    for d, nxt in zip(dates, dates[1:], strict=False):
        scores = compose(rules, {"macro": macro_factor(rules, obs, d)})
        labels = {
            g: signal_label(c.total, rules.signal_bands)
            for g, c in scores.items()
            if c.total is not None
        }
        rets = {g: p[nxt] / p[d] - 1 for g, p in group_prices.items() if d in p and nxt in p}
        bench = benchmark[nxt] / benchmark[d] - 1
        tail = sorted(g for g, lab in labels.items() if lab == "tailwind" and g in rets)
        new = {g: 1 / len(tail) for g in tail}
        turnover = sum(abs(new.get(g, 0.0) - old.get(g, 0.0)) for g in new.keys() | old.keys())
        cost = turnover * cost_bps / 10_000
        port = sum(w * rets[g] for g, w in new.items()) - cost
        for g, lab in labels.items():
            if lab != "neutral" and g in rets:
                calls += 1
                hits += rets[g] > bench if lab == "tailwind" else rets[g] < bench
        equity *= 1 + port
        bench_equity *= 1 + bench
        peak = max(peak, equity)
        max_dd = max(max_dd, 1 - equity / peak)
        periods.append(
            {
                "date": d,
                "tailwind": tail,
                "portfolio_return": port,
                "benchmark_return": bench,
                "cost": cost,
            }
        )
        old = new
    return BacktestResult(
        periods,
        hits / calls if calls else None,
        equity - 1,
        bench_equity - 1,
        max_dd,
        rules.version,
    )
