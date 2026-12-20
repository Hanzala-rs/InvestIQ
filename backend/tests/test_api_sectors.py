"""Sector endpoints against a fresh migrated scratch database."""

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

pytestmark = pytest.mark.db

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement'), "
                "(2, 'BANKS', 'banks');"
                "INSERT INTO sector_scores (date, sector_id, rule_version, total, components) "
                "VALUES ('2026-12-01', 1, 'v1', 40, '{}'), ('2026-12-01', 2, 'v1', 70, '{}'), "
                "('2026-12-15', 1, 'v1', 80, '{}'), ('2026-12-15', 2, 'v1', 20, '{}'), "
                "('2026-12-20', 1, 'v2', 10, '{}')"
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


def test_list_and_latest_scores(client: TestClient) -> None:
    assert [s["name"] for s in client.get("/api/sectors").json()] == ["BANKS", "CEMENT"]
    body = client.get("/api/scores/sectors", params={"date": "2026-12-10"}).json()
    assert body["date"] == "2026-12-01"  # the 12-15 run is after the cutoff
    assert [(i["name"], i["total"]) for i in body["items"]] == [("BANKS", 70.0), ("CEMENT", 40.0)]
    assert client.get("/api/scores/sectors", params={"date": "2026-11-30"}).status_code == 404


def test_history_and_404(client: TestClient) -> None:
    rows = client.get("/api/sectors/1/scores", params={"limit": 1}).json()
    assert [(r["date"], r["rule_version"]) for r in rows] == [("2026-12-20", "v2")]
    # A newer v2 row must not crowd the v1 history out of the limit.
    rows = client.get("/api/sectors/1/scores", params={"limit": 1, "rule_version": "v1"}).json()
    assert [(r["date"], r["total"]) for r in rows] == [("2026-12-15", 80.0)]
    assert client.get("/api/sectors/99/scores").status_code == 404
