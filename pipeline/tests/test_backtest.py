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


def stub(monkeypatch: pytest.MonkeyPatch, totals: dict[dt.date, dict[str, float]]) -> None:
    monkeypatch.setattr(engine, "macro_factor", lambda rules, obs, d: d)
    monkeypatch.setattr(
        engine,
        "compose",
        lambda rules, f: {g: CompositeScore(g, t, {}, "t") for g, t in totals[f["macro"]].items()},
    )


def px(**series: list[float]) -> dict[str, Any]:
    return {g: dict(zip(D, v, strict=False)) for g, v in series.items()}


S = 0.0015  # one side of the 30 bp round trip


def test_hand_checked_fixture(monkeypatch: pytest.MonkeyPatch) -> None:
    stub(monkeypatch, {D[0]: {"a": 70.0, "b": 30.0}, D[1]: {"a": 50.0, "b": 70.0}})  # 40/60 bands
    r = run_backtest(RS, [], px(a=[100, 110, 99], b=[100, 90, 81]), dict.fromkeys(D, 100.0), D)
    e1 = (1 - S) * 1.1  # buy a with all money, a +10%
    rot = 2 * e1 * S  # sell a, buy b: both sides on e1
    held = (e1 - rot) * 0.9  # b -10%
    e2 = held * (1 - S)  # final sale at end value
    assert [p["cost"] for p in r.periods] == pytest.approx([S, (rot + held * S) / e1])
    assert r.total_return == pytest.approx(e2 - 1)
    assert r.max_drawdown == pytest.approx(1 - e2 / e1)
    assert r.benchmark_return == 0.0
    assert r.hit_rate == pytest.approx(2 / 3)  # 2 of 3 calls right


def test_drifted_weights_pay_to_rebalance(monkeypatch: pytest.MonkeyPatch) -> None:
    stub(monkeypatch, dict.fromkeys(D[:2], {"a": 70.0, "b": 70.0}))
    r = run_backtest(RS, [], px(a=[100, 200, 200], b=[100, 100, 100]), dict.fromkeys(D, 1.0), D)
    e1 = (1 - S) * 1.5  # a doubles, b flat: weights drift to 2/3 and 1/3
    trade = 2 * abs(e1 / 2 - (1 - S))  # a: (1-S) held, e1/2 target; b the mirror
    assert r.periods[1]["cost"] == pytest.approx((trade * S + (e1 - trade * S) * S) / e1)


@pytest.mark.parametrize("prices", [[100, 200, 200], [100, 80, 60]])
def test_no_trade_midpoint_keeps_ending_wealth(
    monkeypatch: pytest.MonkeyPatch, prices: list[float]
) -> None:
    stub(monkeypatch, dict.fromkeys(D, {"a": 70.0}))
    bench = dict.fromkeys(D, 1.0)
    full = run_backtest(RS, [], px(a=prices), bench, D)
    ends = run_backtest(RS, [], px(a=prices), bench, [D[0], D[2]])
    assert full.total_return == pytest.approx(ends.total_return)
    assert ends.total_return == pytest.approx((1 - S) * prices[2] / 100 * (1 - S) - 1)


def test_missing_next_price_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    stub(monkeypatch, dict.fromkeys(D[:2], {"a": 70.0, "b": 70.0}))
    prices = px(a=[100, 200, 200], b=[100, 100, 100])
    del prices["b"][D[1]]  # gap after the decision must not change the D[0] holdings
    with pytest.raises(ValueError, match="missing price"):
        run_backtest(RS, [], prices, dict.fromkeys(D, 1.0), D)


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
