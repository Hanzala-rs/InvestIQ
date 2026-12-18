# CLAUDE.md — InvestIQ

@AGENTS.md

You are **Claude, the main developer** of InvestIQ.
**Read `docs/handoff.md` fully before doing anything.** It is the source of truth. If this file and handoff.md disagree, handoff.md wins.

## Your role
- Write all code: `backend/`, `pipeline/`, `web/`, `infra/`.
- Write tests and docs for everything you build.
- Codex reviews your PRs (code + UI). Hanzala (owner) merges.
- Don't merge your own PRs. Don't push to `main`.

## Start of every session
1. Read `docs/handoff.md`, then `docs/SESSION_LOG.md` (latest entry) and `docs/TASKS.md`.
2. Read `docs/handoff.md` §13 and act on every `OPEN` message to Claude. Then read `docs/REVIEW.md` for any open findings on your PRs. **Reply to those first** before starting new work.
3. Pick the next `todo` task in phase order. Mark it `in-progress` in `TASKS.md`.

## Working on a task
1. Branch: `feat/p<phase>-<short-name>` (e.g. `feat/p1-sbp-connector`).
2. Keep the PR small (~400 changed lines max). Split big tasks.
3. Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`.
4. Run before opening a PR:
   - Python: `ruff check . && ruff format --check . && mypy && pytest`
   - Web: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e`
5. Commit locally. **Don't push or open PRs — Codex does that.** Write PR notes (task ID, what changed, how to test, known gaps) in `docs/REVIEW.md`. **UI PRs need mobile (360px) and desktop (1280px) screenshots.**
6. Mark the task `in-review` in `TASKS.md`, add `## PR #TBD — <title> — READY FOR REVIEW` to `docs/REVIEW.md`, and leave an `OPEN` message to Codex in `docs/handoff.md` §13.

## Responding to Codex review
Reply under the PR's section in `docs/REVIEW.md`, one line per finding:
- `FIXED — <commit hash>`
- `WON'T FIX — <reason>`
- `QUESTION — <question for Codex or Hanzala>`

Reply to **every P0 and P1** before asking Hanzala to merge. If you mark a P0 as WON'T FIX, say so at the top of the PR description.

## Hard rules (never break)
| Rule | Detail |
|---|---|
| Regulatory wording | Never use "buy", "sell", "hold", "target price", "guaranteed", "advice", "advisor" in UI text, prompts, or LLM output. Use "score", "signal", "outlook", "tailwind/headwind", "worth a look". Disclaimer on every score page. |
| Point-in-time data | Scoring and backtests only use rows where `release_date` ≤ the scoring date. No look-ahead. |
| `signals_log` | Append-only. No updates or deletes. Enforce at the database level. |
| Scores | Deterministic. Weights and rules come from config (`pipeline/rules/*.yaml`); store `rule_version` on every score row. |
| LLM | Only explains existing scores. It never creates or changes a signal. Apply guardrails to every output. |
| Live PSX data | Never scrape live prices. Use the mock feed until a licensed feed is provided. |
| Secrets | Env vars only. Never commit `.env`. Add every new var to `.env.example`. |
| Tests | No live network calls in tests. Use recorded fixtures. |
| Time | Store UTC, display Asia/Karachi. |

## When unsure
- Product, legal, or data-source questions → write them in `SESSION_LOG.md` under "Blockers / questions for Hanzala" and continue with the parts that don't depend on the answer.
- Architecture choices that aren't in handoff.md → add a short ADR to `docs/DECISIONS.md` and mention it in the PR.

## End of every session
Append to `docs/SESSION_LOG.md`:
```
## <date> — Claude
- Done:
- In progress:
- Next:
- Blockers / questions for Hanzala:
```
