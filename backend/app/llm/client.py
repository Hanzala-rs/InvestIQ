"""LLM client: one `complete()` call, provider chosen by env (ADR-013).

`LLM_PROVIDER=fake` (default) returns canned text with no network, for dev, CI and tests.
`LLM_PROVIDER=azure` calls the Azure OpenAI Chat Completions REST API with httpx.
Logs metadata only (ids, tokens, latency, cost, outcome); never prompt text, output or keys.
"""

import logging
import os
import time
from dataclasses import dataclass

import httpx

log = logging.getLogger("investiq.llm")

MAX_BACKOFF_SECONDS = 10.0


class LLMError(Exception):
    """The LLM call failed (bad config, 4xx, or retries exhausted)."""


@dataclass(frozen=True)
class LLMResult:
    text: str
    model: str
    prompt_id: str
    prompt_version: str
    input_tokens: int
    output_tokens: int
    latency_ms: int
    cost_usd: float


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip() or default


def _cost(input_tokens: int, output_tokens: int) -> float:
    per_in = float(_env("LLM_PRICE_INPUT_PER_1K", "0"))
    per_out = float(_env("LLM_PRICE_OUTPUT_PER_1K", "0"))
    return round(input_tokens / 1000 * per_in + output_tokens / 1000 * per_out, 6)


def _log(prompt_id: str, prompt_version: str, model: str, outcome: str, **extra: object) -> None:
    fields: dict[str, object] = {
        "prompt_id": prompt_id,
        "prompt_version": prompt_version,
        "model": model,
    }
    fields |= {"outcome": outcome, **extra}
    log.info("llm_call %s", " ".join(f"{k}={v}" for k, v in fields.items()), extra=fields)


def _retry_wait(attempt: int, response: httpx.Response | None) -> float:
    if response is not None:
        try:
            return min(float(response.headers["retry-after"]), MAX_BACKOFF_SECONDS)
        except (KeyError, ValueError):
            pass
    return min(0.5 * 2**attempt, MAX_BACKOFF_SECONDS)


def complete(
    messages: list[dict[str, str]],
    *,
    prompt_id: str,
    prompt_version: str,
    max_tokens: int,
    temperature: float = 0,
    transport: httpx.BaseTransport | None = None,
) -> LLMResult:
    """Run one chat completion. `transport` is for tests (httpx.MockTransport)."""
    provider = _env("LLM_PROVIDER", "fake")
    if provider == "fake":
        input_tokens = sum(len(m.get("content", "").split()) for m in messages)
        text = f"[fake:{prompt_id}@{prompt_version}]"
        result = LLMResult(text, "fake", prompt_id, prompt_version, input_tokens, 3, 0, 0.0)
        _log(prompt_id, prompt_version, "fake", "ok", input_tokens=input_tokens, output_tokens=3)
        return result
    if provider != "azure":
        raise LLMError(f"unknown LLM_PROVIDER {provider!r} (use 'azure' or 'fake')")

    endpoint = _env("AZURE_OPENAI_ENDPOINT").rstrip("/")
    key = _env("AZURE_OPENAI_API_KEY")
    deployment = _env("AZURE_OPENAI_DEPLOYMENT")
    if not (endpoint and key and deployment):
        raise LLMError("Azure OpenAI is not configured (endpoint, key, deployment)")
    api_version = _env("AZURE_OPENAI_API_VERSION", "2024-10-21")
    url = f"{endpoint}/openai/deployments/{deployment}/chat/completions"
    body = {"messages": messages, "max_tokens": max_tokens, "temperature": temperature}
    retries = int(_env("LLM_MAX_RETRIES", "2"))
    timeout = float(_env("LLM_TIMEOUT_SECONDS", "20"))

    start = time.monotonic()
    with httpx.Client(timeout=timeout, transport=transport) as http:
        for attempt in range(retries + 1):
            response: httpx.Response | None = None
            try:
                response = http.post(
                    url, params={"api-version": api_version}, headers={"api-key": key}, json=body
                )
            except httpx.TimeoutException:
                reason = "timeout"
            except httpx.TransportError:
                reason = "network"
            else:
                if response.status_code == 429 or response.status_code >= 500:
                    reason = f"http_{response.status_code}"
                elif response.is_error:
                    _log(prompt_id, prompt_version, deployment, f"http_{response.status_code}")
                    raise LLMError(f"Azure OpenAI rejected the request: {response.status_code}")
                else:
                    data = response.json()
                    usage = data.get("usage", {})
                    in_tok = int(usage.get("prompt_tokens", 0))
                    out_tok = int(usage.get("completion_tokens", 0))
                    latency_ms = int((time.monotonic() - start) * 1000)
                    result = LLMResult(
                        text=data["choices"][0]["message"]["content"] or "",
                        model=str(data.get("model", deployment)),
                        prompt_id=prompt_id,
                        prompt_version=prompt_version,
                        input_tokens=in_tok,
                        output_tokens=out_tok,
                        latency_ms=latency_ms,
                        cost_usd=_cost(in_tok, out_tok),
                    )
                    _log(
                        prompt_id,
                        prompt_version,
                        result.model,
                        "ok",
                        input_tokens=in_tok,
                        output_tokens=out_tok,
                        latency_ms=latency_ms,
                        cost_usd=result.cost_usd,
                        attempts=attempt + 1,
                    )
                    return result
            _log(prompt_id, prompt_version, deployment, reason, attempt=attempt + 1)
            if attempt < retries:
                time.sleep(_retry_wait(attempt, response))
    raise LLMError(f"Azure OpenAI failed after {retries + 1} attempts ({reason})")
