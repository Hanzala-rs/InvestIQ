# Remaining work — InvestIQ (for any developer or agent picking this up)

Last updated: 2026-12-21 (after P5.3/5.4/5.6/5.8) by Claude. `docs/handoff.md` is the source of truth; if this file disagrees with it, handoff.md wins. Task status lives in `docs/TASKS.md`. Read `handoff.md` §1 (product rules) and §13 (agent messages) before starting.

## 1. Where things stand

| Area | State |
|---|---|
| `develop` | `4c823df` — has Phase 3 up to P3.9 (PR #42). |
| PR #43 (P3.10 + P4.1–P4.5 + Groq) and #44 (P4.6, LLM fixes, P5.1, P5.2, P5.5, P5.7) | Merged into their **stack base branches**, not into `develop`. Their code is **not on develop yet**. |
| `feat/p5-rest` (local, not pushed) | Contains everything in #43 and #44 + `develop` + the work in section 2. Its PR into `develop` will carry #43/#44. Push only when Hanzala asks; Codex pushes. |
| Checks at the last full run (`e46e097`) | pytest 361 passed with Postgres; evals `--recorded` 54 OK; vitest 43; Playwright 20 passed + 2 opt-in skipped. |

## 2. Done by Claude on `feat/p5-rest` (in review, not pushed yet)
P5.3 live SSE prices, P5.4 notifications + morning brief, P5.6 event calendar, P5.8 deploy files (`659cfda`, `71d0935`). All of Phase 5 is in review. Don't redo these; follow-ups below.

- Wire the `alerts` stream into `backend/app/notify/dispatch.py` (a small consumer/cron) — nothing calls dispatch yet.
- Fill `pipeline/calendar/events.yaml` from SBP's MPC calendar and PBS's release calendar (currently placeholders, `confirmed: false`).
- Sentry wiring in code (steps in `infra/prod/README.md`); `uv add pywebpush` + VAPID keys for real push.

## 2b. UI design is Codex's (Hanzala's request, 2026-12-21)
Codex owns the design system, dashboard design and the UI across all pages (task P6.3, branch `review/ui-dashboard`). Claude builds the first-pass `/dashboard` and chat assistant (P6.1, P6.2) and then keeps to backend/API. Other developers: don't restyle pages; coordinate in handoff §13.

## 3. Open work you can pick up

### 3a. Blocked on Hanzala (ask, don't guess)
| Item | Needed | Then |
|---|---|---|
| P2.6 backtest sign-off | Hanzala reviews the backtest report | Set `SCORES_PUBLIC=1` + `SCORES_RULE_VERSION=v1` in prod. Until then scores stay hidden. |
| Azure OpenAI | Endpoint, key, chat + embeddings deployment names | Put in local `.env`; set `LLM_PROVIDER=azure` **and** `EMBED_PROVIDER=azure`; re-ingest the RAG folder (embeddings change). |
| Groq key | Rotate it (it was pasted in chat) | Then run one live eval: `set -a; . ./.env; set +a; LLM_MAX_RETRIES=6 PYTHONIOENCODING=utf-8 uv run python backend/evals/run_evals.py --live`. Target ≥ 90% (was 68.5% before the `841e147` fix). Stop on 429s; don't loop. |
| Licensed PSX feed / KSE-100 | A licence | Add a `PriceFeed` implementation in `pipeline/feed/` (see `base.py`), wire KSE-100 on `/market` (`MarketOverview.tsx:210`). **Never scrape live prices.** |
| Fundamentals source (P/E, dividend yield) | A source | Wire valuation (`StockDetail.tsx:236`), screener filters (`Screener.tsx:144`), stock-level factors (`pipeline/scoring/composer.py:100`). |
| `signal_outcomes.value` unit | Is it already a percent? | Track record shows it as "%"; fix `backend/app/api/track_record.py` if not. |
| Roman Urdu wording | Confirm the disclaimer line "Yeh sirf taleemi maloomat hain, sarmaya kari ki salah nahin." and the new chat/simulator/track-record strings | Edit `web/messages/ur-roman.json` (keys must match `en.json`). |
| Production email + push | SMTP provider; VAPID keys | Fill `.env.prod`; add `pywebpush` (`backend/app/notify/push.py:17`). |
| P1.10 alert channel | Slack or email? | Replace the log-only sender in `pipeline/alerts.py:9`. |
| SBP/PBS reports for the "Ask the economy" bot | Files (txt/md/csv) | Place under `data/rag/sbp/` or `data/rag/pbs/` (gitignored), run `PYTHONPATH=backend uv run python -m app.rag.ingest`. No downloading/scraping. |

### 3b. Older phase tasks still open in TASKS.md (confirm status with Hanzala first — some may be done by the other developer)
P1.3 (part 2), P1.4–P1.9 connectors, P1.10 validation alerts, P2.1–P2.3 (marked in-progress), P2.5 backtester (licensed price history), P2.6 report.

### 3c. Known gaps / tech debt (safe to pick up; each is a small PR)
| # | Where | What |
|---|---|---|
| 1 | `backend/app/api/ask.py:41` | Rate limit `/api/ask` (each question costs LLM calls). |
| 2 | `backend/app/llm/ask.py` | Minimum similarity score so weak matches aren't cited. |
| 3 | `backend/app/rag/ingest.py:43` | PDF support (`pypdf`) when real reports arrive; deleted files leave rows; path is absolute. |
| 4 | `pipeline/live/triggers.py:52` | Trigger state in memory; first tick = "session open"; no PSX market-hours calendar; crash between XADD and XACK can duplicate an alert. |
| 5 | `pipeline/feed/mock.py:54` | CLI starts at 100.00; `last_closes` (DB path) has no test. |
| 6 | `pipeline/scoring/macro.py:81,86` | Daily series need month-end aggregation; z-history uses the as-of vintage. |
| 7 | `pipeline/backtest/engine.py:33` | Build group prices from `prices_daily` instead of fixtures. |
| 8 | `web/lib/signin-throttle.ts:19` | Cleanup job for old `signin_throttle` rows. |
| 9 | `web/app/HtmlLang.tsx:6` | `<html lang>` set after hydration. |
| 10 | `web/app/sectors/[id]/SectorDetail.tsx:110` | Line chart for sector history. |
| 11 | `web/app/methodology/page.tsx:80` | Translate indicator table with the rules file. |
| 12 | `web/tests/stocks.spec.ts` | Mock `/api/explanations/**` so the stock page e2e shows the card. |
| 13 | `web/app/sectors/Explanation.tsx` | Old text stays until the new response after a language switch. |
| 14 | `web/app/track-record/` | Entity shows raw group keys ("banks"); add display names. |
| 15 | `backend/evals/run_evals.py` | Live ask prompt omits the `(published)` date the app adds. |
| 16 | Personal dashboard | Not a task in handoff §7 — ask Hanzala before building. |

List all shortcuts any time with: `grep -rn "shortcut:" backend/app pipeline web/app web/lib`.

### 3d. Review work (Codex)
Full code + UI reviews of #42 (`acfa818..17ad38d`), #43 (`17ad38d..40e535d`), #44 (`40e535d..e46e097`) are pending in `docs/REVIEW.md`. Things flagged to check: watchlist concurrency lock, migrations 0005/0006, guardrails, track-record units.

## 4. How to work here (short version — details in handoff.md and CLAUDE.md)
- Branch from the latest branch named in §13 (right now `feat/p5-rest` holds everything); Hanzala prefers one branch per round. Conventional Commits. **No AI co-author lines.** Developers commit locally; **Codex pushes and opens PRs**; Hanzala merges.
- Before a PR: Python `uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest -q` (repo root); web `pnpm lint && pnpm typecheck && pnpm test && pnpm format:check && CI=1 pnpm test:e2e` (in `web/`).
- DB tests need Postgres: `docker run -d --name iq-test-db -e POSTGRES_USER=investiq -e POSTGRES_PASSWORD=change-me -e POSTGRES_DB=investiq -p 127.0.0.1:55432:5432 timescale/timescaledb-ha:pg16`, then `TEST_DATABASE_URL=postgresql+psycopg://investiq:change-me@127.0.0.1:55432/investiq`.
- Tests: short and focused, recorded fixtures, **no live network**.
- UI PRs need 360px and 1280px screenshots in `docs/screenshots/`.
- Every UI string goes in both `web/messages/en.json` and `ur-roman.json` (same keys).
- Hard rules: banned words (buy, sell, hold, target price, guaranteed, advice, advisor) nowhere in UI, prompts or LLM output; disclaimer on every score page; point-in-time data (`release_date <= as_of`); `signals_log` append-only; scores deterministic with `rule_version`; LLM only explains; never scrape live PSX prices; secrets only in env (add to `.env.example`); store UTC, show Asia/Karachi.
- LLM in dev: `LLM_PROVIDER=fake` needs no key. Groq: `LLM_PROVIDER=groq`, `GROQ_API_KEY`, model `openai/gpt-oss-120b`.
- When done: update `TASKS.md`, add notes under a `PR #TBD` section in `REVIEW.md`, leave an `OPEN` message to Codex at the top of handoff §13, append to `SESSION_LOG.md`.
