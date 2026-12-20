"""Explanation cards (P4.2): one score row -> short EN or Roman Urdu text, cached (ADR-014).

The LLM only explains numbers already in the score row; it never creates or changes a signal.
Every output goes through the guardrails; a deterministic template built from the same numbers
is the fallback.
"""

import datetime as dt
import json
from typing import Any

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.llm.client import LLMError, complete
from app.llm.guardrails import GuardedText, guarded, normalize
from app.models.scores import ScoreExplanation, SectorScore, StockScore

PROMPT_VERSION = "v2"  # v2: no weights/percentages (live Groq run turned 0.6 into "60 %")
# Bands mirror pipeline/rules v1 (headwind < 40, tailwind >= 60).
HEADWIND_BELOW, TAILWIND_FROM = 40.0, 60.0

SYSTEM_PROMPT = (
    "You explain an existing InvestIQ score to a retail reader in Pakistan. "
    "Use only the numbers and facts in the JSON you are given; never add, round differently "
    "or invent numbers. Write 2-3 short sentences. Use the words score, outlook, tailwind and "
    "headwind. Do not recommend any trade or action, do not forecast prices or price levels, "
    "and do not promise outcomes. Say which drivers push the score up (tailwind) or down "
    "(headwind). Do not mention factor weights and never turn a number into a percentage."
)
LANG_INSTRUCTION = {
    "en": "Write in plain English.",
    "ur-roman": "Write in natural, simple Roman Urdu (Urdu in Latin letters).",
}


class ScoreNotFound(LookupError):
    """No score row for this kind/subject/date/rule_version."""


def band(total: float) -> str:
    if total < HEADWIND_BELOW:
        return "headwind"
    return "tailwind" if total >= TAILWIND_FROM else "neutral"


def build_source(total: float, components: dict[str, Any]) -> dict[str, Any]:
    """The only facts the LLM sees: total, band, factor scores/weights and macro drivers."""
    factors: dict[str, Any] = {}
    drivers: list[dict[str, Any]] = []
    for name, f in components.items():
        factors[name] = {k: f[k] for k in ("score", "weight") if k in f}
        for d in (f.get("components") or {}).values():
            if isinstance(d, dict) and "contribution" in d:
                keys = ("signal", "direction", "contribution", "as_of_month")
                drivers.append({k: d.get(k) for k in keys})
    drivers.sort(key=lambda d: -abs(float(d["contribution"])))
    return {"total": total, "band": band(total), "factors": factors, "drivers": drivers}


def fallback_text(source: dict[str, Any], lang: str) -> str:
    """Deterministic template from source numbers only; must pass the guardrails itself."""
    head = f"Score {source['total']:.1f} ({source['band']})."
    top = source["drivers"][0] if source["drivers"] else None
    if lang == "ur-roman":
        driver = f" Sab se bara driver: {top['signal']} ({top['direction']})." if top else ""
        return head + driver
    return head + (f" Main driver: {top['signal']} ({top['direction']})." if top else "")


def generate(source: dict[str, Any], lang: str) -> GuardedText:
    messages = [
        {"role": "system", "content": f"{SYSTEM_PROMPT} {LANG_INSTRUCTION[lang]}"},
        {"role": "user", "content": json.dumps(source, sort_keys=True)},
    ]

    def call() -> str:
        return normalize(
            complete(
                messages, prompt_id="explain", prompt_version=PROMPT_VERSION, max_tokens=200
            ).text.strip()
        )

    fallback = fallback_text(source, lang)
    try:
        return guarded(call, source, fallback=fallback)
    except (
        LLMError
    ):  # provider down, out of retries or empty reply: show the template, not an error
        return GuardedText(text=fallback, used_fallback=True, violations=["llm_error"])


def explain(
    session: Session, kind: str, subject: str, date: dt.date, rule_version: str, lang: str
) -> ScoreExplanation:
    """Return the cached explanation for a score row, generating and storing it on first use."""
    row: SectorScore | StockScore | None
    if kind == "sector":
        row = (
            session.get(SectorScore, (date, int(subject), rule_version))
            if subject.isdigit()
            else None
        )
    else:
        row = session.get(StockScore, (date, subject, rule_version))
    if row is None:
        raise ScoreNotFound(f"no {kind} score for {subject} on {date} ({rule_version})")
    key = {
        "kind": kind,
        "subject": subject,
        "date": date,
        "rule_version": rule_version,
        "lang": lang,
        "prompt_version": PROMPT_VERSION,
    }
    cached = session.get(ScoreExplanation, tuple(key.values()))
    if cached is not None:
        return cached
    out = generate(build_source(float(row.total), row.components), lang)
    # A concurrent request may have stored it first; keep that one.
    session.execute(
        insert(ScoreExplanation)
        .values(**key, text=out.text, used_fallback=out.used_fallback)
        .on_conflict_do_nothing()
    )
    session.commit()
    stored = session.get(ScoreExplanation, tuple(key.values()))
    assert stored is not None
    return stored
