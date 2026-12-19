import datetime as dt
import random
from typing import Any

import pytest

from pipeline.rules import V1, load_rules
from pipeline.rules.loader import RuleSet
from pipeline.scoring.macro import Observation, macro_factor

AS_OF = dt.date(2026, 12, 15)


def ruleset(
    rules: list[dict[str, Any]], signals: dict[str, dict[str, str]] | None = None
) -> RuleSet:
    groups = sorted({r["rule_group"] for r in rules})
    return RuleSet.model_validate(
        {
            "version": "t",
            "effective_from": dt.date(2026, 1, 1),
            "signals": signals or {"s": {"series_id": "S", "transform": "level"}},
            "rule_groups": groups,
            "sector_map": {},
            "rules": [{"signal": "s", "weight": 1.0, "note": "n", **r} for r in rules],
            "factor_weights": {"macro": 1.0},
            "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
        }
    )


def series(
    values: list[float], sid: str = "S", end: tuple[int, int] = (2026, 11)
) -> list[Observation]:
    """Monthly observations ending at `end`, each released on the 5th of the next month."""
    y, m = end
    out = []
    for i, v in enumerate(reversed(values)):
        idx = y * 12 + m - 1 - i
        period = dt.date(idx // 12, idx % 12 + 1, 1)
        nxt = idx + 1
        out.append(Observation(sid, period, dt.date(nxt // 12, nxt % 12 + 1, 5), v))
    return out


RISING = [float(v) for v in range(12)] + [12.0]  # last value well above the mean


def test_tailwind_and_headwind_have_opposite_signs() -> None:
    rs = ruleset(
        [
            {"id": "a_s", "rule_group": "a", "direction": "tailwind"},
            {"id": "b_s", "rule_group": "b", "direction": "headwind"},
        ]
    )
    out = macro_factor(rs, series(RISING), AS_OF)
    assert out["a"].score is not None and out["a"].score > 50
    assert out["b"].score == pytest.approx(100 - out["a"].score)
    comp = out["a"].components["a_s"]
    assert comp["as_of_month"] == "2026-11" and comp["value"] == 12.0
    assert comp["contribution"] == -out["b"].components["b_s"]["contribution"]


def test_contribution_clamps_at_z_cap() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    out = macro_factor(rs, series([0.0] * 12 + [100.0]), AS_OF, z_cap=1.0)
    assert out["a"].components["a_s"]["z"] > 1
    assert out["a"].components["a_s"]["contribution"] == 1.0
    assert out["a"].score == 100.0


def test_flat_series_gives_zero_z() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    assert macro_factor(rs, series([3.0] * 12), AS_OF)["a"].score == 50.0


def test_missing_history() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    out = macro_factor(rs, series([1.0] * 11), AS_OF)
    assert out["a"].score is None
    assert out["a"].components["a_s"] == {
        "signal": "s",
        "series_id": "S",
        "missing": "insufficient history (11 < 12)",
    }
    assert macro_factor(rs, [], AS_OF)["a"].components["a_s"]["missing"] == "no data"


def test_weights_and_partial_missing() -> None:
    signals = {
        "s": {"series_id": "S", "transform": "level"},
        "t": {"series_id": "T", "transform": "level"},
        "u": {"series_id": "U", "transform": "level"},
    }
    rs = ruleset(
        [
            {"id": "a_s", "rule_group": "a", "direction": "tailwind", "weight": 3.0},
            {"id": "a_t", "rule_group": "a", "signal": "t", "direction": "tailwind"},
            {"id": "a_u", "rule_group": "a", "signal": "u", "direction": "tailwind"},
        ],
        signals,
    )
    obs = series([0.0] * 12 + [100.0]) + series([5.0] * 13, "T")  # U has no data
    out = macro_factor(rs, obs, AS_OF)["a"]
    assert out.score == 50 + 50 * (3 * 1.0 + 1 * 0.0) / 4  # missing U excluded from Σw
    assert "missing" in out.components["a_u"]


@pytest.mark.parametrize(
    ("transform", "expected"),
    [
        ("level", 300.0),
        ("change_1m", 10.0),
        ("change_3m", 30.0),
        ("change_12m", 120.0),
        ("yoy", (300 / 180 - 1) * 100),
    ],
)
def test_transforms(transform: str, expected: float) -> None:
    signals = {"s": {"series_id": "S", "transform": transform}}
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}], signals)
    obs = series([10.0 * i for i in range(1, 31)])  # 10, 20, ..., 300
    comp = macro_factor(rs, obs, AS_OF, min_history=1)["a"].components["a_s"]
    assert comp["value"] == pytest.approx(expected, abs=1e-6)


def test_yoy_skips_zero_base() -> None:
    signals = {"s": {"series_id": "S", "transform": "yoy"}}
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}], signals)
    out = macro_factor(rs, series([0.0] + [1.0] * 12), AS_OF, min_history=1)
    assert "missing" in out["a"].components["a_s"]  # the only yoy point has base 0


def test_revision_uses_latest_release_on_or_before_as_of() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    obs = series(RISING)
    nov = dt.date(2026, 11, 1)
    obs += [
        Observation("S", nov, dt.date(2026, 12, 10), 50.0),  # revision, known by as_of
        Observation("S", nov, dt.date(2026, 12, 20), 99.0),  # after as_of: ignored
    ]
    assert macro_factor(rs, obs, AS_OF)["a"].components["a_s"]["value"] == 50.0
    # as of before the first November release, October is the latest month
    early = macro_factor(rs, obs, dt.date(2026, 12, 1))["a"].components["a_s"]
    assert early["as_of_month"] == "2026-10"


def test_same_release_date_twice_is_an_error() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    dup = series(RISING) + [series(RISING)[0]]
    with pytest.raises(ValueError, match="two observations"):
        macro_factor(rs, dup, AS_OF)


def test_deterministic_under_shuffle() -> None:
    rules = load_rules(V1)
    obs = [
        o
        for i, sig in enumerate(rules.signals.values())
        for o in series([100 + ((j * (i + 3)) % 17) for j in range(40)], sig.series_id)
    ]
    first = macro_factor(rules, obs, AS_OF)
    random.Random(1).shuffle(obs)
    assert macro_factor(rules, obs, AS_OF) == first
    assert list(first) == list(rules.rule_groups)
    assert all(f.score is not None and 0 <= f.score <= 100 for f in first.values())


def test_v1_every_group_returns_a_score_object() -> None:
    rules = load_rules(V1)
    out = macro_factor(rules, [], AS_OF)
    assert set(out) == set(rules.rule_groups)
    assert all(f.score is None and f.entity == g for g, f in out.items())


@pytest.mark.parametrize(
    ("kwargs", "name"),
    [
        ({"window": 12.0}, "window"),
        ({"window": True}, "window"),
        ({"min_history": True}, "min_history"),
        ({"min_history": 0}, "min_history"),
        ({"min_history": 37}, "min_history"),
        ({"z_cap": True}, "z_cap"),
        ({"z_cap": float("nan")}, "z_cap"),
        ({"z_cap": float("inf")}, "z_cap"),
        ({"z_cap": -float("inf")}, "z_cap"),
        ({"z_cap": 0}, "z_cap"),
        ({"z_cap": -2.0}, "z_cap"),
    ],
)
def test_invalid_settings_raise(kwargs: dict[str, Any], name: str) -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    with pytest.raises(ValueError, match=name):
        macro_factor(rs, series(RISING), AS_OF, **kwargs)


def test_result_records_rule_version_and_settings() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    for obs in (series(RISING), []):  # scored and score None
        out = macro_factor(rs, obs, AS_OF, window=24, z_cap=3)["a"]
        assert out.rule_version == "t"
        assert out.settings == {"window": 24, "min_history": 12, "z_cap": 3}


def test_replay_from_recorded_settings() -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    obs = series([0.0, 1.0, 0.0, 1.0] * 3 + [2.0])  # z ~ 2.9: cap 2 and cap 4 differ
    first = macro_factor(rs, obs, AS_OF)["a"]
    assert macro_factor(rs, obs, AS_OF, **first.settings)["a"] == first  # type: ignore[arg-type]
    other = macro_factor(rs, obs, AS_OF, z_cap=4.0)["a"]
    assert other.score != first.score and other.settings != first.settings


@pytest.mark.parametrize("bad", [float("nan"), float("inf"), -float("inf")])
def test_eligible_non_finite_marks_signal_missing(bad: float) -> None:
    signals = {
        "s": {"series_id": "S", "transform": "level"},
        "t": {"series_id": "T", "transform": "level"},
    }
    rs = ruleset(
        [
            {"id": "a_s", "rule_group": "a", "direction": "tailwind"},
            {"id": "b_t", "rule_group": "b", "signal": "t", "direction": "tailwind"},
        ],
        signals,
    )
    clean = series(RISING, "T")
    out = macro_factor(rs, series([*RISING[:5], bad, *RISING[6:]]) + clean, AS_OF)
    assert out["a"].score is None
    assert out["a"].components["a_s"]["missing"] == "non-finite value in S"
    assert out["b"] == macro_factor(rs, clean, AS_OF)["b"]


@pytest.mark.parametrize("bad", [float("nan"), float("inf"), -float("inf")])
def test_future_or_superseded_non_finite_has_no_effect(bad: float) -> None:
    rs = ruleset([{"id": "a_s", "rule_group": "a", "direction": "tailwind"}])
    obs = series(RISING)
    nov, oct_ = dt.date(2026, 11, 1), dt.date(2026, 10, 1)
    noisy = obs + [
        Observation("S", nov, dt.date(2026, 12, 20), bad),  # released after as_of
        Observation("S", dt.date(2026, 12, 1), dt.date(2026, 12, 16), bad),  # future month
        Observation("S", oct_, dt.date(2026, 11, 1), bad),  # superseded by the Nov 5 release
    ]
    assert macro_factor(rs, noisy, AS_OF) == macro_factor(rs, obs, AS_OF)


def test_overflowing_transform_is_missing_not_inf() -> None:
    # Finite inputs whose change overflows to inf must not reach the score.
    rs = RuleSet.model_validate(
        {
            "version": "t",
            "effective_from": "2026-01-01",
            "signals": {"s": {"series_id": "S", "transform": "change_1m"}},
            "rule_groups": ["g"],
            "sector_map": {},
            "rules": [
                {
                    "id": "r",
                    "rule_group": "g",
                    "signal": "s",
                    "direction": "tailwind",
                    "weight": 1.0,
                    "note": "Overflow guard.",
                }
            ],
            "factor_weights": {"macro": 1.0},
            "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
        }
    )
    obs = [
        Observation(
            "S",
            dt.date(2023 + m // 12, m % 12 + 1, 1),
            dt.date(2026, 1, 1),
            1.7e308 if m % 2 else -1.7e308,
        )
        for m in range(30)
    ]
    result = macro_factor(rs, obs, dt.date(2026, 6, 1))["g"]
    assert result.score is None
    assert result.components["r"]["missing"] == "non-finite transform of S"
