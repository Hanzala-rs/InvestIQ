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
