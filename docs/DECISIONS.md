# DECISIONS — InvestIQ

Short ADRs. Claude writes, Hanzala approves.

## ADR-001 — Branching: feature branches off `develop` (2026-12-18)
- **Decision:** Work branches are cut from `develop` and PRs target `develop`. Branch for Phase 1 is `feat/phaseOne` (named by Hanzala).
- **Reason:** Hanzala asked for it; `main` does not exist yet. Handoff §3 says PRs go to `main` — Hanzala to confirm when `develop` is promoted to `main`.
- **Status:** proposed

## ADR-003 — MinIO image from Chainguard (2026-12-19)
- **Decision:** Use `cgr.dev/chainguard/minio` instead of `minio/minio`.
- **Reason:** `minio/minio` is no longer pullable from Docker Hub (CI failed on new PR #1); `bitnami/minio` is gone and `bitnamilegacy/minio` is frozen. Chainguard's image is maintained. It is distroless, so readiness is checked from the host via `/minio/health/live`.
- **Trade-off:** free tier serves only `:latest`; pin by digest before production (P5.8).
- **Status:** proposed

## ADR-002 — One root `pyproject.toml` for backend + pipeline (2026-12-18)
- **Decision:** A single `pyproject.toml` at the repo root, managed with `uv`, holds deps and ruff/mypy/pytest config for `backend/` and `pipeline/`.
- **Reason:** The checks in CLAUDE.md/AGENTS.md run from the root (`ruff check . && mypy && pytest`). One env is enough until the two need different deps.
- **Status:** proposed

## ADR-005 — Signal outcomes in their own append-only table (2026-12-19)
- **Decision:** `signals_log` has no `outcome_*` columns. Outcomes go in `signal_outcomes (signal_id, horizon '1m'|'3m'|'6m', value, recorded_at)`, PK `(signal_id, horizon)`. Both tables have triggers that reject every UPDATE, DELETE and TRUNCATE.
- **Reason:** Handoff §4.4 says `signals_log` gets "no updates or deletes, ever", but §10 puts outcomes (known 1/3/6 months later) on the same row, which would need an UPDATE. A separate insert-only table keeps the rule absolute; the PK means each outcome is written exactly once. The track record (P5.5) joins the two.
- **Status:** proposed — deviates from the §10 column list; Hanzala to approve.

## ADR-004 — Schema details not fixed by handoff §10 (2026-12-19)
- **Decision:** (1) Natural composite primary keys for idempotent upserts: `prices_daily (ticker, date)`, `macro_series (series_id, period, release_date)` (a revision is a new row), `sector_scores` / `stock_scores (date, entity, rule_version)` (re-scoring under a new rule version keeps old rows). (2) `macro_series.period` is a `date` (first day of the period). (3) `doc_chunks.embedding` is `vector(1536)` (Azure OpenAI `text-embedding-3-small`). (4) `prices_daily` hypertable chunk = 1 year (~125k rows/year). (5) Migrations live in `backend/alembic/`, run with `uv run alembic -c backend/alembic.ini upgrade head`; URL from `DATABASE_URL`, with `postgresql://` mapped to the psycopg 3 driver.
- **Reason:** Not specified in the handoff; these are the smallest choices that keep loads idempotent and point-in-time queries simple.
- **Status:** proposed

## ADR-006 — Instrument master load rules (2026-12-19)
- **Decision:** (1) `pipeline/reference/instruments.py` loads instruments from a file/records (seed CSV `symbol,name,sector,is_shariah`), not from PSX DPS, whose terms forbid systematic retrieval. (2) New sectors get `rule_group = 'unmapped'`; existing sector rows (id, rule_group) are never changed by a load. (3) A ticker missing from a new listing is marked `listed = false` with the first `delisted_at` kept; it is never deleted. An empty listing is rejected. (4) `is_shariah` = membership in the KMI All Share (KMIALLSHR) list, passed in separately; list tickers not in the listing are stored as a `warning` on the `ingestion_runs` row.
- **Reason:** Handoff §7 P1.3 does not say how sectors get a rule group, how delistings are kept, or which Shariah list counts. KMI-30 is only the top 30 of KMI All Share. Never deleting keeps prices and scores that point at an old ticker valid.
- **Status:** proposed — Hanzala to confirm the KMI All Share choice and whether a separate `in_kmi30` flag is wanted (needs a migration).

## ADR-007 — Quarantine and alerts for pipeline sources (2026-12-19)
- **Quarantine:** a source file that fails validation is copied unchanged into a `quarantine/` folder next to its output and never loaded; the last good file/rows stay in place.
- **Alerts:** every source failure goes through `pipeline.alerts.alert(source, message)`. For now it only logs at ERROR (`investiq.alerts`) and the failure is also recorded in `ingestion_runs` where a DB is involved.
- **Open:** the real alert channel (Slack, email, …) is Hanzala's call; swapping it in is a one-function change.

## ADR-008 — Macro→sector rules format and versioning (2026-12-19)
- **Decision:** (1) Rules live in `pipeline/rules/v<N>.yaml`: `version`, `effective_from`, `signals` (name → `series_id` + `transform`: level, change_1m/3m/12m, yoy), `rule_groups`, `sector_map` and `rules` (group, signal, direction, weight, note). `direction` is the effect on the group when the signal rises. Unknown keys are rejected by `pipeline/rules/loader.py`. Format reference: `pipeline/rules/README.md`. (2) A released version is never edited; changes go into a copy (`v2.yaml`) with a new `version`, and every score row stores `rule_version`. (3) The PSX sector → rule group mapping lives in the rules file (`sector_map`), so a new version can regroup sectors; sectors not mapped stay `unmapped` (ADR-006). (4) v1 has 7 signals, 13 rule groups and 34 rules; its `series_id`s are placeholders for the P1.5/P1.6 connectors.
- **Reason:** Handoff §4 says rules are versioned config and every score stores `rule_version`, but does not fix a format. Keeping the mapping and weights in one versioned file makes every score reproducible from its `rule_version` alone.
- **Status:** proposed — v1 weights and directions are a draft; Hanzala to review them before scores go live. No Brent source is planned yet (PMEX crude, P1.9, is one option).

## ADR-009 — Macro factor scoring method (2026-12-19)
- **Decision:** `pipeline/scoring/macro.py` scores each rule group 0–100. Per signal: take the point-in-time vintage (release_date ≤ scoring date, latest revision per month), apply the rule's transform, z-score the latest value against the last 36 transformed months (needs ≥ 12; flat history → 0), clamp z/2 to ±1, sign it by tailwind/headwind, and combine with the rule weights: `50 + 50 · Σ(w·c)/Σw`. Groups with no usable data get `None`, never a made-up 50.
- **Reason:** handoff P2.2 asks for 0–100 with components but doesn't fix the method. A z-score against the series' own recent history is deterministic, explainable per component, and needs no hand-set thresholds per series.
- **Limits:** monthly series only (daily ones must be aggregated by the connector); the history uses the vintage known on the scoring date, not each past month's real-time vintage. Revisit for the P2.5 backtest.
- **Status:** proposed — window, minimum history and z cap are function defaults until Hanzala signs off factor settings after the backtest (handoff §12, P2.6).

## ADR-010 — Score composer and factor weights (2026-12-19)
- **Decision:** factor weights live in the versioned rules file (`factor_weights`), so the `rule_version` stored on a score covers rules, directions and weights. The composer takes a plain weighted mean of the factors that have a score; missing factors are recorded in `components` and left out of the weights. `write_sector_scores` upserts one `sector_scores` row per sector found in `sector_map`, with rule version, per-factor settings and components. It refuses to mix rule versions.
- **Reason:** handoff P2.3 requires weights from config and identical output for identical input; one versioned file keeps every stored score traceable.
- **Limits:** `stock_scores` waits for stock-level factors (valuation, momentum, quality need PSX data). v1 weights (`macro: 1.0`) are a draft for Hanzala's sign-off after the backtest.
- **Status:** proposed.

## ADR-011 — Backtest method (2026-12-19)
- **Decision:** `pipeline/backtest/engine.run_backtest` rebalances on given dates (monthly in practice). At each date it calls the same `macro_factor` → `compose` → `signal_label` code as live scoring, so point-in-time filtering (`release_date` ≤ date) is shared. The test portfolio holds tailwind sectors at equal weight (cash if none) until the next date; costs: `cost_bps` (default 30) is round trip, so each buy or sell side pays half on the money traded at execution (target vs drifted holdings at that date); the final sale pays on its end value. Approximation: each fee is worked out on the pre-fee target amount, while the money invested is that target minus the fee (error ≈ fee², about 2e-6 per trade at 15 bp). A schedule with a no-trade rebalance ends with the same wealth as one without it. A group priced at the decision date must also be priced at the next date, or the run fails. Metrics: hit rate (tailwind beat KSE-100 / headwind lagged it), compounded return vs KSE-100, max drawdown.
- **Reason:** handoff §5 rule 7 (same code for backtest and live) and P2.5's report fields; equal-weight sectors keep the test simple and free of tuning.
- **Limits:** runs on fixture prices until licensed PSX history exists (P1.4). The portfolio is a measuring device for the signals, not something shown to users. Cost level and hit-rate definition need Hanzala's sign-off with P2.6.
- **Status:** proposed.

## ADR-012 — Sign-in: Auth.js email magic link (2026-12-20)
- **Decision:** Hanzala chose email magic-link sign-in (2026-12-20). Per handoff P3.2 it runs on Auth.js (Email provider) with `@auth/pg-adapter` and database sessions. Alembic owns the schema: the adapter's `users`, `accounts`, `sessions`, `verification_token` tables plus our `user_profiles` (risk level, horizon, Shariah-only). FastAPI reads the Auth.js session cookie (`authjs.session-token`, `__Secure-` in production) and looks the token up in `sessions`; the web app proxies `/api` to FastAPI so the cookie is same-site.
- **Reason:** no passwords to store or reset; one schema owner; the API trusts only an unexpired server-side session.
- **Limits:** email delivery needs an SMTP service (`EMAIL_SERVER`, `EMAIL_FROM`, `AUTH_SECRET` arrive with the web part); in local dev `EMAIL_SERVER` points at Mailpit (`infra/docker-compose.yml`, UI http://localhost:8025), which captures every email. Addresses and links never go to logs. Links are valid for 15 minutes. Each email gets at most 3 sign-in emails per fixed 15-minute window, across both the `/signin` form and `POST /api/auth/signin/nodemailer` (the check runs in `sendVerificationRequest`). One atomic upsert on `signin_throttle` reserves the slot before sending, so concurrent requests can't overshoot. The window is independent of tokens: redeeming a link doesn't reset it, and a failed delivery still uses a slot (stops retry floods). The row key is the sha256 of the trimmed, lower-cased email; no raw address is stored. Any send failure shows one generic retry message.
- **Status:** proposed.

## ADR-013 — LLM client: httpx over the Azure OpenAI REST API (2026-12-20)
- **Decision:** `backend/app/llm/client.complete()` is the only way to call an LLM. `LLM_PROVIDER` picks the provider: `fake` (default; canned text, no network) or `azure` (Chat Completions REST endpoint via `httpx`, key in the `api-key` header). Timeout `LLM_TIMEOUT_SECONDS` (20); `LLM_MAX_RETRIES` (2) retries only 429, 5xx, timeouts and network errors, with exponential backoff (0.5s·2ⁿ) or `Retry-After`, capped at 10s; any other 4xx fails at once with `LLMError`. Cost = tokens × `LLM_PRICE_INPUT/OUTPUT_PER_1K`. Each attempt is logged on `investiq.llm` with prompt id/version, model, tokens, latency, cost and outcome; prompt text, output and keys are never logged. No `llm_calls` table yet — logs only.
- **Reason:** handoff §5 puts the LLM behind a `llm/` wrapper configured by env, with cost and latency logged. One HTTP call doesn't need the `openai` SDK; `httpx` (moved from dev to runtime deps) keeps retries and logging in our hands and lets tests use `httpx.MockTransport` with no network. A different provider is one more branch in `complete()`.
- **Limits:** sync only; no streaming. A DB table for cost reporting can be added when the explainer ships (P4.4).
- **Status:** proposed.
- **Update (2026-12-20):** added `LLM_PROVIDER=groq` (OpenAI-compatible `/chat/completions`, `Authorization: Bearer $GROQ_API_KEY`, model `GROQ_MODEL`, base URL `GROQ_BASE_URL`) as a stand-in until Hanzala supplies the Azure endpoint; it shares the same retry/timeout/logging path. Groq has no embeddings API, so `embed()` now follows a separate `EMBED_PROVIDER` (`fake` default | `azure`).

## ADR-014 — Explanation cards: cache key, prompt versioning, fallback (2026-12-20)
- **Decision:** `backend/app/llm/explain.py` turns one score row into 2–3 sentences (EN or Roman Urdu) and caches it in `score_explanations`, keyed by `(kind, subject, date, rule_version, lang, prompt_version)`. The LLM sees only a small JSON built from the row: total, band (v1: headwind < 40, tailwind ≥ 60), factor score/weight, and macro drivers (signal, direction, contribution, as_of_month). The system prompt is a versioned constant (`PROMPT_VERSION = "v1"`); changing its wording means bumping the version, which gives new cache rows instead of overwriting old ones. Every output goes through `guardrails.guarded` (2 tries); if both fail, a deterministic template built only from the source numbers is stored (`used_fallback = true`). `GET /api/explanations/{kind}/{subject}?rule_version=v1&lang=en&date=` returns the cached text (date defaults to the latest score of that version on or before today, PKT); 404 when there is no score.
- **Reason:** handoff P4.2 asks for text cached per score row; §1 says the LLM only explains existing scores. Score rows don't change after a run per (date, rule_version), so the key never goes stale, and each subject/language/prompt version pays for at most one LLM call.
- **Limits:** generation happens on the first request (sync), not in the nightly run. The table is a cache, not a signal: it isn't append-only and can be truncated. The fake provider's canned text is cached in dev too. Bands are copied from rules v1 (the backend doesn't import `pipeline/`).
- **Status:** proposed.

## ADR-015 — RAG index: per-file re-ingestion into pgvector (2026-12-20)
- **Decision:** `rag_documents` (one row per local file: source `sbp|pbs|datamatrix`, unique path, title, url, sha256, published) and `rag_chunks` (document_id ON DELETE CASCADE, ord, text, `vector(EMBED_DIM)`, HNSW cosine index) replace the never-used `doc_chunks` (migration 0006). `app.rag.ingest.ingest_file` hashes the file: same path + same sha256 → `unchanged`, nothing touched; otherwise that document's chunks are deleted, re-chunked, embedded in batches of 64 and inserted. `ingest_dir` commits per file; source comes from the first folder (`<RAG_DATA_DIR>/sbp/...`). Prose (.txt/.md) is packed on paragraph/sentence boundaries (1200 chars, 150 overlap); the Data Matrix catalogue (.csv) is one chunk per row as `column: value; ...`. Embeddings go through `app.llm.client.embed` with the same `LLM_PROVIDER` switch and retry/logging as `complete` (fake = deterministic hash vectors; azure = Embeddings REST on `AZURE_OPENAI_EMBED_DEPLOYMENT`). `app.rag.search.search` returns the top-k chunks by cosine distance with title, url/path and published date for P4.5 citations.
- **Reason:** handoff P4.4 "re-ingestion per file, no full rebuild". A file hash is the cheapest change detector; a separate documents table gives one place for citation metadata instead of copying it onto every chunk.
- **Limits:** ingestion reads only files placed locally (no scraping/downloading). PDFs are skipped with a log line until `pypdf` is added. Files are keyed by absolute path, so moving the data folder re-ingests everything; deleted files are not pruned. `EMBED_DIM` is fixed at migration time (HNSW needs ≤ 2000 dims).
- **Status:** proposed.

## ADR-016 — "Ask the economy": cited answers from the RAG index (2026-12-20)
- **Decision:** `POST /api/ask {question (1–500 chars), lang en|ur-roman}` → `{answer, citations[{n, title, url, published}], used_fallback}`. `app.llm.ask.ask` cleans the question (control chars removed, capped at 500), runs `rag.search` (k=5) and, if nothing is found, returns a fixed "couldn't find this in the indexed SBP/PBS documents" reply with no citations and makes no LLM call. Otherwise prompt `ask@v1` gets the numbered excerpts plus the question in the user message only (system prompt is a fixed constant) and must answer in 2–4 sentences citing `[n]`. Each output must pass `guardrails.check` against the excerpt titles and texts (so every number comes from a source; `[n]` markers are removed before the number check) and cite at least one valid `[n]` (1..k, none out of range). Two tries; on failure or `LLMError` the reply is the deterministic "Relevant source: [1] <title>." Only citations referenced in the answer are returned.
- **Reason:** handoff P4.5 "no answer without a citation" and §1 (the LLM only explains; no predictions or recommendations). Keeping the question out of the system prompt and checking numbers against the excerpts limits prompt-injection damage to a fallback reply.
- **Limits:** no rate limit, no caching and no chat history (one question at a time). The fake provider's canned text has no `[n]`, so dev and CI always show the fallback. Similarity has no minimum score: weak matches are still cited.
- **Status:** proposed.

## ADR-017 — Live feed adapter interface + mock feed (2026-12-20)
- **Decision:** `pipeline/feed/` defines `Tick(ticker, ts UTC, price Decimal, volume, source)` and a `PriceFeed` protocol (`name`, `stream(tickers) -> AsyncIterator[Tick]`). `get_feed()` picks the adapter from `FEED_PROVIDER`; only `mock` exists, anything else raises "no licensed feed configured". `MockFeed` is a seeded random walk (±1% per tick, PSX tick 0.01, floor 0.01), starting from the last `prices_daily` close when given a DB session, else 100.00. Every tick carries `source="mock"`. `python -m pipeline.feed.mock --tickers LUCK,HBL --count 5` prints ticks.
- **Reason:** handoff P5.1 and the hard rule against scraping live PSX prices: the rest of P5 (Redis Streams, alerts) is built against the interface so a licensed feed plugs in without changes.
- **Limits:** mock prices are synthetic and must never be shown as real quotes. No market-hours calendar. The CLI does not read the DB (starts at 100.00). Publishing to Redis Streams is P5.2.
- **Status:** proposed.

## ADR-019 — Rate simulator reuses pipeline scoring in the API (2026-12-20)
- **Decision:** `GET /api/simulate/policy-rate` (`backend/app/api/simulate.py`) imports `pipeline.rules.loader`, `pipeline.scoring.macro`, `composer` and `signals` directly — the first backend module to import `pipeline.*`. It loads `macro_series` rows with `release_date <= as_of`, shifts the latest published policy-rate value by `change_bp/100` pp (all else equal), and runs the real `macro_factor` + `compose` twice (base and what-if). `change_bp` is bounded to −500…+500 in steps of 25 (422 otherwise); the response carries `rule_version` and a "not a forecast" note. The pipeline already imports `app.models`, so both packages run from the repo root with `backend` on the path (pytest: root `conftest.py`; uvicorn: run from the repo root with `PYTHONPATH=backend`).
- **Reason:** handoff §1/§4 — scores are deterministic and come from config; a second implementation of the scoring math in the API could drift from the live scores.
- **Limits:** base totals are recomputed, not read from `sector_scores`, so they equal the stored scores only when the macro data hasn't changed since the scoring run. Macro factor only (the only factor in v1). Recomputes on every request (cheap: one small query, pure Python).
- **Status:** proposed.

## ADR-018 — Redis Streams + live trigger rules (2026-12-20)
- **Decision:** `pipeline/live/`: ticks from `get_feed()` (mock only) are XADDed to stream `ticks` (MAXLEN ~10000). `consume()` reads with a consumer group (XREADGROUP), runs `TriggerEngine`, XADDs each alert to stream `alerts` as `{rule_id, rule_version, ticker, ts, value, message}`, then XACKs the tick. Rules come from `pipeline/rules/triggers_<TRIGGER_RULES_VERSION>.yaml` (kinds `price_move_pct`, `volume_spike`, `cross_level`; each with `cooldown_seconds` per ticker+rule, measured on tick time so runs are deterministic). Messages are neutral facts and end "(mock feed)." for mock ticks. Deps: `redis`; dev `fakeredis` for tests.
- **Reason:** handoff P5.2 / §4 live triggers; Streams give replay and at-least-once delivery without a new broker.
- **Limits:** trigger state (session open, volume window, cooldowns) is in memory per consumer, and "open" is the first tick seen; no market-hours calendar. Alerts are not persisted or delivered to users yet (P5.4 reads the `alerts` stream). Crash between XADD alert and XACK can duplicate an alert.
- **Status:** proposed.

## ADR-021 — Event calendar from a hand-maintained YAML; watchlist as "portfolio" (2026-12-20)
- **Decision:** `GET /api/calendar?from&to` (default PKT today + 60 days) serves `pipeline/calendar/events.yaml` (date, kind, indicator, title, source_url, note, confirmed). Each event's `affected_groups` comes from the v1.yaml rules whose `signal` equals the event's `indicator` (group + tailwind/headwind). `GET /api/me/calendar` adds `exposure` = the user's watchlist stocks whose sector `rule_group` is affected. No migration.
- **Reason:** handoff P5.6; Hanzala: no scraping. SBP MPC and PBS calendars are published a few times a year, so a reviewed YAML file is enough and keeps the dates auditable in git.
- **Limits:** shipped entries are PLACEHOLDERS (`confirmed: false`) until filled from the official pages. "Portfolio" is the watchlist (no holdings table yet). Wording is "sectors that tend to react under our rules", not a prediction. YAML is cached per process; a change needs an API restart.
- **Status:** proposed.

## ADR-020 — Production deploy on one VPS with Compose + Caddy (2026-12-20)
- **Decision:** `infra/prod/`: `docker-compose.prod.yml` (postgres timescaledb-ha:pg16, redis with AOF, api, web, caddy, grafana; `restart: unless-stopped`, healthchecks, named volumes). Only Caddy publishes 80/443; Grafana is bound to 127.0.0.1 and reached over an SSH tunnel. Caddy gets TLS for `SITE_DOMAIN` itself and sends `/api/auth/*` to web (Auth.js) and other `/api/*` to FastAPI. The api image (uv, non-root, `PYTHONPATH=/app/backend`, ships `pipeline/` per ADR-019) runs `alembic upgrade head` in its entrypoint. The web image uses Next `output: "standalone"` (one-line change in `web/next.config.ts`) with `API_URL` as a build arg, because rewrites are fixed at build time. Backups: `pg_dump -Fc` run inside the postgres container (versions always match), timestamped, N-day retention, optional S3-compatible upload. Restore wraps `pg_restore` in `timescaledb_pre_restore()/post_restore()`. `infra/prod/test_restore.sh` tests it against a throwaway container.
- **Reason:** handoff §5 (single VPS, Docker Compose, Caddy) and P5.8 "restore from backup tested". Caddy over nginx: automatic certificates, no certbot cron.
- **Limits:** Grafana reads Postgres only (data freshness, signal volume). The API has no Prometheus metrics yet. Sentry: `SENTRY_DSN` is only reserved in env; wiring `sentry-sdk` and `@sentry/nextjs` needs app code changes (next step). No Prefect or MinIO in prod yet. Migrations on start assume a single api replica. Backups stay on the VPS until `BACKUP_S3_BUCKET` is set.
- **Status:** proposed.
