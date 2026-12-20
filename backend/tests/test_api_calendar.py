"""Event calendar: YAML events in range, rule-derived affected groups, watchlist exposure."""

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

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
RANGE = {"from": "2027-01-01", "to": "2027-02-28"}


def test_events_in_range_sorted() -> None:
    body = TestClient(app).get("/api/calendar", params=RANGE).json()
    dates = [e["date"] for e in body]
    assert dates == sorted(dates) and dates  # the two placeholder events in Jan/Feb
    assert all("2027-01-01" <= d <= "2027-02-28" for d in dates)
    assert "2027-03-16" not in dates and not body[0]["confirmed"]


def test_affected_groups_follow_rules() -> None:
    body = TestClient(app).get("/api/calendar", params=RANGE).json()
    rate = next(e for e in body if e["indicator"] == "policy_rate")
    groups = {a["group"]: a["direction"] for a in rate["affected_groups"]}
    assert groups["banks"] == "tailwind"
    assert groups["cement"] == groups["autos"] == "headwind"
    assert "technology" not in groups  # no policy_rate rule for technology in v1


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO users (id, name, email) VALUES (1, 'A', 'a@example.com');"
                'INSERT INTO sessions ("userId", expires, "sessionToken") VALUES '
                "(1, now() + interval '1 day', 'good');"
                "INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement'), "
                "(2, 'TECHNOLOGY & COMMUNICATION', 'technology');"
                "INSERT INTO instruments (ticker, name, sector_id) VALUES "
                "('LUCK', 'Lucky Cement', 1), ('SYS', 'Systems', 2);"
                "INSERT INTO watchlist (user_id, ticker) VALUES (1, 'LUCK'), (1, 'SYS')"
            )
        )

    def session() -> Iterator[Session]:
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = session
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


@pytest.mark.db
def test_my_calendar_exposure(client: TestClient) -> None:
    assert client.get("/api/me/calendar").status_code == 401
    client.cookies.set("authjs.session-token", "good")
    body = client.get("/api/me/calendar", params=RANGE).json()
    rate = next(e for e in body if e["indicator"] == "policy_rate")
    assert rate["exposure"] == [
        {"ticker": "LUCK", "sector": "CEMENT", "group": "cement", "direction": "headwind"}
    ]
