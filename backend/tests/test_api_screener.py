"""Screener endpoint against a migrated scratch DB (`scratch_db_url`, root conftest)."""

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
INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement'), (2, 'BANKS', 'banks');
INSERT INTO instruments (ticker, name, sector_id, is_shariah, listed) VALUES
  ('LUCK', 'Lucky Cement', 1, true, true), ('DGKC', 'DG Khan Cement', 1, false, true),
  ('MLCF', 'Maple Leaf', 1, true, true), ('MEBL', 'Meezan Bank', 2, true, true),
  ('OLD', 'Delisted Co', 1, true, false);
INSERT INTO stock_scores (date, ticker, rule_version, total, components) VALUES
  ('2026-12-05', 'LUCK', 'v1', 60, '{}'), ('2026-12-20', 'LUCK', 'v1', 10, '{}'),
  ('2026-12-06', 'DGKC', 'v2', 99, '{}'), ('2026-12-03', 'DGKC', 'v1', 40, '{}'),
  ('2026-12-04', 'MEBL', 'v1', 80, '{}');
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


def test_filters_without_rule_version_have_no_scores(client: TestClient) -> None:
    body = client.get("/api/screener?sector_id=1&shariah=true&as_of=2026-12-10").json()
    assert body["rule_version"] is None
    assert [(i["ticker"], i["sector_name"], i["score"]) for i in body["items"]] == [
        ("LUCK", "CEMENT", None),
        ("MLCF", "CEMENT", None),
    ]  # OLD is delisted


def test_v1_point_in_time_min_score_and_order(client: TestClient) -> None:
    url = "/api/screener?rule_version=v1&as_of=2026-12-10"
    items = client.get(url).json()["items"]
    # v2 (99) and post-as_of (10) rows ignored; unscored last.
    assert [(i["ticker"], i["score"]) for i in items] == [
        ("MEBL", 80.0),
        ("LUCK", 60.0),
        ("DGKC", 40.0),
        ("MLCF", None),
    ]
    assert items[1]["score_date"] == "2026-12-05"
    hi = client.get(url + "&min_score=50").json()["items"]
    assert [i["ticker"] for i in hi] == ["MEBL", "LUCK"]


def test_score_bound_needs_rule_version(client: TestClient) -> None:
    resp = client.get("/api/screener?min_score=50")
    assert resp.status_code == 422 and "rule_version" in resp.json()["detail"]
