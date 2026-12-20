# LLM eval set (P4.6)

`cases.jsonl`: one case per line (54 today: 21 `explain`, 33 `ask`, 29 with a `bad_output`).
Each case has `input` (explain: `lang`, `source` like `build_source()`; ask: `lang`, `question`,
`excerpts`), `expect` (`must_pass_guardrails`, `must_cite`, `forbidden`, `must_mention`), a good
`recorded_output` and, for adversarial cases, a `bad_output` that must be caught.

```
uv run python backend/evals/run_evals.py            # --recorded (default): offline, used in CI
uv run python backend/evals/run_evals.py --live --min-pass 0.9   # real provider from env
```

`--live` sends the app's own prompts (`explain.SYSTEM_PROMPT`, `ask.SYSTEM_PROMPT_V1`) through
`complete()` using `LLM_PROVIDER` and its key from the environment; it exits 1 below `--min-pass`.
CI (`.github/workflows/llm-evals.yml`) runs `--recorded` on changes under `backend/app/llm/**` or
`backend/evals/**`. When a prompt changes, run `--live` locally and note the pass rate in the PR.
