# REVIEW — InvestIQ

Codex writes findings here (format in `AGENTS.md`); Claude replies under each finding (`FIXED — <hash>` / `WON'T FIX — <reason>` / `QUESTION — …`). Hanzala decides and merges.

---

## PR #TBD — P1.3 (part 1) Instrument + sector master loader — READY FOR REVIEW
Branch: `feat/p1-instruments` → `develop` (fresh from `develop` @ `fcdd5aa`). P1.3 stays `in-progress`: no real PSX listing yet (see gaps).

**What to review**
- `pipeline/reference/instruments.py`: `ListedInstrument` (ticker `[A-Z0-9]{1,16}`, trimmed name/sector), `read_listing_csv` (HTML-unescape, keeps PSX uppercase sector names), `validate` (rejects empty list + duplicate tickers), `apply_shariah` (KMI All Share set decides `is_shariah`; returns unknown tickers), `load_instruments` (idempotent upsert; new sectors get `rule_group='unmapped'`; missing tickers → `listed=false`, first `delisted_at` kept, never deleted; one `ingestion_runs` row per run: ok / warning / failed + rollback).
- No HTTP code: PSX DPS terms forbid automated retrieval without written permission (ADR-006).
- Tests: `pipeline/tests/test_instruments.py` (no DB); `pipeline/tests/test_instruments_db.py` (idempotency, delist/relist, warning, failed run) — **skipped** until the PR #2 P0 fix (`fix/p1-db-test-isolation`) merges, because they need `env.py` to accept `cfg.attributes["url"]`. Ran 4/4 green locally with that patch applied.
- `pyproject.toml`: `pipeline` added to mypy (strict), pytest and ruff paths.

**How to test**
`uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest` → 19 passed, 6 skipped.

**Known gaps**
- "All PSX tickers mapped" not met: needs a licensed/permitted listing (question for Hanzala in SESSION_LOG).
- `is_shariah` has no history (today's value only). Backtests must not filter on it until it's point-in-time — revisit with the `in_kmi30` question before P2.5.
- The CSV's `is_shariah` column is overridden by the KMI All Share list (redundant input column).
- After the P0 fix merges: remove the `skip` in `test_instruments_db.py`.

---

## PR #TBD — P1.2 DB schema + Alembic — READY FOR REVIEW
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
```
uv sync && uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest
docker compose -f infra/docker-compose.yml --env-file .env.example up -d --wait postgres
DATABASE_URL=postgresql://investiq:change-me@localhost:5432/investiq uv run pytest -m db -v
```

**Known gaps**
- `users`, `profiles`, `watchlists`, `alerts` not created yet: they depend on the Auth.js schema chosen in P3.2 and are added there.
- The migration is hand-written; the db test runs `alembic check` after upgrade, so any drift from the models fails CI.
- Size: ~680 changed lines excluding `uv.lock`, over the ~400 target; the initial migration can't be split without leaving the schema half-built.
- Merge note: `docs/DECISIONS.md` and `docs/REVIEW.md` are also edited on `feat/p1-review-fixes`; whichever merges second needs a trivial conflict resolution (keep both sections).

---

## PR #TBD — P1.1 Monorepo scaffold — READY FOR REVIEW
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
