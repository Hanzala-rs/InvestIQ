"""Assistant chat (P6): grounded in our data, cited, guarded, with a deterministic fallback."""

from pathlib import Path
from typing import Any

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db import get_session
from app.llm import chat as ch
from app.llm.client import LLMResult
from app.llm.guardrails import check
from app.main import app

SOURCES = [
    ch.Source(
        "InvestIQ sector scores, 20 Dec 2026 (rule v1)",
        "/sectors",
        [
            {"sector": "CEMENT", "score": 71.2, "band": "tailwind", "drivers": ["policy_rate"]},
            {"sector": "COMMERCIAL BANKS", "score": 31.5, "band": "headwind", "drivers": []},
        ],
    ),
    ch.Source("Upcoming macro events (InvestIQ calendar)", "/calendar", []),
]


def _stub(monkeypatch: pytest.MonkeyPatch, outputs: list[str]) -> list[int]:
    calls: list[int] = []

    def fake(*_a: Any, **_k: Any) -> LLMResult:
        calls.append(1)
        return LLMResult(outputs[len(calls) - 1], "stub", "chat", "v1", 0, 0, 0, 0.0)

    monkeypatch.setattr(ch, "build_sources", lambda *_a: SOURCES)
    monkeypatch.setattr(ch, "complete", fake)
    return calls


def test_grounded_answer_with_citation(monkeypatch: pytest.MonkeyPatch) -> None:
    assert not check(ch.SYSTEM_PROMPT, {"n": [0, 2, 5, 40, 60, 100, 1]})  # prompt is clean too
    _stub(monkeypatch, ["Cement has the strongest outlook at 71.2, a tailwind [1]."])
    app.dependency_overrides[get_session] = lambda: None
    try:
        msgs = [{"role": "user", "content": "Which sectors look strong?"}]
        body = TestClient(app).post("/api/chat", json={"messages": msgs}).json()
    finally:
        app.dependency_overrides.clear()
    assert body["used_fallback"] is False
    assert body["citations"] == [{"n": 1, "title": SOURCES[0].title, "url": "/sectors"}]


def test_banned_or_uncited_twice_falls_back(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = _stub(monkeypatch, ["Time to buy cement [1].", "Cement is 71.2."])
    out = ch.chat(None, [{"role": "user", "content": "should I buy?"}], "en")  # type: ignore[arg-type]
    assert len(calls) == 2 and out.used_fallback
    assert out.answer.startswith("Strongest outlook: CEMENT 71.2 (tailwind). Weakest:")
    assert [c["n"] for c in out.citations] == [1, 2]


@pytest.mark.db
def test_sources_start_with_latest_sector_scores(scratch_db_url: str) -> None:
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.attributes["url"] = scratch_db_url
    command.upgrade(cfg, "head")
    engine = sa.create_engine(scratch_db_url)
    with engine.begin() as conn:
        conn.execute(sa.text("INSERT INTO sectors VALUES (1, 'CEMENT', 'cement')"))
        conn.execute(
            sa.text(
                "INSERT INTO sector_scores (date, sector_id, rule_version, total, components) "
                "VALUES ('2026-01-01', 1, 'v1', 40, '{}'), ('2026-02-01', 1, 'v1', 66.66, '{}')"
            )
        )
    try:
        with Session(engine) as s:
            first = ch.build_sources(s, "strong sectors?")[0]
    finally:
        engine.dispose()
    assert first.title == "InvestIQ sector scores, 1 Feb 2026 (rule v1)"
    assert first.data == [{"sector": "CEMENT", "score": 66.7, "band": "tailwind", "drivers": []}]
