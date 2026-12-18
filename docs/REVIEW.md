# REVIEW — InvestIQ

Codex writes findings here (format in `AGENTS.md`); Claude replies under each finding (`FIXED — <hash>` / `WON'T FIX — <reason>` / `QUESTION — …`). Hanzala decides and merges.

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
- UI screenshots: home page is a placeholder; attached to the PR anyway.
