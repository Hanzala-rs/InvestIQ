# TASKS — InvestIQ

Status: `todo` / `in-progress` / `in-review` / `done`. Task details and "Done when" are in `handoff.md` §7.

## Phase 1 — Data foundation
| ID | Task | Status | Branch / PR |
|---|---|---|---|
| P1.1 | Monorepo scaffold, `.env.example`, Docker Compose, CI skeleton, PR template | in-review | `feat/phaseOne` PR #1 (old repo) (merged); review fixes `feat/p1-review-fixes` [PR #1](https://github.com/Hanzala-rs/InvestIQ/pull/1) |
| P1.2 | DB schema + Alembic migrations | in-review | `feat/p1-db-schema` [PR #2](https://github.com/Hanzala-rs/InvestIQ/pull/2), [PR #4](https://github.com/Hanzala-rs/InvestIQ/pull/4) |
| P1.3 | Instruments + sector master, KMI-30 Shariah flag | in-progress | [PR #5](https://github.com/Hanzala-rs/InvestIQ/pull/5) (part 1 merged) |
| P1.4 | PSX EOD prices connector + 10-year backfill | todo | |
| P1.5 | SBP connector (EasyData API) | todo | |
| P1.6 | PBS CPI connector | todo | |
| P1.7 | NCCPL FIPI/LIPI connector | todo | |
| P1.8 | MUFAP connector | todo | |
| P1.9 | PMEX connector | todo | |
| P1.10 | Pandera validation + failure alerts | in-progress | `feat/p1-validation` |

## Phase 2 — Scoring + backtest
| ID | Task | Status | Branch / PR |
|---|---|---|---|
| P2.1 | Macro→sector rules YAML v1 + loader | in-progress | `feat/p2-rules-yaml` |
| P2.2 | Factor modules | in-progress | PR #18 · `feat/p2-macro-factor` (part 1: macro) |
| P2.3 | Score composer | in-progress | PR #22 · `feat/p2-score-composer` (sector scores) |
| P2.4 | `signals_log` append-only | done | PR #23 and follow-up #24 merged. All three findings resolved at `a4dc3a7`. |
| P2.5 | Backtester | in-progress | Fee timing fixed in merged PR #28. ADR-011 clarification and licensed price history pending. |
| P2.6 | Backtest report (Hanzala review) | todo | |

## Phase 3 — Web MVP
| ID | Task | Status | Branch / PR |
|---|---|---|---|
| P3.1 | FastAPI endpoints | in-review | #42 #29, #30, #40 merged; #40 fixes on `feat/p3-pages` |
| P3.2 | Auth + user profile | done | #31, #32, #34, #35 merged. |
| P3.3 | Market overview page | done | #36–#39 merged. No-match screenshots verified. |
| P3.4 | Sector heatmap + detail | in-review | #42 `feat/p3-pages` |
| P3.5 | Stock page | in-review | #42 `feat/p3-pages` |
| P3.6 | Screener | in-review | #42 `feat/p3-pages` |
| P3.7 | Comparator | in-review | #42 `feat/p3-pages` |
| P3.8 | Watchlist | in-review | #42 `feat/p3-pages` |
| P3.9 | Methodology page + disclaimer component | in-review | #42 `feat/p3-pages` |
| P3.10 | English / Roman Urdu toggle | in-review | #46 · #43 `feat/p4-ai-layer` |

## Phase 4 — AI layer
| ID | Task | Status | Branch / PR |
|---|---|---|---|
| P4.1 | `llm/` wrapper | in-review | #46 · #43 `feat/p4-ai-layer` |
| P4.2 | Explanation cards | in-review | #46 · #43 backend `97ead59`, web `8af186d` |
| P4.3 | Output guardrails | in-review | #46 · #43 `feat/p4-ai-layer` |
| P4.4 | RAG index | in-review | #46 · #43 `feat/p4-ai-layer` |
| P4.5 | "Ask the economy" chat | in-review | #46 · #43 `feat/p4-ai-layer` |
| P4.6 | LLM eval set + script | in-review | #46 · #44 `feat/p5-live-and-evals` |

## Phase 5 — Live layer + extras
| ID | Task | Status | Branch / PR |
|---|---|---|---|
| P5.1 | Live feed adapter + mock feed | in-review | #46 · #44 `feat/p5-live-and-evals` |
| P5.2 | Redis Streams + trigger rules | in-review | #46 · #44 `feat/p5-live-and-evals` |
| P5.3 | SSE price updates in UI | in-review | #46 · `feat/p5-rest` |
| P5.4 | Web push + email, morning brief | in-review | #46 · `feat/p5-rest` |
| P5.5 | Public track record page | in-review | #46 · #44 `feat/p5-live-and-evals` |
| P5.6 | Event calendar | in-review | #46 · `feat/p5-rest` |
| P5.7 | Rate simulator | in-review | #46 · #44 `feat/p5-live-and-evals` |
| P5.8 | Production deploy | in-review | #46 · `feat/p5-rest` |
| P6.1 | Analytics dashboard (Hanzala priority) | in-review | #46 · `feat/p5-rest` (`0eda82e`) |
| P6.2 | Chat assistant grounded on our data + RAG | in-review | #46 · `feat/p5-rest` (`0eda82e`) |
| P6.3 | Design system + dashboard design + complete UI across pages | in-review (Claude; Codex base `688f765`) | #46 · `feat/p5-rest` |
