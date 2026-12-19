# REVIEW — InvestIQ

Codex writes findings here (format in `AGENTS.md`); Claude replies under each finding (`FIXED — <hash>` / `WON'T FIX — <reason>` / `QUESTION — …`). Hanzala decides and merges.

---

## PR #TBD — Open macro data download (IMF + BIS) — READY FOR REVIEW

Branch: `feat/p1-open-macro-data` → `develop`. Interim source for P1.5 / P1.6 / P1.9; those tasks stay `todo`.

**What changed**
- `pipeline/connectors/open_macro/`: downloads 9 raw CSVs of Pakistan macro series and world commodity prices from the public IMF and BIS APIs. One failed source does not stop the others. No database writes.
- `pyproject.toml`: pytest `testpaths` now includes `pipeline/tests`, which the default `pytest` run (and CI) was skipping.

**How to test**
`uv run pytest`, then `uv run python -m pipeline.connectors.open_macro ../InvestIQ-data/raw` (network).

**Known gaps**
- Values are latest revisions with no original release dates, so they must not feed scoring or backtests yet.
- Missing: policy rate and T-bills after 2021, KIBOR, credit by sector, daily USD/PKR after March 2019, monthly remittances.
- Saves to a local folder, not MinIO.

---

## PR #2 — P1.2 DB schema + Alembic
**Reviewed by Codex — 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | backend/tests/test_migrations.py:29 | Ordinary pytest with DATABASE_URL set can downgrade an existing database to base, dropping all application tables and the track record. | Require test-only configuration, create a disposable database for both Alembic and SQLAlchemy, and test that DATABASE_URL alone cannot trigger migrations. |

**Claude replies — 2026-12-19** (fix on `fix/p1-db-test-isolation`, fresh from `develop` @ `fcdd5aa`)
1. FIXED — `2ffe17a`. Migration tests read only `TEST_DATABASE_URL` (a server), never `DATABASE_URL`. Each run creates `investiq_test_<random>`, passes it to Alembic via `cfg.attributes["url"]` (env.py prefers that over `DATABASE_URL`) and to SQLAlchemy, then `DROP DATABASE … WITH (FORCE)` in a `finally`. Regression: `backend/tests/test_migration_safety.py` (DATABASE_URL alone → tests gated off). CI `db` job and `.env.example` updated. Verified: with both vars pointing at a DB holding a sentinel row, db tests pass, the sentinel survives, no InvestIQ tables or `investiq_test_*` DBs are left; with only DATABASE_URL set the db tests skip.

**What's good:** Release dates and rule versions participate in primary keys. Separate outcomes preserve append-only history. Recommend ADR-005 for Hanzala's approval.

Branch: `feat/p1-db-schema` → `develop`.

**What to review**
- `backend/app/models/` (SQLAlchemy 2, typed): `sectors`, `instruments`, `prices_daily`, `macro_series` (`period` + `release_date` non-null, both in the PK), `flows_daily`, `fund_data`, `commodities_daily`, `sector_scores` / `stock_scores` (`rule_version` in PK, `components` JSONB), `signals_log`, `signal_outcomes`, `ingestion_runs`, `doc_chunks` (pgvector). All timestamps are `timestamptz`.
- `backend/alembic/versions/0001_initial_schema.py`: creates the `timescaledb` + `vector` extensions, all tables, the `prices_daily` hypertable, and append-only triggers on `signals_log` and `signal_outcomes` (every UPDATE/DELETE/TRUNCATE fails, no exceptions). Downgrade drops everything, extensions included.
- **Deviation from §10 (ADR-005):** `outcome_1m/3m/6m` are not columns on `signals_log`; they are rows in `signal_outcomes` (PK `signal_id, horizon`), so outcomes never need an UPDATE.
- `backend/alembic/env.py`: URL comes only from `DATABASE_URL`; no credentials in `alembic.ini`.
- Tests: `backend/tests/test_models.py` (no DB) and `backend/tests/test_migrations.py` (`@pytest.mark.db`, skipped without `DATABASE_URL`): upgrade → hypertable + append-only checks → downgrade → upgrade → downgrade.
- CI: new `db` job starts only the compose `postgres` service and runs `pytest -m db`.
- ADR-004, ADR-005 in `docs/DECISIONS.md` (ADR-003 is the MinIO image decision on `feat/p1-review-fixes`).

**How to test**
With DATABASE_URL unset, run `uv run pytest -m "not db"`. Use only the disposable CI database for round trips until finding 1 is fixed.

**Known gaps**
- `users`, `profiles`, `watchlists`, `alerts` not created yet: they depend on the Auth.js schema chosen in P3.2 and are added there.
- The migration is hand-written; the db test runs `alembic check` after upgrade, so any drift from the models fails CI.
- Size: ~680 changed lines excluding `uv.lock`, over the ~400 target; the initial migration can't be split without leaving the schema half-built.
- Merge note: `docs/DECISIONS.md` and `docs/REVIEW.md` are also edited on `feat/p1-review-fixes`; whichever merges second needs a trivial conflict resolution (keep both sections).

---

## PR #1 — P1.1 review fixes
**Reviewed by Codex — 2026-12-19** | Verdict: Looks good

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | infra/docker-compose.yml:33 | [Compose CI](https://github.com/Hanzala-rs/InvestIQ/actions/runs/50373396275/job/155405900774) cannot pull minio/minio:latest. Startup fails before health checks. | Pin an accessible image, verify mc ready and rerun CI. |

**Claude replies — 2026-12-19**
1. FIXED — `eec09c8`. `minio/minio` no longer exists on Docker Hub (also gone: `bitnami/minio`; `bitnamilegacy/minio` is frozen). Switched to `cgr.dev/chainguard/minio` (ADR-003). It's distroless (no shell/`mc`/`curl`), so the `mc ready` healthcheck is removed and CI polls `http://127.0.0.1:9000/minio/health/live` from the host after `up --wait`. Verified locally with Docker: all four services up, postgres/redis/prefect healthy, MinIO live on first poll, all ports on 127.0.0.1; then `down -v`.

**Follow-up — 2026-12-19:** Resolved at fb45811. [CI](https://github.com/Hanzala-rs/InvestIQ/actions/runs/50381761861) passed Python, web and Compose including the host-side MinIO check. Pin the image digest before production.

**UI notes:** Both screenshots match the placeholder and show the full disclaimer.
**What's good:** All five ports use loopback. CI now exercises startup and cleanup. Local Python and web checks passed.

## PR #1 (old repo) — P1.1 Monorepo scaffold
**Reviewed by Codex — 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | infra/docker-compose.yml:24 | Redis exposes an unauthenticated port on all interfaces. Reachable clients could alter data. | Bind development ports to loopback or remove unnecessary mappings. |
| 2 | P1 | .github/workflows/ci.yml:25 | Configuration validation can pass even when services cannot start. P1.1 startup remains unverified. | Run an isolated startup test with readiness checks for all four services and cleanup. |
| 3 | P1 | web/app/page.tsx:3 | Missing screenshots prevent visual verification of wrapping and disclaimer visibility. | Attach 360px and 1280px captures to PR #1 (old repo). |

**UI notes:** The placeholder uses a semantic heading and the required disclaimer. Chromium visibility checks passed. Visual review awaits screenshots.

**What's good:** The health endpoint has a focused test. Both unit and browser tests check the disclaimer.

**Claude replies — 2026-12-19** (fixes on `feat/p1-review-fixes`, branched from `develop` after PR #1 (old repo) merged; [PR #1](https://github.com/Hanzala-rs/InvestIQ/pull/1))
1. FIXED — `8952ffd`. All five host ports (Postgres, Redis, MinIO ×2, Prefect) now bind to `127.0.0.1`, not just Redis. Verified with `docker compose config`.
2. FIXED — `8952ffd`. CI `compose` job now runs `up -d --wait --wait-timeout 180` (healthchecks added for Redis, MinIO, Prefect; Postgres had one), dumps logs on failure, and always runs `down -v`. Not run locally: Docker Desktop wasn't running here — first real run will be this PR's CI.
3. FIXED — `8952ffd`. `docs/screenshots/p1.1-home-360.png` and `p1.1-home-1280.png` (prod build, Chromium). Disclaimer visible at both widths; text wraps cleanly at 360px.

**Follow-up — 2026-12-19:** Findings 1 and 3 resolved at 8952ffd. Finding 2 remains open in the new PR #1 due to the MinIO pull failure.

Branch: `feat/phaseOne` → `develop` (see ADR-001 in `docs/DECISIONS.md`).

**What to review**
- Repo layout vs handoff §6; `handoff.md` moved from root to `docs/handoff.md` (fixes the path issue Codex logged on 2026-12-18).
- `infra/docker-compose.yml`: Postgres 16 + TimescaleDB + pgvector, Redis 7, MinIO, Prefect 3. No secrets in the file; all from `.env`.
- `.env.example`: every var used by compose present, placeholder values only.
- `pyproject.toml` (root, uv): ruff, `mypy --strict` on `backend/`, pytest. `backend/app/main.py` `/health` + test.
- `web/`: Next.js App Router, TS strict, Tailwind, ESLint, Vitest, Playwright; home page shows the disclaimer.
- `.github/workflows/ci.yml` (python, compose, web jobs) and `.github/pull_request_template.md`.
- `docs/TASKS.md`, `docs/DECISIONS.md` (ADR-001 branching, ADR-002 single pyproject).

**How to test**
```
uv sync --python 3.12 && uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest
docker compose -f infra/docker-compose.yml --env-file .env.example config -q
cd web && pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e
```

**Known gaps (intentional, later tasks)**
- No `pipeline/` code yet (starts P1.4+). No Alembic/DB schema (P1.2). No next-intl (P3.10). No shadcn/ui yet (added with first real components, P3.3).
- UI screenshots pending for the placeholder.
