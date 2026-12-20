import asyncio
import datetime as dt
from decimal import Decimal

import fakeredis

from pipeline.feed import Tick
from pipeline.feed.mock import MockFeed
from pipeline.live.streams import ALERTS, TICKS, consume, publish_ticks
from pipeline.live.triggers import Rule, TriggerConfig, TriggerEngine, load_triggers
from pipeline.rules.loader import BANNED

T0 = dt.datetime(2026, 1, 5, 5, 0, tzinfo=dt.UTC)


def _tick(i: int, price: str, volume: int = 1000) -> Tick:
    return Tick("LUCK", T0 + dt.timedelta(seconds=i), Decimal(price), volume, "mock")


def _engine(*rules: Rule) -> TriggerEngine:
    return TriggerEngine(TriggerConfig(version="t1", rules=list(rules)))


def test_price_move_fires_once_then_cooldown() -> None:
    e = _engine(Rule(id="m", kind="price_move_pct", params={"pct": 2}, cooldown_seconds=60))
    fired = [e.evaluate(_tick(i, p)) for i, p in enumerate(["100", "101", "102.5", "103", "99"])]
    assert [len(a) for a in fired] == [0, 0, 1, 0, 0]
    assert fired[2][0].message == "LUCK moved +2.5% since open (mock feed)."
    assert len(e.evaluate(_tick(70, "103"))) == 1  # cooldown over


def test_volume_spike() -> None:
    e = _engine(
        Rule(id="v", kind="volume_spike", params={"multiple": 3, "window": 5}, cooldown_seconds=0)
    )
    normal = [e.evaluate(_tick(i, "100", 1000 + 100 * (i % 3))) for i in range(10)]
    assert not any(normal)
    assert (
        e.evaluate(_tick(10, "100", 5000))[0].value == "4.55"
    )  # 5000 / mean(1200,1000,1100,1200,1000)


def test_end_to_end_fake_redis() -> None:
    r = fakeredis.FakeRedis(decode_responses=True)
    asyncio.run(publish_ticks(r, MockFeed(seed=3, interval=0, start=T0), ["LUCK", "HBL"], 400))
    alerts = consume(r, TriggerEngine(load_triggers("v1")), "g", "c1")
    assert alerts and r.xlen(ALERTS) == len(alerts) and r.xlen(TICKS) == 400
    assert r.xpending(TICKS, "g")["pending"] == 0
    assert consume(r, TriggerEngine(load_triggers("v1")), "g", "c1") == []  # all consumed
    assert {a.rule_version for a in alerts} == {"v1"}


def test_alert_text_is_neutral() -> None:
    e = _engine(
        Rule(id="m", kind="price_move_pct", params={"pct": 1}, cooldown_seconds=0),
        Rule(id="v", kind="volume_spike", params={"multiple": 2, "window": 1}, cooldown_seconds=0),
        Rule(id="x", kind="cross_level", params={"levels": {"LUCK": [101]}}, cooldown_seconds=0),
    )
    msgs = [
        a.message
        for i, p, v in [(0, "100", 10), (1, "102", 50), (2, "99", 200)]
        for a in e.evaluate(_tick(i, p, v))
    ]
    assert len(msgs) >= 5 and all("(mock feed)" in m and not BANNED.search(m) for m in msgs)
