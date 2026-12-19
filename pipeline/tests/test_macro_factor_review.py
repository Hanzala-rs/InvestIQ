"""Regression tests for Codex's PR #18 findings.

Settings validation, reproducibility (rule_version + settings) and non-finite data.

Reuses the spec fixtures; written against the contract, not the implementation.
"""

import datetime as dt
import math
from typing import Any

import pytest

from pipeline.rules.loader import RuleSet
from pipeline.scoring.macro import Observation, macro_factor
from pipeline.tests.test_macro_factor_spec import (
    AS_OF,
    BASE_VALUES,
    N,
    month,
    release,
    rules,
    series,
)

DAY = dt.timedelta(days=1)

# --- P0 #1: settings are validated before scoring --------------------------------------------


@pytest.mark.parametrize("z_cap", [-2.0, 0.0, math.nan, math.inf, -math.inf, True, 0])
def test_invalid_z_cap_raises(z_cap: Any) -> None:
    with pytest.raises(ValueError):
        macro_factor(rules(), series(BASE_VALUES), AS_OF, z_cap=z_cap)


@pytest.mark.parametrize(
    "settings",
    [
        {"window": 0, "min_history": 1},
        {"window": -1, "min_history": 1},
        {"window": 2.5, "min_history": 1},
        {"window": True, "min_history": 1},
        {"window": 36, "min_history": 0},
        {"window": 36, "min_history": 37},
        {"window": 36, "min_history": 1.5},
        {"window": 36, "min_history": True},
    ],
)
def test_invalid_window_or_min_history_raises(settings: dict[str, Any]) -> None:
    with pytest.raises(ValueError):
        macro_factor(rules(), series(BASE_VALUES), AS_OF, **settings)


@pytest.mark.parametrize(
    "settings",
    [
        {"window": 12, "min_history": 12},
        {"window": 1, "min_history": 1},
        {"z_cap": 1e-9},
    ],
)
def test_boundary_settings_are_accepted(settings: dict[str, Any]) -> None:
    for fs in macro_factor(rules(), series(BASE_VALUES), AS_OF, **settings).values():
        assert fs.score is None or 0.0 <= fs.score <= 100.0


# --- P0 #2: results carry rule_version and their effective settings ----------------------------


@pytest.mark.parametrize(("z_cap", "expected"), [(2.0, 90.9431), (4.0, 70.4715)])
def test_cap_changes_score_and_is_recorded(z_cap: float, expected: float) -> None:
    obs = series(BASE_VALUES)
    rs = rules()
    result = macro_factor(rs, obs, AS_OF, z_cap=z_cap)
    up = result["up"]
    assert up.score == pytest.approx(expected, abs=1e-4)
    assert up.settings == {"window": 36, "min_history": 12, "z_cap": z_cap}
    assert up.rule_version == rs.version
    # replay from what the result recorded reproduces it exactly
    for fs in result.values():
        recorded: dict[str, Any] = fs.settings
        assert macro_factor(rs, obs, AS_OF, **recorded) == result


def test_explicit_settings_are_recorded() -> None:
    result = macro_factor(rules(), series(BASE_VALUES), AS_OF, window=24, min_history=6, z_cap=3.0)
    for fs in result.values():
        assert fs.settings == {"window": 24, "min_history": 6, "z_cap": 3.0}


@pytest.mark.parametrize("obs", [series(BASE_VALUES), series(BASE_VALUES[:5]), []])
def test_rule_version_on_every_group(obs: list[Observation]) -> None:
    rs = rules()
    result = macro_factor(rs, obs, AS_OF)
    assert set(result) == {"up", "down"}
    for fs in result.values():
        assert fs.rule_version == rs.version == "spec1"
        assert fs.settings == {"window": 36, "min_history": 12, "z_cap": 2.0}
    if len(obs) < 12:
        assert all(fs.score is None for fs in result.values())


# --- P1 #3: non-finite observations ----------------------------------------------------------

BAD = [math.nan, math.inf, -math.inf]
EXTRA = {
    "signals": {"other": {"series_id": "T", "transform": "level"}},
    "rules": [
        {
            "id": "up_other",
            "rule_group": "up",
            "signal": "other",
            "direction": "tailwind",
            "weight": 3.0,
            "note": "Second signal.",
        }
    ],
}


def with_last(values: list[float], last: float) -> list[float]:
    return [*values[:-1], last]


@pytest.mark.parametrize("bad", BAD)
def test_non_finite_eligible_value_makes_signal_missing(bad: float) -> None:
    rs = rules(extra=EXTRA)
    base = series(BASE_VALUES)
    baseline = macro_factor(rs, base + series(BASE_VALUES, sid="T"), AS_OF)
    result = macro_factor(rs, base + series(with_last(BASE_VALUES, bad), sid="T"), AS_OF)

    assert "missing" in result["up"].components["up_other"]
    assert result["up"].components["up_sig"] == baseline["up"].components["up_sig"]
    # the missing rule is left out, so `up` scores as if only `sig` existed
    assert result["up"].score == macro_factor(rules(), base, AS_OF)["up"].score
    assert result["down"] == baseline["down"]


@pytest.mark.parametrize("bad", BAD)
def test_non_finite_shared_signal_is_missing_in_every_group(bad: float) -> None:
    result = macro_factor(rules(), series(with_last(BASE_VALUES, bad)), AS_OF)
    for group, rid in (("up", "up_sig"), ("down", "down_sig")):
        assert "missing" in result[group].components[rid]
        assert result[group].score is None
        assert result[group].rule_version == "spec1"


@pytest.mark.parametrize("bad", BAD)
def test_non_finite_after_as_of_changes_nothing(bad: float) -> None:
    rs = rules()
    base = series(BASE_VALUES)
    future = [
        Observation("S", month(N), AS_OF + DAY, bad),  # new month, not yet released
        Observation("S", month(N - 1), AS_OF + DAY, bad),  # revision of latest month, too late
        Observation("S", month(10), AS_OF + 30 * DAY, bad),  # revision of an old month, too late
    ]
    assert macro_factor(rs, base + future, AS_OF) == macro_factor(rs, base, AS_OF)


@pytest.mark.parametrize("bad", BAD)
def test_non_finite_superseded_by_valid_revision_changes_nothing(bad: float) -> None:
    rs = rules()
    revision = Observation("S", month(N - 1), release(N - 1) + 2 * DAY, 555.0)
    tainted = [*series(with_last(BASE_VALUES, bad)), revision]
    clean = [*series(BASE_VALUES), revision]
    result = macro_factor(rs, tainted, AS_OF)
    assert result == macro_factor(rs, clean, AS_OF)
    assert result["up"].components["up_sig"]["value"] == pytest.approx(555.0)


def test_statistics_overflow_marks_only_that_signal_missing() -> None:
    # PR #20: all values finite, but fmean's fsum overflows; must not abort other groups.
    def rule(rid: str, group: str, signal: str) -> dict[str, Any]:
        return {
            "id": rid,
            "rule_group": group,
            "signal": signal,
            "direction": "tailwind",
            "weight": 1.0,
            "note": "Overflow isolation.",
        }

    rs = RuleSet.model_validate(
        {
            "version": "ovf1",
            "factor_weights": {"macro": 1.0},
            "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
            "effective_from": dt.date(2026, 12, 19),
            "signals": {
                "hot": {"series_id": "S", "transform": "level"},
                "calm": {"series_id": "T", "transform": "level"},
            },
            "rule_groups": ["hot_group", "calm_group"],
            "sector_map": {},
            "rules": [rule("hot_r", "hot_group", "hot"), rule("calm_r", "calm_group", "calm")],
        }
    )
    calm = series(BASE_VALUES, sid="T")
    result = macro_factor(rs, series([1e308] * 39 + [9e307]) + calm, AS_OF)
    assert result["hot_group"].score is None
    assert result["hot_group"].components["hot_r"]["missing"] == "non-finite transform of S"
    assert result["calm_group"] == macro_factor(rs, calm, AS_OF)["calm_group"]
