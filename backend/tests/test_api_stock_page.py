"""Stock page endpoints (P3.5): stock score history and sector flows."""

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
INSERT INTO sectors (id, name, rule_group) VALUES (1, 'CEMENT', 'cement');
INSERT INTO instruments (ticker, name, sector_id, is_shariah) VALUES ('LUCK', 'Lucky', 1, true);
INSERT INTO stock_scores (date, ticker, rule_version, total, components) VALUES
  ('2026-12-01', 'LUCK', 'v1', 10, '{}'), ('2026-12-05', 'LUCK', 'v1', 20, '{}'),
  ('2026-12-09', 'LUCK', 'v1', 30, '{}'), ('2026-12-09', 'LUCK', 'v2', 99, '{}'),
  ('2026-12-20', 'LUCK', 'v1', 40, '{}');
INSERT INTO flows_daily (date, sector_id, investor_type, net_usd, net_pkr) VALUES
  ('2026-11-30', 1, 'FIPI', 1, 280), ('2026-12-01', 1, 'FIPI', 2, NULL),
  ('2026-12-10', 1, 'Banks', 3, 840), ('2026-12-10', 1, 'FIPI', 4, NULL),
  ('2026-12-11', 1, 'FIPI', 5, 1400);
"""


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(ALEMBIC_INI))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.execute(sa.text(SEED))

    def session() -> Iterator[Session]:
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = session
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_stock_scores_one_version_point_in_time(client: TestClient) -> None:
    params = {"rule_version": "v1", "as_of": "2026-12-10", "limit": 2}
    rows = client.get("/api/stocks/LUCK/scores", params=params).json()
    assert [(r["date"], r["rule_version"], r["total"]) for r in rows] == [
        ("2026-12-09", "v1", 30.0),
        ("2026-12-05", "v1", 20.0),
    ]


def test_sector_flows_window(client: TestClient) -> None:
    rows = client.get("/api/sectors/1/flows", params={"days": 10, "as_of": "2026-12-10"}).json()
    assert [(r["date"], r["investor_type"], r["net_pkr"]) for r in rows] == [
        ("2026-12-10", "Banks", 840.0),
        ("2026-12-10", "FIPI", None),
        ("2026-12-01", "FIPI", None),
    ]


def test_unknown_404(client: TestClient) -> None:
    assert client.get("/api/stocks/NOPE/scores", params={"rule_version": "v1"}).status_code == 404
    assert client.get("/api/sectors/99/flows").status_code == 404
