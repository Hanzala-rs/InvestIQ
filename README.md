# InvestIQ

**Economy → sector → stock scores for the Pakistan Stock Exchange, with a plain explanation of why.**

Built by **Sameer and Hanzala**.

> Educational information, not investment advice.

## What it does

InvestIQ is a web app for Pakistani retail investors. It will combine economic data, investor flows, commodity prices and market data into a score for each PSX sector and stock, and explain every score in English and Roman Urdu.

- **Repeatable scores:** rules and weights come from versioned config. AI only explains a score; it never creates or changes one.
- **No hindsight:** scoring and backtests only use data already published on the scoring date.
- **Open track record:** the signal history is append-only, so losing signals stay visible.

## Status

Early development (Phase 1, data foundation). The database schema, instrument loader, API health check and a placeholder home page exist. Scoring, real data pages and AI explanations are not built yet. See [docs/TASKS.md](docs/TASKS.md).

## Tech stack

| Part | Built with |
|---|---|
| Web | Next.js, TypeScript, Tailwind CSS |
| API | FastAPI, SQLAlchemy, Alembic (Python 3.12) |
| Data | PostgreSQL 16, TimescaleDB, pgvector, Redis, MinIO, Prefect |

## Run it locally

You need Docker, [uv](https://docs.astral.sh/uv/), Node.js 22 and pnpm.

```bash
cp .env.example .env        # then change the passwords, including the one in DATABASE_URL
docker compose -f infra/docker-compose.yml --env-file .env up -d --wait
uv sync
uv run --env-file .env alembic -c backend/alembic.ini upgrade head
uv run --with uvicorn uvicorn app.main:app --app-dir backend   # http://localhost:8000/health
```

In a second terminal:

```bash
cd web
pnpm install
pnpm dev                    # http://localhost:3000
```

## Checks

```bash
uv run ruff check . && uv run mypy && uv run pytest
cd web && pnpm lint && pnpm typecheck && pnpm test
```

## Project layout

| Folder | Contents |
|---|---|
| `backend/` | API, database models and migrations |
| `pipeline/` | Data loading |
| `web/` | Web app |
| `infra/` | Docker Compose services |
| `docs/` | Plan, tasks, decisions and reviews |

Start with [docs/handoff.md](docs/handoff.md) for the full plan and working rules.
