"""Stock + macro endpoints against a migrated scratch DB (`scratch_db_url`, root conftest)."""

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
INSERT INTO instruments (ticker, name, sector_id, is_shariah) VALUES
  ('LUCK', 'Lucky Cement', 1, true), ('DGKC', 'DG Khan Cement', 1, false);
INSERT INTO prices_daily VALUES
  ('LUCK', '2026-12-02', 10, 12, 9, 11, 100), ('LUCK', '2026-12-01', 9, 10, 8, 10, 50);
INSERT INTO macro_series VALUES
  ('CPI', '2026-10-01', '2026-11-01', 5.0, 'PKR', 'SBP'),
  ('CPI', '2026-10-01', '2026-12-10', 6.0, 'PKR', 'SBP'),
  ('CPI', '2026-11-01', '2026-12-12', 7.0, 'USD', 'IMF');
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


def test_stocks(client: TestClient) -> None:
    assert [s["ticker"] for s in client.get("/api/stocks").json()] == ["DGKC", "LUCK"]
    assert [s["ticker"] for s in client.get("/api/stocks?shariah=true").json()] == ["LUCK"]
    assert client.get("/api/stocks/LUCK").json()["name"] == "Lucky Cement"
    prices = client.get("/api/stocks/LUCK/prices?start=2026-11-01&end=2026-12-31").json()
    assert [p["close"] for p in prices] == [10.0, 11.0]
    assert client.get("/api/stocks/NOPE").status_code == 404
    assert client.get("/api/stocks/LUCK/prices?start=2026-12-02&end=2026-12-01").status_code == 422
    assert client.get("/api/stocks/LUCK/prices?end=0001-01-01").json() == []  # was OverflowError


def test_macro_is_point_in_time(client: TestClient) -> None:
    pts = client.get("/api/macro/CPI?as_of=2026-12-01").json()["points"]
    assert pts == [
        {
            "period": "2026-10-01",
            "release_date": "2026-11-01",
            "value": 5.0,
            "unit": "PKR",
            "source": "SBP",
        }
    ]
    pts = client.get("/api/macro/CPI?as_of=2026-12-15").json()["points"]
    # revision applied; the earlier PKR/SBP point keeps its own metadata next to the USD/IMF one
    assert [(p["value"], p["unit"], p["source"]) for p in pts] == [
        (6.0, "PKR", "SBP"),
        (7.0, "USD", "IMF"),
    ]
    assert client.get("/api/macro/CPI?as_of=2026-10-15").status_code == 404
