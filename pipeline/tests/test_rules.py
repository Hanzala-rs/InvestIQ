import copy
import datetime as dt
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
import yaml
from pydantic import ValidationError
from yaml.constructor import ConstructorError

from pipeline.rules import V1, load_rules

BASE: dict[str, Any] = {
    "version": "test1",
    "effective_from": dt.date(2026, 12, 19),
    "signals": {"policy_rate": {"series_id": "SBP_POLICY_RATE", "transform": "change_3m"}},
    "rule_groups": ["banks", "cement"],
    "sector_map": {"COMMERCIAL BANKS": "banks", "CEMENT": "cement"},
    "rules": [
        {
            "id": "banks_policy_rate",
            "rule_group": "banks",
            "signal": "policy_rate",
            "direction": "tailwind",
            "weight": 1.0,
            "note": "Wider spreads; buyback news is not a banned word.",
        },
        {
            "id": "cement_policy_rate",
            "rule_group": "cement",
            "signal": "policy_rate",
            "direction": "headwind",
            "weight": 0.5,
            "note": "Costlier construction credit.",
        },
    ],
    "factor_weights": {"macro": 1.0, "flows": 0.5},
    "signal_bands": {"headwind_below": 40, "tailwind_from": 60},
}


def write(tmp_path: Path, edit: Callable[[dict[str, Any]], object] = lambda d: None) -> Path:
    data = copy.deepcopy(BASE)
    edit(data)
    path = tmp_path / "rules.yaml"
    path.write_text(yaml.safe_dump(data), encoding="utf-8")
    return path


def test_valid_file_loads_deterministically(tmp_path: Path) -> None:
    path = write(tmp_path)
    rules = load_rules(path)
    assert rules.version == "test1"
    assert rules.effective_from == dt.date(2026, 12, 19)
    assert [r.id for r in rules.rules] == ["banks_policy_rate", "cement_policy_rate"]
    assert rules.factor_weights == {"macro": 1.0, "flows": 0.5}
    assert load_rules(path) == rules


def _rule(**kw: object) -> Callable[[dict[str, Any]], object]:
    return lambda d: d["rules"][0].update(kw)


@pytest.mark.parametrize(
    ("edit", "match"),
    [
        (lambda d: d.pop("version"), "version"),
        (lambda d: d.update(version=""), "version"),
        (_rule(signal="cpi"), "unknown signal"),
        (_rule(rule_group="autos"), "unknown rule_group"),
        (lambda d: d["sector_map"].update(AUTOS="autos"), "sector_map"),
        (_rule(direction="up"), "direction"),
        (_rule(weight=0), "weight"),
        (_rule(weight=-1.0), "weight"),
        (_rule(weight=float("inf")), "weight"),
        (_rule(id="cement_policy_rate"), "duplicate rule id"),
        (lambda d: d.update(extra=1), "extra"),
        (_rule(colour="red"), "colour"),
        (_rule(note="Time to buy."), "banned word 'buy'"),
        (_rule(note="Raises the Target Price."), "banned word 'Target Price'"),
        (lambda d: d["rule_groups"].append("autos"), "without a rule"),
        (lambda d: d["rule_groups"].append("banks"), "duplicate group"),
        (lambda d: d["signals"].update(Bad={"series_id": "X", "transform": "level"}), "signals"),
        (lambda d: d.pop("factor_weights"), "factor_weights"),
        (lambda d: d.update(factor_weights={}), "factor_weights"),
        (lambda d: d["factor_weights"].update(sentiment=1.0), "factor_weights"),
        (lambda d: d["factor_weights"].update(macro=0), "factor_weights"),
        (lambda d: d["factor_weights"].update(macro=-1.0), "factor_weights"),
        (lambda d: d["factor_weights"].update(macro=float("inf")), "factor_weights"),
        (lambda d: d.pop("signal_bands"), "signal_bands"),
        (lambda d: d["signal_bands"].pop("tailwind_from"), "tailwind_from"),
        (lambda d: d["signal_bands"].update(extra=1), "extra"),
        (lambda d: d["signal_bands"].update(headwind_below=-1), "headwind_below"),
        (lambda d: d["signal_bands"].update(tailwind_from=101), "tailwind_from"),
        (lambda d: d["signal_bands"].update(tailwind_from=float("nan")), "tailwind_from"),
        (lambda d: d["signal_bands"].update(headwind_below=61), "headwind_below must be <="),
    ],
)
def test_invalid_file_is_rejected(
    tmp_path: Path, edit: Callable[[dict[str, Any]], object], match: str
) -> None:
    with pytest.raises(ValidationError, match=match):
        load_rules(write(tmp_path, edit))


@pytest.mark.parametrize(
    ("old", "new", "key"),
    [
        ("version: test1\n", "version: test1\nversion: test2\n", "version"),
        ("  weight: 0.5\n", "  weight: 0.5\n  weight: 5.0\n", "weight"),
        (
            "    transform: change_3m\n",
            "    transform: change_3m\n    transform: level\n",
            "transform",
        ),
    ],
)
def test_duplicate_yaml_key_is_rejected(tmp_path: Path, old: str, new: str, key: str) -> None:
    # Raw text: a dict round-trip would drop the duplicate before the loader sees it.
    path = write(tmp_path)
    text = path.read_text(encoding="utf-8")
    assert text.count(old) == 1
    path.write_text(text.replace(old, new), encoding="utf-8")
    with pytest.raises(ConstructorError, match=rf"duplicate key '{key}'[\s\S]*line \d+"):
        load_rules(path)


def test_shipped_v1_loads() -> None:
    v1 = load_rules(V1)
    assert v1.version == "v1"
    assert v1.factor_weights == {"macro": 1.0}
    assert (v1.signal_bands.headwind_below, v1.signal_bands.tailwind_from) == (40, 60)
