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
