"""Macro factor: rule-weighted z-scores of macro signals -> 0..100 per rule_group.

Point-in-time (handoff §4): only observations with release_date <= as_of are used, and the
same function serves live scoring and backtests. Settings are validated up front and recorded
with rules.version on every result, so any score can be replayed (handoff §3, Codex #18).
"""

import datetime as dt
import math
import statistics
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from pipeline.rules.loader import RuleSet, Signal

_LAGS = {"change_1m": 1, "change_3m": 3, "change_12m": 12, "yoy": 12}


@dataclass(frozen=True)
class Observation:
    series_id: str
    period: dt.date  # monthly; only (year, month) matter
    release_date: dt.date
    value: float


@dataclass(frozen=True)
class FactorScore:
    entity: str  # the rule_group
    score: float | None  # 0..100, rounded to 4 dp; None if no rule had data
    components: dict[str, dict[str, Any]]  # keyed by rule id
    rule_version: str
    settings: dict[str, int | float]  # window, min_history, z_cap used for this score


def _vintage(observations: Iterable[Observation], as_of: dt.date) -> dict[str, dict[int, float]]:
    """series_id -> {month index: value}, latest release <= as_of per month."""
    best: dict[tuple[str, int], tuple[dt.date, float]] = {}
    seen: set[tuple[str, int, dt.date]] = set()
    for o in observations:
        if o.release_date > as_of:
            continue  # not yet published on as_of: no look-ahead
        key = (o.series_id, o.period.year * 12 + o.period.month - 1)
        if (*key, o.release_date) in seen:  # any duplicate, so the error is order-independent
            raise ValueError(
                f"{o.series_id} {o.period:%Y-%m}: two observations released {o.release_date}"
            )
        seen.add((*key, o.release_date))
        prev = best.get(key)
        if prev is None or o.release_date > prev[0]:
            best[key] = (o.release_date, o.value)
    out: dict[str, dict[int, float]] = {}
    for (sid, month), (_, value) in best.items():
        out.setdefault(sid, {})[month] = value
    return out


def _transformed(series: dict[int, float], transform: str) -> list[tuple[int, float]]:
    """(month, transformed value) sorted by month; months where the transform is undefined drop."""
    if transform == "level":
        return sorted(series.items())
    lag = _LAGS[transform]
    out = []
    for t in sorted(series):
        base = series.get(t - lag)
        if base is None or (transform == "yoy" and base == 0):
            continue
        out.append((t, (series[t] / base - 1) * 100 if transform == "yoy" else series[t] - base))
    return out


def _signal_z(
    signal: Signal, series: dict[int, float] | None, window: int, min_history: int
) -> tuple[int, float, float] | str:
    """(latest month, latest value, z) or a reason string when the signal is missing."""
    if not series:
        return "no data"
    if not all(math.isfinite(v) for v in series.values()):  # keep NaN/inf out of statistics
        return f"non-finite value in {signal.series_id}"
    # shortcut: monthly series only; daily series must be aggregated to month-end by the
    # connector. Upgrade if a factor needs sub-monthly signals.
    history = _transformed(series, signal.transform)[-window:]
    if len(history) < min_history:
        return f"insufficient history ({len(history)} < {min_history})"
    # shortcut: the z-history uses the as_of vintage, not the vintage known at each past month;
    # upgrade to real-time vintages for the P2.5 backtest if revisions turn out to matter.
    values = [v for _, v in history]
    month, x = history[-1]
    overflow = f"non-finite transform of {signal.series_id}"  # huge finite inputs can overflow
    if not all(math.isfinite(v) for v in values):
        return overflow
    try:
        sd = statistics.pstdev(values)
        z = 0.0 if sd == 0 else (x - statistics.fmean(values)) / sd
    except OverflowError:  # fsum overflows on huge finite values (PR #20)
        return overflow
    return (month, x, z) if math.isfinite(z) else overflow


def macro_factor(
    rules: RuleSet,
    observations: Iterable[Observation],
    as_of: dt.date,
    *,
    window: int = 36,
    min_history: int = 12,
    z_cap: float = 2.0,
) -> dict[str, FactorScore]:
    """One FactorScore per rule_group: 50 + 50 * weighted mean of clamped, signed z-scores."""
    for name, v in (("window", window), ("min_history", min_history)):
        if type(v) is not int:  # rejects bool too
            raise ValueError(f"{name} must be an int, got {v!r}")
    if not 1 <= min_history <= window:
        raise ValueError(f"min_history must satisfy 1 <= min_history <= window, got {min_history}")
    if type(z_cap) not in (int, float) or not math.isfinite(z_cap) or z_cap <= 0:
        raise ValueError(f"z_cap must be a finite number > 0, got {z_cap!r}")
    settings: dict[str, int | float] = {
        "window": window,
        "min_history": min_history,
        "z_cap": z_cap,
    }
    data = _vintage(observations, as_of)
    zs = {
        name: _signal_z(sig, data.get(sig.series_id), window, min_history)
        for name, sig in rules.signals.items()
    }
    result = {}
    for group in rules.rule_groups:
        components: dict[str, dict[str, Any]] = {}
        num = den = 0.0
        for r in (r for r in rules.rules if r.rule_group == group):
            sig = rules.signals[r.signal]
            z_info = zs[r.signal]
            if isinstance(z_info, str):
                components[r.id] = {
                    "signal": r.signal,
                    "series_id": sig.series_id,
                    "missing": z_info,
                }
                continue
            month, x, z = z_info
            d = 1 if r.direction == "tailwind" else -1
            c = d * max(-1.0, min(1.0, z / z_cap))
            num += r.weight * c
            den += r.weight
            components[r.id] = {
                "signal": r.signal,
                "series_id": sig.series_id,
                "transform": sig.transform,
                "as_of_month": f"{month // 12:04d}-{month % 12 + 1:02d}",
                "value": round(x, 6),
                "z": round(z, 6),
                "direction": r.direction,
                "weight": round(r.weight, 6),
                "contribution": round(c, 6),
            }
        score = round(50 + 50 * num / den, 4) if den else None
        result[group] = FactorScore(group, score, components, rules.version, dict(settings))
    return result
