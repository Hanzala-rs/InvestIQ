"""Spec-based tests for the macro factor (P2.2), written without reading the implementation.

Focus: handoff §4 point-in-time rule (only release_date <= as_of may be used), determinism,
and the 0-100 score range.
"""

import datetime as dt
import random
import statistics
from typing import Any

import pytest

from pipeline.rules.loader import RuleSet
from pipeline.scoring.macro import FactorScore, Observation, macro_factor

START = dt.date(2022, 1, 1)
N = 40  # months 0..39 -> 2022-01 .. 2025-04
AS_OF = dt.date(2025, 6, 1)  # month 39 (2025-04) is released 2025-05-15


def month(i: int) -> dt.date:
    y, m = divmod(START.month - 1 + i, 12)
    return dt.date(START.year + y, m + 1, 1)


def release(i: int) -> dt.date:
    """Month end + 15 days, i.e. the 15th of the following month."""
    return month(i + 1) + dt.timedelta(days=14)


def ym(i: int) -> str:
    return month(i).strftime("%Y-%m")


def series(values: list[float], sid: str = "S") -> list[Observation]:
    return [Observation(sid, month(i), release(i), float(v)) for i, v in enumerate(values)]


def wiggle(i: int) -> float:
    """Deterministic non-constant history with a rising trend (latest month is the max)."""
    return 100.0 + i + (i % 3) * 0.5


BASE_VALUES = [wiggle(i) for i in range(N)]


def rules(transform: str = "level", extra: dict[str, Any] | None = None) -> RuleSet:
    data: dict[str, Any] = {
        "version": "spec1",
        "effective_from": dt.date(2026, 12, 19),
        "signals": {"sig": {"series_id": "S", "transform": transform}},
        "rule_groups": ["up", "down"],
        "sector_map": {"UP": "up", "DOWN": "down"},
        "rules": [
            {
                "id": "up_sig",
                "rule_group": "up",
                "signal": "sig",
                "direction": "tailwind",
                "weight": 1.0,
                "note": "Rising signal helps.",
            },
            {
                "id": "down_sig",
                "rule_group": "down",
                "signal": "sig",
                "direction": "headwind",
                "weight": 2.0,
                "note": "Rising signal hurts.",
            },
        ],
        "factor_weights": {"macro": 1.0},
        "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
    }
    if extra:
        data["signals"].update(extra["signals"])
        data["rules"] = [*data["rules"], *extra["rules"]]
    return RuleSet.model_validate(data)


def assert_in_range(result: dict[str, FactorScore]) -> None:
    for fs in result.values():
        assert fs.score is None or 0.0 <= fs.score <= 100.0, fs


# --- 1-4: look-ahead -------------------------------------------------------------------------


def test_future_releases_change_nothing() -> None:
    base = series(BASE_VALUES)
    future = [
        # a huge outlier for a month that is not released yet
        Observation("S", month(N), AS_OF + dt.timedelta(days=14), 1e12),
        # a huge revision of a past month, released after as_of
        Observation("S", month(30), AS_OF + dt.timedelta(days=1), -1e12),
        # a revision of the latest month, released long after
        Observation("S", month(N - 1), dt.date(2030, 1, 1), 1e9),
    ]
    for transform in ("level", "change_1m", "change_3m", "change_12m", "yoy"):
        rs = rules(transform)
        clean = macro_factor(rs, base, AS_OF)
        assert macro_factor(rs, base + future, AS_OF) == clean, transform
        assert macro_factor(rs, future + base, AS_OF) == clean, transform


def test_revision_used_only_once_released() -> None:
    rs = rules()
    base = series(BASE_VALUES)
    revised = Observation("S", month(N - 1), AS_OF, 555.0)  # released on as_of: in
    too_late = Observation("S", month(N - 1), AS_OF + dt.timedelta(days=1), 999.0)  # out

    plain = macro_factor(rs, base, AS_OF)["up"].components["up_sig"]
    assert plain["value"] == pytest.approx(BASE_VALUES[-1])

    with_rev = macro_factor(rs, [*base, revised, too_late], AS_OF)["up"].components["up_sig"]
    assert with_rev["value"] == pytest.approx(555.0)

    only_late = macro_factor(rs, [*base, too_late], AS_OF)["up"].components["up_sig"]
    assert only_late == plain


def test_release_on_as_of_is_included() -> None:
    rs = rules()
    obs = [*series(BASE_VALUES), Observation("S", month(N), AS_OF, 200.0)]
    comp = macro_factor(rs, obs, AS_OF)["up"].components["up_sig"]
    assert comp["as_of_month"] == ym(N)
    assert comp["value"] == pytest.approx(200.0)


def test_earlier_as_of_drops_unreleased_month() -> None:
    rs = rules()
    obs = series(BASE_VALUES)
    last_release = release(N - 1)
    assert macro_factor(rs, obs, last_release)["up"].components["up_sig"]["as_of_month"] == ym(
        N - 1
    )
    before = macro_factor(rs, obs, last_release - dt.timedelta(days=1))
    comp = before["up"].components["up_sig"]
    assert comp["as_of_month"] == ym(N - 2)
    assert comp["value"] == pytest.approx(BASE_VALUES[-2])
    # identical to scoring a dataset that never had the last month
    assert before == macro_factor(rs, obs[:-1], last_release - dt.timedelta(days=1))


def test_latest_release_per_period_wins() -> None:
    rs = rules()
    obs = [
        *series(BASE_VALUES),
        Observation("S", month(N - 1), release(N - 1) + dt.timedelta(days=3), 300.0),
        Observation("S", month(N - 1), release(N - 1) + dt.timedelta(days=2), 400.0),
    ]
    assert macro_factor(rs, obs, AS_OF)["up"].components["up_sig"]["value"] == pytest.approx(300.0)


# --- 5: duplicate releases -------------------------------------------------------------------


def test_same_period_same_release_raises() -> None:
    obs = [*series(BASE_VALUES), Observation("S", month(10), release(10), 1.0)]
    with pytest.raises(ValueError):
        macro_factor(rules(), obs, AS_OF)


# --- 6: determinism --------------------------------------------------------------------------


def test_deterministic_across_order_and_calls() -> None:
    rs = rules("change_3m")
    obs = series(BASE_VALUES) + [
        Observation("S", month(20), release(20) + dt.timedelta(days=5), 77.0)
    ]
    first = macro_factor(rs, obs, AS_OF)
    for seed in range(5):
        shuffled = obs[:]
        random.Random(seed).shuffle(shuffled)
        assert macro_factor(rs, shuffled, AS_OF) == first
    assert macro_factor(rs, obs, AS_OF) == first


# --- 7: range and clamping -------------------------------------------------------------------


@pytest.mark.parametrize("jump", [1e12, -1e12])
def test_extreme_jump_is_clamped(jump: float) -> None:
    # 39 flat months then a jump: z = sqrt(35) > z_cap, so c = ±1 exactly.
    obs = series([0.0] * (N - 1) + [jump])
    result = macro_factor(rules(), obs, AS_OF)
    assert_in_range(result)
    if jump > 0:
        assert result["up"].score == 100.0
        assert result["down"].score == 0.0
    else:
        assert result["up"].score == 0.0
        assert result["down"].score == 100.0


@pytest.mark.parametrize(
    "values",
    [
        [(-1) ** i * 1e9 for i in range(N)],
        [1e-9 * i for i in range(N)],
        [1e6 if i % 7 == 0 else -1e6 for i in range(N)],
        [float(2**i) for i in range(N)],
    ],
)
@pytest.mark.parametrize("transform", ["level", "change_1m", "change_12m", "yoy"])
def test_scores_always_in_range(values: list[float], transform: str) -> None:
    for z_cap in (0.1, 2.0, 50.0):
        assert_in_range(macro_factor(rules(transform), series(values), AS_OF, z_cap=z_cap))


def test_flat_series_scores_neutral() -> None:
    result = macro_factor(rules(), series([5.0] * N), AS_OF)
    assert result["up"].components["up_sig"]["z"] == 0.0
    assert result["up"].score == 50.0
    assert result["down"].score == 50.0


def test_z_matches_window_definition() -> None:
    result = macro_factor(rules(), series(BASE_VALUES), AS_OF, window=24, z_cap=100.0)
    hist = BASE_VALUES[-24:]
    z = (hist[-1] - statistics.mean(hist)) / statistics.pstdev(hist)
    comp = result["up"].components["up_sig"]
    # components may be rounded for storage; only the score's 4 dp is specified
    assert comp["z"] == pytest.approx(z, abs=1e-6)
    assert comp["contribution"] == pytest.approx(z / 100.0, abs=1e-6)
    assert result["up"].score == pytest.approx(round(50 + 50 * z / 100.0, 4))


# --- 8: direction ----------------------------------------------------------------------------


def test_tailwind_and_headwind_move_opposite() -> None:
    result = macro_factor(rules(), series(BASE_VALUES), AS_OF)
    up, down = result["up"].score, result["down"].score
    assert up is not None and down is not None
    assert up > 50.0 > down
    assert up - 50.0 == pytest.approx(50.0 - down, abs=1e-3)


# --- 9: missing history ----------------------------------------------------------------------


def test_too_little_history_is_missing() -> None:
    result = macro_factor(rules(), series(BASE_VALUES[:11]), AS_OF)  # 11 < min_history 12
    assert set(result) == {"up", "down"}
    for group, rid in (("up", "up_sig"), ("down", "down_sig")):
        assert "missing" in result[group].components[rid]
        assert result[group].score is None


def test_min_history_counts_transform_values() -> None:
    # change_1m over 12 months yields 11 values (missing); 13 months yields 12 (available).
    short = macro_factor(rules("change_1m"), series(BASE_VALUES[:12]), AS_OF)
    assert "missing" in short["up"].components["up_sig"]
    assert short["up"].score is None
    ok = macro_factor(rules("change_1m"), series(BASE_VALUES[:13]), AS_OF)
    assert "missing" not in ok["up"].components["up_sig"]
    assert ok["up"].score is not None


def test_history_released_after_as_of_does_not_count() -> None:
    # 40 months exist, but as_of only sees the first 11 releases.
    result = macro_factor(rules(), series(BASE_VALUES), release(10))
    assert "missing" in result["up"].components["up_sig"]
    assert result["up"].score is None


def test_missing_rule_is_left_out_of_group_score() -> None:
    extra = {
        "signals": {"thin": {"series_id": "T", "transform": "level"}},
        "rules": [
            {
                "id": "up_thin",
                "rule_group": "up",
                "signal": "thin",
                "direction": "tailwind",
                "weight": 5.0,
                "note": "Short history.",
            }
        ],
    }
    obs = series(BASE_VALUES) + series([1.0, 2.0, 3.0], sid="T")
    with_thin = macro_factor(rules(extra=extra), obs, AS_OF)
    assert "missing" in with_thin["up"].components["up_thin"]
    assert with_thin["up"].score == macro_factor(rules(), obs, AS_OF)["up"].score
