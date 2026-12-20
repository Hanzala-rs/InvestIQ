"""Deterministic live trigger rules loaded from `pipeline/rules/triggers_<version>.yaml`."""

from __future__ import annotations

import datetime as dt
import os
from collections import deque
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field

from pipeline.feed import Tick

RULES_DIR = Path(__file__).resolve().parent.parent / "rules"


class Rule(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")
    id: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    kind: Literal["price_move_pct", "volume_spike", "cross_level"]
    params: dict[str, Any]
    cooldown_seconds: int = Field(ge=0)


class TriggerConfig(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")
    version: str
    rules: list[Rule]


@dataclass(frozen=True)
class Alert:
    rule_id: str
    rule_version: str
    ticker: str
    ts: dt.datetime
    value: str
    message: str


def load_triggers(version: str | None = None) -> TriggerConfig:
    v = version or os.environ.get("TRIGGER_RULES_VERSION", "v1")
    path = RULES_DIR / f"triggers_{v}.yaml"
    return TriggerConfig.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))


class TriggerEngine:
    # shortcut: state lives in memory per consumer and the first tick seen is the "session open";
    # move to Redis hashes + a market-hours calendar when several consumers share a group.
    def __init__(self, config: TriggerConfig) -> None:
        self.config = config
        self.open: dict[str, Decimal] = {}
        self.last: dict[str, Decimal] = {}
        self.volumes: dict[tuple[str, str], deque[int]] = {}
        self.fired: dict[tuple[str, str], dt.datetime] = {}

    def evaluate(self, tick: Tick) -> list[Alert]:
        prev = self.last.get(tick.ticker)
        open_ = self.open.setdefault(tick.ticker, tick.price)
        self.last[tick.ticker] = tick.price
        tag = " (mock feed)." if tick.source == "mock" else "."
        alerts = []
        for rule in self.config.rules:
            hit = self._check(rule, tick, prev, open_)
            if hit is None:
                continue
            key = (rule.id, tick.ticker)
            last = self.fired.get(key)
            if last is not None and (tick.ts - last).total_seconds() < rule.cooldown_seconds:
                continue
            self.fired[key] = tick.ts
            value, text = hit
            alerts.append(
                Alert(rule.id, self.config.version, tick.ticker, tick.ts, value, text + tag)
            )
        return alerts

    def _check(
        self, rule: Rule, tick: Tick, prev: Decimal | None, open_: Decimal
    ) -> tuple[str, str] | None:
        p, t = rule.params, tick.ticker
        if rule.kind == "price_move_pct":
            pct = (tick.price - open_) / open_ * 100
            if abs(pct) >= Decimal(str(p["pct"])):
                return f"{pct:.2f}", f"{t} moved {pct:+.1f}% since open"
        elif rule.kind == "volume_spike":
            window = self.volumes.setdefault((rule.id, t), deque(maxlen=int(p["window"])))
            mean = sum(window) / len(window) if window else 0.0
            full = len(window) == window.maxlen
            window.append(tick.volume)
            if full and mean > 0 and tick.volume >= float(p["multiple"]) * mean:
                ratio = tick.volume / mean
                return (
                    f"{ratio:.2f}",
                    f"{t} volume {tick.volume} is {ratio:.1f}x its recent average",
                )
        elif prev is not None:  # cross_level
            for level in map(Decimal, map(str, p["levels"].get(t, []))):
                if prev < level <= tick.price or prev > level >= tick.price:
                    side = "above" if tick.price >= level else "below"
                    return f"{level}", f"{t} crossed {side} {level}"
        return None
