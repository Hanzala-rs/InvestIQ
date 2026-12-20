"""'Ask the economy' (P4.5): every generated answer cites a retrieved excerpt."""

import datetime as dt
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.db import get_session
from app.llm import ask as ak
from app.llm.client import LLMResult
from app.main import app
from app.rag.search import Hit

HIT = Hit(
    "Monetary Policy Statement",
    "https://www.sbp.org.pk/mps",
    "sbp/mps.txt",
    dt.date(2026, 11, 3),
    "The policy rate was kept at 11 percent.",
    0.9,
)


def _setup(monkeypatch: pytest.MonkeyPatch, hits: list[Hit], outputs: list[str]) -> list[int]:
    calls: list[int] = []

    def fake(*_a: Any, **_k: Any) -> LLMResult:
        calls.append(1)
        return LLMResult(outputs[len(calls) - 1], "stub", "ask", "v1", 0, 0, 0, 0.0)

    monkeypatch.setattr(ak, "search", lambda *_a, **_k: hits)
    monkeypatch.setattr(ak, "complete", fake)
    return calls


@pytest.fixture
def client() -> Iterator[TestClient]:
    def no_db() -> Iterator[None]:
        yield None

    app.dependency_overrides[get_session] = no_db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_cited_answer(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    _setup(monkeypatch, [HIT], ["Policy rate is 11 [1]."])
    body = client.post("/api/ask", json={"question": "Policy rate?\x00", "lang": "en"}).json()
    assert body == {
        "answer": "Policy rate is 11 [1].",
        "citations": [
            {"n": 1, "title": HIT.title, "url": HIT.url, "published": "2026-11-03"},
        ],
        "used_fallback": False,
    }


def test_uncited_or_banned_output_falls_back(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = _setup(monkeypatch, [HIT], ["Policy rate is 11.", "Time to buy [1]."])
    out = ak.ask(None, "Policy rate?", "en")  # type: ignore[arg-type]
    assert len(calls) == 2
    assert out.used_fallback
    assert out.answer == "Relevant source: [1] Monetary Policy Statement."
    assert [c["n"] for c in out.citations] == [1]


def test_no_hits_no_llm_call(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = _setup(monkeypatch, [], [])
    out = ak.ask(None, "Weather?", "ur-roman")  # type: ignore[arg-type]
    assert calls == []
    assert out.answer == ak.NO_SOURCE["ur-roman"]
    assert out.citations == []
