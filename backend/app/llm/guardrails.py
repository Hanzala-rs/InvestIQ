"""Output guardrails for LLM explanations (P4.3).

The LLM only explains existing scores, so every output is checked before use:

- ``banned_word``: whole-word, case-insensitive match of the handoff §1 list (buy, sell,
  hold, target price, guaranteed, advice, advisor) plus their common inflections and the
  Roman Urdu equivalents khareed / farokht / bech.
- ``price_prediction``: forecast phrasing (see ``_PREDICTION``): "will rise/fall/reach/hit",
  "could/may/expected to reach ... <number>", any "target", "upside/downside of <n>",
  "PKR/Rs <n> by", and "price ... by <month|year|next period>".
- ``unknown_number``: every number in the text (signed, commas, decimals, %) must match a
  number found anywhere in the source JSON (nested dicts/lists, numbers inside strings).
  Sign is ignored ("fell 3.2%" may describe -3.2). A text number with d decimals matches a
  source value that rounds to it at d decimals (61.37 matches "61.4" and "61"). Years and
  counts ("3 months", "2024") get no exemption: they must be in the source too.
"""

import math
import re
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass
from typing import Any

_BANNED = re.compile(
    r"\b(?:buy|buys|buying|sell|sells|selling|hold|holds|holding|holdings"
    r"|target\s+prices?|price\s+targets?|guarantee|guarantees|guaranteed"
    r"|advice|advise|advised|advises|advising|advisor|advisors|adviser|advisers|advisory"
    r"|khareed\w*|kharid\w*|farokht|bech|becho|bechna|bechen|bechein)\b",
    re.IGNORECASE,
)

_MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
_PREDICTION = re.compile(
    "|".join(
        [
            r"\bwill\s+(?:rise|fall|climb|drop|jump|reach|hit|touch)\b",
            r"\b(?:could|may|might|should|expected\s+to|likely\s+to|set\s+to|poised\s+to)\s+"
            r"(?:rise|fall|climb|drop|jump|reach|hit|touch)\s+(?:to\s+)?(?:PKR|Rs\.?)?\s*\d",
            r"\btargets?\b",
            r"\b(?:upside|downside)\s+(?:of\s+)?\d",
            r"\b(?:PKR|Rs\.?)\s*\d[\d,.]*\s+by\b",
            rf"\bprice\b[^.]*\bby\s+(?:end\s+of\s+)?(?:{_MONTH}|(?:19|20)\d\d|next\s+\w+)\b",
        ]
    ),
    re.IGNORECASE,
)

# Not preceded by a letter/digit/dot, so "KSE100" or "v1.2.3" fragments are skipped.
_NUMBER = re.compile(r"(?<![A-Za-z\d.])[-+]?\d[\d,]*(?:\.\d+)?")


# Models emit typographic Unicode (narrow nbsp, non-breaking hyphens, fullwidth brackets) that
# would hide numbers and [n] markers from the checks; map it to ASCII before checking/storing.
_TYPO = str.maketrans(
    {
        "\u00a0": " ",
        "\u2009": " ",
        "\u202f": " ",
        "\u2010": "-",
        "\u2011": "-",
        "\u2012": "-",
        "\u2013": "-",
        "\u2212": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
    }
)
_ODD_CITE = re.compile(r"[\u3010\uff3b\u3016\u3014]\s*(\d+)\s*[\u3011\uff3d\u3017\u3015]")


def normalize(text: str) -> str:
    """ASCII-fy typographic spaces, dashes and quotes; turn 【1】/［1］ into [1]."""
    return _ODD_CITE.sub(r"[\1]", text.translate(_TYPO))


def _numbers_in(text: str) -> Iterator[str]:
    for m in _NUMBER.finditer(text):
        yield m.group().lstrip("+-").replace(",", "")


def _source_numbers(value: Any) -> Iterator[float]:
    if isinstance(value, bool) or value is None:
        return
    if isinstance(value, int | float):
        yield abs(float(value))
    elif isinstance(value, str):
        yield from (float(n) for n in _numbers_in(value))
    elif isinstance(value, Mapping):
        for v in value.values():
            yield from _source_numbers(v)
    elif isinstance(value, list | tuple):
        for v in value:
            yield from _source_numbers(v)


def _matches(token: str, source: list[float]) -> bool:
    decimals = len(token.split(".")[1]) if "." in token else 0
    n = float(token)
    return any(math.isclose(round(s, decimals), n, abs_tol=1e-9) for s in source)


def check(text: str, source: Mapping[str, Any]) -> list[str]:
    """Return violation codes for ``text`` (empty list means clean)."""
    violations = []
    if _BANNED.search(text):
        violations.append("banned_word")
    if _PREDICTION.search(text):
        violations.append("price_prediction")
    known = list(_source_numbers(source))
    if any(not _matches(tok, known) for tok in _numbers_in(text)):
        violations.append("unknown_number")
    return violations


@dataclass(frozen=True)
class GuardedText:
    text: str
    used_fallback: bool
    violations: list[str]


def guarded(
    generate: Callable[[], str],
    source: Mapping[str, Any],
    *,
    fallback: str,
    attempts: int = 2,
) -> GuardedText:
    """Call ``generate`` up to ``attempts`` times; return the first clean output or the fallback.

    ``violations`` lists what the last rejected output broke (empty if the first try passed).
    """
    assert not check(fallback, source), "fallback text must pass the guardrails"
    violations: list[str] = []
    for _ in range(attempts):
        text = generate()
        found = check(text, source)
        if not found:
            return GuardedText(text, False, violations)
        violations = found
    return GuardedText(fallback, True, violations)
