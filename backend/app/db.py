"""Database session for API requests. DATABASE_URL comes from the environment (.env.example)."""

import os
from collections.abc import Iterator
from functools import cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session


@cache
def engine() -> Engine:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return create_engine(
        url.replace("postgresql://", "postgresql+psycopg://", 1), pool_pre_ping=True
    )


def get_session() -> Iterator[Session]:
    """FastAPI dependency: one read session per request; tests override it."""
    with Session(engine()) as session:
        yield session
