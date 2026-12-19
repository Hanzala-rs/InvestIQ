import datetime as dt
import json
import random
from typing import Any

import pytest
from sqlalchemy.orm import Session

from pipeline.rules import V1, load_rules
from pipeline.rules.loader import RuleSet
from pipeline.scoring.composer import CompositeScore, compose, write_sector_scores
from pipeline.scoring.macro import FactorScore, Observation, macro_factor

WEIGHTS = {"macro": 2.0, "flows": 1.0, "commodity": 1.0}


def ruleset(weights: dict[str, float] | None = None, version: str = "t") -> RuleSet:
    return RuleSet.model_validate(
        {
            "version": version,
            "effective_from": dt.date(2026, 1, 1),
            "signals": {"s": {"series_id": "S", "transform": "level"}},
            "rule_groups": ["a", "b"],
            "sector_map": {"A SECTOR": "a"},
            "factor_weights": weights or WEIGHTS,
            "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
            "rules": [
                {"id": f"{g}_s", "rule_group": g, "signal": "s", "direction": "tailwind",
                 "weight": 1.0, "note": "n"}
                for g in ("a", "b")
            ],
        }
    )  # fmt: skip


def fs(group: str, score: float | None, version: str = "t") -> FactorScore:
    return FactorScore(group, score, {"r": {"z": 1.0}}, version, {"window": 36})


def factor(scores: dict[str, float | None], version: str = "t") -> dict[str, FactorScore]:
    return {g: fs(g, s, version) for g, s in scores.items()}


def test_weighted_mean() -> None:
    out = compose(ruleset(), {"macro": factor({"a": 80.0, "b": 20.0}),
                              "flows": factor({"a": 50.0, "b": 50.0}),
                              "commodity": factor({"a": 20.0, "b": 70.0})})  # fmt: skip
    assert out["a"].total == round((2 * 80 + 50 + 20) / 4, 4)
    assert out["b"].total == round((2 * 20 + 50 + 70) / 4, 4)
    a = out["a"].components["macro"]
    assert a == {"score": 80.0, "weight": 2.0, "settings": {"window": 36},
                 "components": {"r": {"z": 1.0}}}  # fmt: skip
    assert out["a"].rule_version == "t"
    json.dumps({g: c.components for g, c in out.items()})  # JSON-serialisable


def test_missing_factor_excluded_and_recorded() -> None:
    out = compose(ruleset(), {"macro": factor({"a": 80.0, "b": None}),
                              "flows": factor({"a": 40.0})})  # fmt: skip
    assert out["a"].total == round((2 * 80 + 40) / 3, 4)
    assert out["a"].components["commodity"] == {"weight": 1.0, "missing": "not supplied"}
    assert out["b"].total is None
    assert out["b"].components["macro"] == {"weight": 2.0, "missing": "no score"}
    assert out["b"].components["flows"]["missing"] == "not supplied"


def test_all_missing_is_none() -> None:
    out = compose(ruleset(), {"macro": factor({"a": None, "b": None})})
    assert out["a"].total is None and out["b"].total is None


def test_mixed_rule_version_rejected() -> None:
    with pytest.raises(ValueError, match="rule_version"):
        compose(ruleset(), {"macro": factor({"a": 1.0}), "flows": factor({"a": 1.0}, "v0")})


def test_unknown_factor_rejected() -> None:
    with pytest.raises(ValueError, match="factor_weights"):
        compose(ruleset(), {"sentiment": factor({"a": 1.0})})


def test_deterministic_under_shuffled_input() -> None:
    rng = random.Random(7)
    base: dict[str, dict[str, float | None]] = {
        "macro": {"a": 61.3, "b": 12.7},
        "flows": {"a": 33.1, "b": None},
        "commodity": {"a": 77.9, "b": 45.5},
    }
    expected = compose(ruleset(), {n: factor(s) for n, s in base.items()})
    for _ in range(10):
        names = list(base)
        rng.shuffle(names)
        shuffled = {n: factor(dict(rng.sample(sorted(base[n].items()), 2))) for n in names}
        assert compose(ruleset(), shuffled) == expected


def test_swapped_group_key_rejected() -> None:
    with pytest.raises(ValueError, match="factor macro: key 'a'"):
        compose(ruleset(), {"macro": {"a": fs("b", 80.0)}})


def test_unknown_group_key_rejected() -> None:
    with pytest.raises(ValueError, match="factor macro: key 'z'"):
        compose(ruleset(), {"macro": {"z": fs("z", 80.0)}})


@pytest.mark.parametrize("score", [120.0, -1.0, float("nan"), float("inf")])
def test_out_of_range_score_rejected(score: float) -> None:
    with pytest.raises(ValueError, match="not in 0..100"):
        compose(ruleset(), {"macro": factor({"a": score})})


def test_huge_weight_does_not_overflow() -> None:
    out = compose(ruleset({"macro": 1e308, "flows": 1e308}), {"macro": factor({"a": 80.0})})
    assert out["a"].total == 80.0
    out = compose(ruleset({"macro": 1e308, "flows": 1e308}),
                  {"macro": factor({"a": 80.0}), "flows": factor({"a": 40.0})})  # fmt: skip
    assert out["a"].total == 60.0


@pytest.mark.parametrize(
    "composites",
    [
        {"a": CompositeScore("b", 50.0, {}, "t")},  # entity mismatch
        {"z": CompositeScore("z", 50.0, {}, "t")},  # unknown group
        {"a": CompositeScore("a", float("nan"), {}, "t")},
        {"a": CompositeScore("a", 100.5, {}, "t")},
    ],
)
def test_write_rejects_bad_composites_before_db(composites: dict[str, CompositeScore]) -> None:
    with Session() as unbound, pytest.raises(ValueError):  # raises before touching the DB
        write_sector_scores(unbound, dt.date(2026, 12, 15), ruleset(), composites)


def series(values: list[float], sid: str) -> list[Observation]:
    """Monthly observations ending 2026-11, each released on the 5th of the next month."""
    out = []
    for i, v in enumerate(reversed(values)):
        idx = 2026 * 12 + 10 - i
        nxt = idx + 1
        period = dt.date(idx // 12, idx % 12 + 1, 1)
        out.append(Observation(sid, period, dt.date(nxt // 12, nxt % 12 + 1, 5), v))
    return out


def test_v1_end_to_end_with_macro_factor() -> None:
    rules = load_rules(V1)
    assert rules.factor_weights == {"macro": 1.0}
    obs: list[Any] = []
    for i, sig in enumerate(sorted({s.series_id for s in rules.signals.values()})):
        obs += series([100.0 + i + m * (1 + i % 3) for m in range(30)], sig)
    macro = macro_factor(rules, obs, dt.date(2026, 12, 15))
    out = compose(rules, {"macro": macro})
    assert set(out) == set(rules.rule_groups)
    for group, comp in out.items():
        assert comp.rule_version == rules.version
        assert comp.total == macro[group].score  # single factor: composite == factor score
        assert comp.components["macro"]["settings"] == macro[group].settings
    assert compose(rules, {"macro": macro}) == out
