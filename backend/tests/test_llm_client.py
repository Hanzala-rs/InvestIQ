import logging

import httpx
import pytest

from app.llm import LLMError, complete

MSGS = [{"role": "user", "content": "secret prompt text"}]
OK_BODY = {
    "model": "gpt-4o-mini",
    "choices": [{"message": {"content": "explained"}}],
    "usage": {"prompt_tokens": 1000, "completion_tokens": 500},
}


@pytest.fixture
def azure(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "azure")
    monkeypatch.setenv("AZURE_OPENAI_ENDPOINT", "https://example.invalid")
    monkeypatch.setenv("AZURE_OPENAI_API_KEY", "test-key-123")
    monkeypatch.setenv("AZURE_OPENAI_DEPLOYMENT", "dep")
    monkeypatch.setenv("LLM_PRICE_INPUT_PER_1K", "0.002")
    monkeypatch.setenv("LLM_PRICE_OUTPUT_PER_1K", "0.004")
    monkeypatch.setattr("app.llm.client.time.sleep", lambda s: None)


def _transport(*responses: httpx.Response) -> tuple[httpx.MockTransport, list[httpx.Request]]:
    seen: list[httpx.Request] = []
    queue = list(responses)

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return queue.pop(0)

    return httpx.MockTransport(handler), seen


def test_fake_provider_needs_no_http(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "fake")
    transport, seen = _transport()
    r = complete(MSGS, prompt_id="p", prompt_version="1", max_tokens=50, transport=transport)
    assert r.model == "fake" and r.text == "[fake:p@1]" and seen == []


@pytest.mark.usefixtures("azure")
def test_azure_retries_429_then_succeeds() -> None:
    transport, seen = _transport(
        httpx.Response(429, headers={"retry-after": "1"}), httpx.Response(200, json=OK_BODY)
    )
    r = complete(MSGS, prompt_id="p", prompt_version="1", max_tokens=50, transport=transport)
    assert len(seen) == 2 and seen[0].headers["api-key"] == "test-key-123"
    assert (r.text, r.input_tokens, r.output_tokens) == ("explained", 1000, 500)
    assert r.cost_usd == pytest.approx(0.004)


@pytest.mark.usefixtures("azure")
def test_azure_4xx_is_not_retried() -> None:
    transport, seen = _transport(httpx.Response(400), httpx.Response(200, json=OK_BODY))
    with pytest.raises(LLMError):
        complete(MSGS, prompt_id="p", prompt_version="1", max_tokens=50, transport=transport)
    assert len(seen) == 1


@pytest.mark.usefixtures("azure")
def test_log_has_no_prompt_text_or_key(caplog: pytest.LogCaptureFixture) -> None:
    transport, _ = _transport(httpx.Response(200, json=OK_BODY))
    with caplog.at_level(logging.INFO, logger="investiq.llm"):
        complete(MSGS, prompt_id="p", prompt_version="1", max_tokens=50, transport=transport)
    assert "prompt_id=p" in caplog.text
    assert "secret prompt" not in caplog.text and "test-key-123" not in caplog.text
    assert "explained" not in caplog.text


def test_groq_sends_bearer_and_model(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "gk-1")
    transport, seen = _transport(httpx.Response(200, json=OK_BODY))
    r = complete(MSGS, prompt_id="p", prompt_version="1", max_tokens=50, transport=transport)
    assert seen[0].headers["authorization"] == "Bearer gk-1"
    sent = seen[0].content.replace(b" ", b"")
    assert b'"model":"openai/gpt-oss-120b"' in sent and b'"reasoning_effort":"low"' in sent
    assert (r.text, r.input_tokens, r.output_tokens) == ("explained", 1000, 500)


def test_groq_without_key_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    with pytest.raises(LLMError):
        complete(MSGS, prompt_id="p", prompt_version="1", max_tokens=50)
