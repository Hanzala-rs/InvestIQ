"""Load and validate the macro -> sector rules YAML (handoff §4: rules are config)."""

import datetime as dt
import re
from collections.abc import Hashable
from pathlib import Path
from typing import Annotated, Any, Literal, Self

import yaml
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from yaml.constructor import ConstructorError

V1 = Path(__file__).with_name("v1.yaml")

Name = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]*$")]
# Regulatory wording (CLAUDE.md hard rules); whole words, case-insensitive.
BANNED = re.compile(r"\b(buy|sell|hold|guaranteed|advice|advisor)\b|\btarget\s+price\b", re.I)
Factor = Literal["macro", "flows", "commodity", "valuation", "momentum", "quality"]


class _Model(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")


class Signal(_Model):
    series_id: str = Field(min_length=1, max_length=64)
    transform: Literal["level", "change_1m", "change_3m", "change_12m", "yoy"]


class Rule(_Model):
    id: Name
    rule_group: Name
    signal: Name
    direction: Literal["tailwind", "headwind"]
    weight: float = Field(gt=0, allow_inf_nan=False)
    note: str = Field(min_length=1)

    @model_validator(mode="after")
    def _no_banned_words(self) -> Self:
        if m := BANNED.search(self.note):
            raise ValueError(f"rule {self.id}: note uses banned word {m.group(0)!r}")
        return self


class SignalBands(_Model):
    """Score cut-offs for the signal label: < headwind_below, >= tailwind_from, else neutral."""

    headwind_below: float = Field(ge=0, le=100, allow_inf_nan=False)
    tailwind_from: float = Field(ge=0, le=100, allow_inf_nan=False)

    @model_validator(mode="after")
    def _ordered(self) -> Self:
        if self.headwind_below > self.tailwind_from:
            raise ValueError("signal_bands: headwind_below must be <= tailwind_from")
        return self


class RuleSet(_Model):
    version: str = Field(min_length=1)  # stored as rule_version on every score row
    effective_from: dt.date
    signals: dict[Name, Signal]
    rule_groups: tuple[Name, ...]
    sector_map: dict[str, Name]
    rules: tuple[Rule, ...]
    factor_weights: dict[Factor, Annotated[float, Field(gt=0, allow_inf_nan=False)]] = Field(
        min_length=1
    )
    signal_bands: SignalBands

    @model_validator(mode="after")
    def _cross_check(self) -> Self:
        groups = set(self.rule_groups)
        if len(groups) != len(self.rule_groups):
            raise ValueError("rule_groups: duplicate group")
        for sector, group in self.sector_map.items():
            if group not in groups:
                raise ValueError(f"sector_map[{sector!r}]: unknown rule_group {group!r}")
        ids = [r.id for r in self.rules]
        if len(set(ids)) != len(ids):
            raise ValueError("rules: duplicate rule id")
        for r in self.rules:
            if r.rule_group not in groups:
                raise ValueError(f"rule {r.id}: unknown rule_group {r.rule_group!r}")
            if r.signal not in self.signals:
                raise ValueError(f"rule {r.id}: unknown signal {r.signal!r}")
        if empty := groups - {r.rule_group for r in self.rules}:
            raise ValueError(f"rule_groups without a rule: {sorted(empty)}")
        return self


class _UniqueKeyLoader(yaml.SafeLoader):
    """SafeLoader that rejects repeated mapping keys (plain safe_load keeps the last one)."""

    def construct_mapping(self, node: yaml.MappingNode, deep: bool = False) -> dict[Hashable, Any]:
        mapping = super().construct_mapping(node, deep)  # also rejects unhashable keys
        seen: set[Hashable] = set()
        for key_node, _ in node.value:
            key = self.construct_object(key_node, deep=deep)
            if key in seen:
                raise ConstructorError(None, None, f"duplicate key {key!r}", key_node.start_mark)
            seen.add(key)
        return mapping


def load_rules(path: Path) -> RuleSet:
    """Parse a rules file; raises ValueError (pydantic.ValidationError) naming the bad field,
    or yaml ConstructorError naming a duplicate key and its line."""
    text = path.read_text(encoding="utf-8")
    return RuleSet.model_validate(yaml.load(text, Loader=_UniqueKeyLoader))  # noqa: S506 - safe subclass
