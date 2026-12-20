"""P5.4 notifications: prefs API, dispatch fan-out, morning brief, email disclaimer."""

import datetime as dt
import re
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db import get_session
from app.main import app
from app.models.auth import PushSubscription
from app.notify.brief import build_brief
from app.notify.dispatch import dispatch
from app.notify.email import DISCLAIMER, body_with_disclaimer

BANNED = re.compile(r"\b(buy|sell|hold|target price|guaranteed|advice|advisor)\b", re.I)
SEED = (
    "INSERT INTO users (id, email) VALUES (1, 'a@x.com'), (2, 'b@x.com'), (3, 'c@x.com');"
    'INSERT INTO sessions ("userId", expires, "sessionToken") '
    "VALUES (1, now() + interval '1 day', 'good');"
    "INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement');"
    "INSERT INTO instruments (ticker, name, sector_id) VALUES "
    "('LUCK', 'Lucky Cement', 1), ('DGKC', 'DG Khan Cement', 1);"
    "INSERT INTO watchlist (user_id, ticker) VALUES (1, 'LUCK'), (2, 'LUCK'), (3, 'DGKC');"
    "INSERT INTO notification_prefs (user_id, email, push, morning_brief) VALUES "
    "(1, true, true, true), (2, false, false, false), (3, true, false, false);"
    "INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) "
    "VALUES ('https://push.example/1', 1, 'k', 'a');"
    "INSERT INTO prices_daily VALUES ('LUCK', '2026-12-19', 800, 820, 790, 812.5, 1000);"
    "INSERT INTO stock_scores (date, ticker, rule_version, total, components) "
    "VALUES ('2026-12-19', 'LUCK', 'v1', 61.4, '{}');"
    "INSERT INTO macro_series VALUES ('CPI_YOY', '2026-11-01', '2026-12-01', 4.1, 'pct', 'pbs'),"
    "('CPI_YOY', '2026-12-01', '2026-12-25', 9.9, 'pct', 'pbs')"
)
ALERT = {
    "rule_id": "price_jump",
    "rule_version": "v1",
    "ticker": "LUCK",
    "ts": "2026-12-19T05:00:00+00:00",
    "value": "3.1",
    "message": "LUCK moved 3.1% since the open",
}


@pytest.fixture
def engine(scratch_db_url: str) -> Iterator[sa.Engine]:
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    eng = sa.create_engine(scratch_db_url)
    with eng.begin() as conn:
        conn.execute(sa.text(SEED))
    yield eng
    eng.dispose()


@pytest.mark.db
def test_prefs_round_trip_and_401(engine: sa.Engine) -> None:
    def session() -> Iterator[Session]:
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = session
    try:
        c = TestClient(app)
        assert c.get("/api/me/notifications").status_code == 401
        c.cookies.set("authjs.session-token", "good")
        new = {"email": False, "push": True, "morning_brief": True, "alerts_for": "off"}
        assert c.put("/api/me/notifications", json=new).json() == new
        assert c.get("/api/me/notifications").json() == new
        bad = {"endpoint": "http://evil.local/x", "keys": {"p256dh": "k", "auth": "a"}}
        assert c.post("/api/me/push-subscriptions", json=bad).status_code == 422
    finally:
        app.dependency_overrides.clear()


@pytest.mark.db
def test_dispatch_watchlist_only_respects_channels_and_dedupes(engine: sa.Engine) -> None:
    emails: list[tuple[str, str, str]] = []
    pushes: list[tuple[str, str]] = []

    def push(sub: PushSubscription, text: str) -> None:
        pushes.append((sub.endpoint, text))

    with Session(engine) as s:
        for _ in range(2):  # second run is a no-op
            dispatch(s, ALERT, lambda *a: emails.append(a), push)
    # user 1: email + push; user 2: no channels; user 3: watches DGKC only
    assert [e[0] for e in emails] == ["a@x.com"]
    assert "(mock feed)" in emails[0][2]
    assert pushes == [("https://push.example/1", "LUCK moved 3.1% since the open (mock feed)")]


@pytest.mark.db
@pytest.mark.parametrize("public", [True, False])
def test_brief_wording_and_score_gate(engine: sa.Engine, public: bool) -> None:
    with Session(engine) as s:
        dispatch(s, ALERT, lambda *a: None, lambda *a: None)
        s.execute(sa.text("UPDATE notifications_sent SET sent_at = '2026-12-19T06:00:00+00:00'"))
        s.commit()
        text = build_brief(s, 1, dt.date(2026, 12, 20), scores_public=public)
    assert "LUCK: last close PKR 812.50" in text
    assert "(mock feed)" in text
    assert "4.10 pct" in text and "9.90" not in text  # later release is not visible yet
    assert ("61.4" in text) is public
    assert not BANNED.search(text)


def test_email_body_has_disclaimer() -> None:
    assert body_with_disclaimer("LUCK moved").endswith(DISCLAIMER + "\n")
