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


def test_hand_checked_fixture(monkeypatch: pytest.MonkeyPatch) -> None:
    stub(monkeypatch, {D[0]: {"a": 70.0, "b": 30.0}, D[1]: {"a": 50.0, "b": 70.0}})  # 40/60 bands
    r = run_backtest(RS, [], px(a=[100, 110, 99], b=[100, 90, 81]), dict.fromkeys(D, 100.0), D)
    # 15 bp per side: enter a; then sell a + buy b, and sell b at the end
    assert [p["cost"] for p in r.periods] == pytest.approx([0.0015, 0.0045])
    assert r.total_return == pytest.approx(1.0985 * 0.8955 - 1)
    assert r.max_drawdown == pytest.approx(0.1045)
    assert r.benchmark_return == 0.0
    assert r.hit_rate == pytest.approx(2 / 3)  # 2 of 3 calls right


def test_drifted_weights_pay_to_rebalance(monkeypatch: pytest.MonkeyPatch) -> None:
    stub(monkeypatch, dict.fromkeys(D[:2], {"a": 70.0, "b": 70.0}))
    r = run_backtest(RS, [], px(a=[100, 200, 200], b=[100, 100, 100]), dict.fromkeys(D, 1.0), D)
    # a drifts to 2/3: back to 50/50 trades 1/3, plus the final sale of everything
    assert [p["cost"] for p in r.periods] == pytest.approx([0.0015, 0.0005 + 0.0015])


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
