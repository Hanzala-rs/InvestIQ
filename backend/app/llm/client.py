"""LLM client: one `complete()` call, provider chosen by env (ADR-013).

`LLM_PROVIDER=fake` (default) returns canned text with no network, for dev, CI and tests.
`LLM_PROVIDER=azure` calls the Azure OpenAI Chat Completions REST API with httpx.
`LLM_PROVIDER=groq` calls Groq's OpenAI-compatible Chat Completions API (chat only).
`EMBED_PROVIDER` (fake|azure) picks embeddings separately, since Groq has no embeddings API.
Logs metadata only (ids, tokens, latency, cost, outcome); never prompt text, output or keys.
"""

import hashlib
import logging
import math
import os
import time
from dataclasses import dataclass
from typing import Any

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
    body: dict[str, Any] = {
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
    }
    start = time.monotonic()
    if provider == "azure":
        deployment = _env("AZURE_OPENAI_DEPLOYMENT")
        data, attempts = _azure_post(
            deployment, "chat/completions", body, prompt_id, prompt_version, transport
        )
    elif provider == "groq":
        deployment = _env("GROQ_MODEL", "openai/gpt-oss-120b")
        key = _env("GROQ_API_KEY")
        if not key:
            raise LLMError("Groq is not configured (GROQ_API_KEY)")
        base = _env("GROQ_BASE_URL", "https://api.groq.com/openai/v1").rstrip("/")
        data, attempts = _post(
            f"{base}/chat/completions",
            {"Authorization": f"Bearer {key}"},
            # gpt-oss reasoning tokens count against max_tokens; keep effort low and out of content.
            body
            | {
                "model": deployment,
                "reasoning_effort": _env("GROQ_REASONING_EFFORT", "low"),
                "include_reasoning": False,
            },
            {},
            "Groq",
            deployment,
            prompt_id,
            prompt_version,
            transport,
        )
    else:
        raise LLMError(f"unknown LLM_PROVIDER {provider!r} (use 'azure', 'groq' or 'fake')")
    text = data["choices"][0]["message"].get("content") or ""
    if not text.strip():
        _log(prompt_id, prompt_version, deployment, "empty", attempts=attempts)
        raise LLMError(f"{provider} returned an empty response")
    usage = data.get("usage", {})
    in_tok = int(usage.get("prompt_tokens", 0))
    out_tok = int(usage.get("completion_tokens", 0))
    latency_ms = int((time.monotonic() - start) * 1000)
    result = LLMResult(
        text=text,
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
        attempts=attempts,
    )
    return result


def _azure_post(
    deployment: str,
    op: str,
    body: dict[str, Any],
    log_id: str,
    log_version: str,
    transport: httpx.BaseTransport | None,
) -> tuple[dict[str, Any], int]:
    """POST to an Azure OpenAI deployment with retries on 429/5xx/timeouts (ADR-013)."""
    endpoint = _env("AZURE_OPENAI_ENDPOINT").rstrip("/")
    key = _env("AZURE_OPENAI_API_KEY")
    if not (endpoint and key and deployment):
        raise LLMError("Azure OpenAI is not configured (endpoint, key, deployment)")
    api_version = _env("AZURE_OPENAI_API_VERSION", "2024-10-21")
    url = f"{endpoint}/openai/deployments/{deployment}/{op}"
    return _post(
        url,
        {"api-key": key},
        body,
        {"api-version": api_version},
        "Azure OpenAI",
        deployment,
        log_id,
        log_version,
        transport,
    )


def _post(
    url: str,
    headers: dict[str, str],
    body: dict[str, Any],
    params: dict[str, str],
    label: str,
    log_model: str,
    log_id: str,
    log_version: str,
    transport: httpx.BaseTransport | None,
) -> tuple[dict[str, Any], int]:
    """POST JSON with retries on 429/5xx/timeouts (ADR-013). Never logs headers or body."""
    retries = int(_env("LLM_MAX_RETRIES", "2"))
    timeout = float(_env("LLM_TIMEOUT_SECONDS", "20"))

    with httpx.Client(timeout=timeout, transport=transport) as http:
        for attempt in range(retries + 1):
            response: httpx.Response | None = None
            try:
                response = http.post(url, params=params, headers=headers, json=body)
            except httpx.TimeoutException:
                reason = "timeout"
            except httpx.TransportError:
                reason = "network"
            else:
                if response.status_code == 429 or response.status_code >= 500:
                    reason = f"http_{response.status_code}"
                elif response.is_error:
                    _log(log_id, log_version, log_model, f"http_{response.status_code}")
                    raise LLMError(f"{label} rejected the request: {response.status_code}")
                else:
                    data: dict[str, Any] = response.json()
                    return data, attempt + 1
            _log(log_id, log_version, log_model, reason, attempt=attempt + 1)
            if attempt < retries:
                time.sleep(_retry_wait(attempt, response))
    raise LLMError(f"{label} failed after {retries + 1} attempts ({reason})")


def embed_dim() -> int:
    return int(_env("EMBED_DIM", "1536"))


def embed(
    texts: list[str],
    *,
    model_id: str | None = None,
    transport: httpx.BaseTransport | None = None,
) -> list[list[float]]:
    """Embed texts. fake = deterministic unit vectors from a hash (no network);
    azure = Embeddings REST on `model_id` or AZURE_OPENAI_EMBED_DEPLOYMENT.
    Chosen by EMBED_PROVIDER, not LLM_PROVIDER (Groq has no embeddings)."""
    provider = _env("EMBED_PROVIDER", "fake")
    if provider == "fake":
        return [_fake_vector(t, embed_dim()) for t in texts]
    if provider != "azure":
        raise LLMError(f"unknown EMBED_PROVIDER {provider!r} (use 'azure' or 'fake')")
    deployment = model_id or _env("AZURE_OPENAI_EMBED_DEPLOYMENT")
    data, attempts = _azure_post(
        deployment, "embeddings", {"input": texts}, "embed", "-", transport
    )
    rows = sorted(data["data"], key=lambda r: int(r["index"]))
    tokens = int(data.get("usage", {}).get("prompt_tokens", 0))
    _log("embed", "-", deployment, "ok", input_tokens=tokens, items=len(texts), attempts=attempts)
    return [[float(x) for x in r["embedding"]] for r in rows]


def _fake_vector(text: str, dim: int) -> list[float]:
    raw = hashlib.shake_256(text.encode()).digest(dim * 2)
    vec = [int.from_bytes(raw[i : i + 2], "big") / 32767.5 - 1 for i in range(0, dim * 2, 2)]
    norm = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / norm for x in vec]
