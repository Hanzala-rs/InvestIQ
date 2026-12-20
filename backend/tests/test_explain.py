"""Explanation cards (P4.2): guardrailed LLM text, fallback, per-row cache."""

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db import get_session
from app.llm import explain as ex
from app.llm.client import LLMError, LLMResult
from app.llm.guardrails import check
from app.main import app

COMPONENTS = {
    "macro": {
        "score": 61.37,
        "weight": 1.0,
        "components": {
            "r1": {"signal": "policy_rate", "direction": "tailwind", "contribution": 0.4},
            "r2": {"signal": "cpi_yoy", "direction": "headwind", "contribution": -0.1},
        },
    }
}
SOURCE = ex.build_source(61.37, COMPONENTS)


def _stub(text: str, calls: list[int]) -> Any:
    def fake(*_a: Any, **_k: Any) -> LLMResult:
        calls.append(1)
        return LLMResult(text, "stub", "explain", "v1", 0, 0, 0, 0.0)

    return fake


def test_fake_provider_text_passes(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "fake")
    out = ex.generate(SOURCE, "en")
    assert (out.text, out.used_fallback) == ("[fake:explain@v2]", False)


def test_banned_output_falls_back_to_source_numbers(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[int] = []
    monkeypatch.setattr(ex, "complete", _stub("Banks are a buy", calls))
    out = ex.generate(SOURCE, "ur-roman")
    assert out.used_fallback and len(calls) == 2
    assert out.text == "Score 61.4 (tailwind). Sab se bara driver: policy_rate (tailwind)."
    assert check(out.text, SOURCE) == []


def test_provider_error_falls_back(monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(*_a: Any, **_k: Any) -> LLMResult:
        raise LLMError("Groq returned an empty response")

    monkeypatch.setattr(ex, "complete", boom)
    out = ex.generate(SOURCE, "en")
    assert out.used_fallback and out.text.startswith("Score 61.4")


@pytest.fixture
def client(scratch_db_url: str) -> Iterator[TestClient]:
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.execute(sa.text("INSERT INTO sectors (id, name, rule_group) VALUES (1, 'B', 'banks')"))
        conn.execute(
            sa.text(
                "INSERT INTO sector_scores (date, sector_id, rule_version, total, components) "
                "VALUES ('2026-12-01', 1, 'v1', 61.37, CAST(:c AS jsonb))"
            ),
            {"c": json.dumps(COMPONENTS)},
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
def test_second_call_hits_cache(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[int] = []
    monkeypatch.setattr(ex, "complete", _stub("Score 61.4: a tailwind outlook.", calls))
    for _ in range(2):
        body = client.get("/api/explanations/sector/1").json()
        assert (body["date"], body["text"], body["used_fallback"]) == (
            "2026-12-01",
            "Score 61.4: a tailwind outlook.",
            False,
        )
    assert len(calls) == 1


@pytest.mark.db
def test_missing_score_and_bad_lang(client: TestClient) -> None:
    assert client.get("/api/explanations/sector/9").status_code == 404
    assert client.get("/api/explanations/stock/X", params={"date": "2026-12-01"}).status_code == 404
    assert client.get("/api/explanations/sector/1", params={"lang": "fr"}).status_code == 422
