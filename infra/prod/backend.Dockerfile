# FastAPI image. Build from repo root: docker build -f infra/prod/backend.Dockerfile .
FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/app/.venv \
    PATH=/app/.venv/bin:$PATH PYTHONPATH=/app/backend PYTHONUNBUFFERED=1

WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# api/simulate.py imports pipeline (ADR-019), so both trees ship.
COPY backend ./backend
COPY pipeline ./pipeline
COPY infra/prod/entrypoint.sh /entrypoint.sh

RUN useradd --system --uid 10001 app && chmod +x /entrypoint.sh
USER app

EXPOSE 8000
ENTRYPOINT ["/entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
