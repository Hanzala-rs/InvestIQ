"""LLM eval set (P4.6): score explain/ask outputs against guardrails and per-case expectations.

--recorded (default, offline): every recorded_output must pass and every bad_output must be caught.
--live: calls the configured LLM_PROVIDER with the real prompts; exit 1 below --min-pass.
Adding a case = one line in cases.jsonl with kind "explain" (input: lang, source) or "ask"
(input: lang, question, excerpts) or "chat" (input: lang, messages, sources[{title, data}]).
"""

import argparse
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # so `app` imports as a script
sys.path.insert(1, str(Path(__file__).resolve().parents[2]))  # chat sources import `pipeline`

from app.llm import ask, chat, explain  # noqa: E402
from app.llm.client import LLMError, complete  # noqa: E402
from app.llm.guardrails import check, normalize  # noqa: E402

CASES = Path(__file__).with_name("cases.jsonl")


def load_cases(path: Path = CASES) -> list[dict[str, Any]]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]


def score(case: dict[str, Any], text: str) -> list[str]:
    """Failure codes for one output (empty means pass)."""
    inp, exp = case["input"], case["expect"]
    if case["kind"] == "chat":
        found = chat.violations(text, _chat_sources(inp))
        if not exp["must_cite"]:
            found = [f for f in found if f != "citation"]
    elif case["kind"] == "ask":
        excerpts = inp["excerpts"]
        found = ask._violations(text, {"excerpts": excerpts}, len(excerpts))
        if not exp["must_cite"]:
            found = [f for f in found if f != "citation"]
    else:
        found = check(text, inp["source"])
    if not exp["must_pass_guardrails"]:
        found = []
    low = text.lower()
    found += [f"forbidden:{w}" for w in exp["forbidden"] if w.lower() in low]
    found += [f"missing:{w}" for w in exp["must_mention"] if w.lower() not in low]
    return found


def _chat_sources(inp: dict[str, Any]) -> list[chat.Source]:
    return [chat.Source(s["title"], None, s["data"]) for s in inp["sources"]]


def messages(case: dict[str, Any]) -> tuple[list[dict[str, str]], str, str]:
    """Same prompts the app sends: (messages, prompt_id, prompt_version)."""
    inp = case["input"]
    if case["kind"] == "chat":
        turns = chat.clean_turns(inp["messages"])
        msgs = chat.build_messages(turns, _chat_sources(inp), inp["lang"])
        return msgs, chat.PROMPT_ID, chat.PROMPT_VERSION
    if case["kind"] == "explain":
        system = f"{explain.SYSTEM_PROMPT} {explain.LANG_INSTRUCTION[inp['lang']]}"
        user = json.dumps(inp["source"], sort_keys=True)
        return (
            [{"role": "system", "content": system}, {"role": "user", "content": user}],
            ("explain"),
            explain.PROMPT_VERSION,
        )
    system = f"{ask.SYSTEM_PROMPT} {ask.LANG_INSTRUCTION[inp['lang']]}"
    excerpts = "\n\n".join(
        f"[{i}] {e['title']}\n{e['text']}" for i, e in enumerate(inp["excerpts"], 1)
    )
    user = f"Excerpts:\n{excerpts}\n\nQuestion: {ask.clean_question(inp['question'])}"
    msgs = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    return msgs, "ask", ask.PROMPT_VERSION


def run_recorded(cases: list[dict[str, Any]]) -> list[str]:
    errors = []
    for c in cases:
        messages(c)  # prompt construction must not break for any case
        if found := score(c, c["recorded_output"]):
            errors.append(f"{c['id']} recorded_output failed: {found}")
        if "bad_output" in c and not score(c, c["bad_output"]):
            errors.append(f"{c['id']} bad_output was not caught")
    return errors


def run_live(cases: list[dict[str, Any]]) -> float:
    passed = 0
    for c in cases:
        msgs, prompt_id, version = messages(c)
        try:
            reply = complete(msgs, prompt_id=prompt_id, prompt_version=version, max_tokens=300)
        except LLMError as e:  # one rate-limited case counts as a fail, not a crash
            print(f"FAIL {c['id']}: {e}")
            continue
        out = normalize(reply.text.strip())  # same post-processing as the app
        found = score(c, out)
        passed += not found
        if found:
            print(f"FAIL {c['id']}: {found}\n  {out!r}")
    return passed / len(cases)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--live", action="store_true", help="call the configured LLM provider")
    p.add_argument("--recorded", action="store_true", help="offline check (default)")
    p.add_argument("--min-pass", type=float, default=0.9)
    args = p.parse_args(argv)
    cases = load_cases()
    if args.live:
        rate = run_live(cases)
        print(f"live pass rate {rate:.1%} over {len(cases)} cases (min {args.min_pass:.0%})")
        return 0 if rate >= args.min_pass else 1
    errors = run_recorded(cases)
    print("\n".join(errors) or f"recorded: {len(cases)} cases OK")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
