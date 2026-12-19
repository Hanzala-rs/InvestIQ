import datetime as dt
from typing import Any

import pytest

from pipeline.backtest import engine
from pipeline.backtest.engine import run_backtest
from pipeline.scoring.composer import CompositeScore
from pipeline.scoring.macro import Observation
from pipeline.tests.test_macro_factor import RISING, ruleset, series

D = [dt.date(2026, 12, 10), dt.date(2027, 1, 10), dt.date(2027, 2, 10)]
RS = ruleset(
    [
        {"id": "a_s", "rule_group": "a", "direction": "tailwind"},
        {"id": "b_s", "rule_group": "b", "direction": "tailwind"},
    ]
)


def test_hand_checked_fixture(monkeypatch: pytest.MonkeyPatch) -> None:
    totals = {D[0]: {"a": 70.0, "b": 30.0}, D[1]: {"a": 50.0, "b": 70.0}}  # 40/60 bands
    monkeypatch.setattr(engine, "macro_factor", lambda rules, obs, d: d)
    monkeypatch.setattr(
        engine,
        "compose",
        lambda rules, f: {g: CompositeScore(g, t, {}, "t") for g, t in totals[f["macro"]].items()},
    )
    prices: dict[str, Any] = {
        "a": dict(zip(D, [100, 110, 99], strict=True)),
        "b": dict(zip(D, [100, 90, 81], strict=True)),
    }
    r = run_backtest(RS, [], prices, dict.fromkeys(D, 100.0), D)
    # p1: hold a, +10% - 30bp; p2: switch to b (turnover 2), -10% - 60bp
    assert [p["cost"] for p in r.periods] == pytest.approx([0.003, 0.006])
    assert r.total_return == pytest.approx(1.097 * 0.894 - 1)
    assert r.max_drawdown == pytest.approx(0.106)
    assert r.benchmark_return == 0.0
    assert r.hit_rate == pytest.approx(
        2 / 3
    )  # a tailwind right, b headwind right, b tailwind wrong


def test_future_release_does_not_change_decision() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    obs = series(RISING)  # tailwind as of D[0]
    late = Observation("S", dt.date(2026, 11, 1), dt.date(2026, 12, 20), -100.0)
    px = {"a": {D[0]: 100.0, D[1]: 105.0}}
    args = (px, {D[0]: 1.0, D[1]: 1.0}, D[:2])
    assert run_backtest(rs, [*obs, late], *args) == run_backtest(rs, obs, *args)
    assert run_backtest(rs, obs, *args).periods[0]["tailwind"] == ["a"]


@pytest.mark.parametrize(
    ("dates", "cost", "bench"),
    [
        (D[:1], 30.0, D),
        ([D[1], D[0]], 30.0, D),
        ([D[0], D[0]], 30.0, D),
        (D, float("nan"), D),
        (D, -1.0, D),
        (D, 30.0, D[:2]),
    ],
)
def test_bad_inputs_raise(dates: list[dt.date], cost: float, bench: list[dt.date]) -> None:
    with pytest.raises(ValueError):
        run_backtest(RS, [], {}, dict.fromkeys(bench, 1.0), dates, cost_bps=cost)


@pytest.mark.parametrize("bad", [0.0, -1.0, float("nan")])
def test_bad_price_raises(bad: float) -> None:
    with pytest.raises(ValueError, match="prices"):
        run_backtest(RS, [], {"a": {D[0]: bad}}, dict.fromkeys(D, 1.0), D)
