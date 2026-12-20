"""Track record endpoint against a migrated scratch DB (`scratch_db_url`, root conftest)."""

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
SEED = """
INSERT INTO signals_log (id, created_at, entity, signal, score, rule_version)
OVERRIDING SYSTEM VALUE VALUES
  (1, '2026-01-01', 'banks', 'tailwind', 70, 'v1'),
  (2, '2026-01-02', 'cement', 'tailwind', 65, 'v1'),
  (3, '2026-01-03', 'autos', 'headwind', 30, 'v1'),
  (4, '2026-01-04', 'power', 'neutral', 50, 'v1'),
  (5, '2026-01-05', 'tech', 'tailwind', 80, 'v1'),
  (6, '2026-01-06', 'banks', 'headwind', 20, 'v0');
INSERT INTO signal_outcomes (signal_id, horizon, value) VALUES
  (1, '3m', 4.5), (2, '3m', -2), (3, '3m', -1), (4, '3m', 3), (6, '3m', 9), (1, '1m', -1);
"""


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.exec_driver_sql(SEED)

    def session() -> Iterator[Session]:
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = session
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_hits_and_misses_counted_pending_excluded(client: TestClient) -> None:
    body = client.get("/api/track-record?rule_version=v1&horizon=3m").json()
    assert [(i["entity"], i["result"]) for i in body["items"]] == [
        ("tech", "pending"),
        ("power", "neutral"),
        ("autos", "hit"),
        ("cement", "miss"),
        ("banks", "hit"),
    ]
    s = body["summary"]
    assert (s["count"], s["with_outcome"], s["hits"], s["misses"]) == (5, 4, 2, 1)
    assert s["hit_rate"] == pytest.approx(2 / 3)
    assert s["avg_return"] == pytest.approx((4.5 - 2 - 1 + 3) / 4)


def test_rule_version_and_horizon_filter(client: TestClient) -> None:
    v0 = client.get("/api/track-record?rule_version=v0&horizon=3m").json()
    assert [(i["entity"], i["result"]) for i in v0["items"]] == [("banks", "miss")]
    m1 = client.get("/api/track-record?rule_version=v1&horizon=1m").json()["summary"]
    assert (m1["hits"], m1["misses"], m1["with_outcome"]) == (0, 1, 1)


def test_rule_version_required(client: TestClient) -> None:
    assert client.get("/api/track-record").status_code == 422
