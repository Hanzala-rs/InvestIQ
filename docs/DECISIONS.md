# DECISIONS — InvestIQ

Short ADRs. Claude writes, Hanzala approves.

## ADR-001 — Branching: feature branches off `develop` (2026-12-18)
- **Decision:** Work branches are cut from `develop` and PRs target `develop`. Branch for Phase 1 is `feat/phaseOne` (named by Hanzala).
- **Reason:** Hanzala asked for it; `main` does not exist yet. Handoff §3 says PRs go to `main` — Hanzala to confirm when `develop` is promoted to `main`.
- **Status:** proposed

## ADR-002 — One root `pyproject.toml` for backend + pipeline (2026-12-18)
- **Decision:** A single `pyproject.toml` at the repo root, managed with `uv`, holds deps and ruff/mypy/pytest config for `backend/` and `pipeline/`.
- **Reason:** The checks in CLAUDE.md/AGENTS.md run from the root (`ruff check . && mypy && pytest`). One env is enough until the two need different deps.
- **Status:** proposed

## ADR-003 — `signals_log` append-only trigger allows filling outcomes once (2026-12-19)
- **Decision:** A `BEFORE UPDATE OR DELETE` row trigger and a `BEFORE TRUNCATE` trigger on `signals_log` raise `signals_log is append-only`. The single exception: an UPDATE that changes nothing except setting a still-NULL `outcome_1m/3m/6m` to a value. Once set, an outcome is frozen too.
- **Reason:** §10 puts `outcome_1m/3m/6m` on `signals_log`, but outcomes are only known 1/3/6 months after the signal. A trigger that blocks every UPDATE would leave those columns unusable. The signal itself (entity, signal, score, rule_version, created_at) can never change. Alternative: move outcomes to a separate `signal_outcomes` table and block all UPDATEs — Hanzala to choose.
- **Status:** proposed

## ADR-004 — Schema details not fixed by handoff §10 (2026-12-19)
- **Decision:** (1) Natural composite primary keys for idempotent upserts: `prices_daily (ticker, date)`, `macro_series (series_id, period, release_date)` (a revision is a new row), `sector_scores` / `stock_scores (date, entity, rule_version)` (re-scoring under a new rule version keeps old rows). (2) `macro_series.period` is a `date` (first day of the period). (3) `doc_chunks.embedding` is `vector(1536)` (Azure OpenAI `text-embedding-3-small`). (4) `prices_daily` hypertable chunk = 1 year (~125k rows/year). (5) Migrations live in `backend/alembic/`, run with `uv run alembic -c backend/alembic.ini upgrade head`; URL from `DATABASE_URL`, with `postgresql://` mapped to the psycopg 3 driver.
- **Reason:** Not specified in the handoff; these are the smallest choices that keep loads idempotent and point-in-time queries simple.
- **Status:** proposed
