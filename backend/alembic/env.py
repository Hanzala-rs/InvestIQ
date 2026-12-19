import os

from alembic import context
from sqlalchemy import create_engine, pool

from app.models import Base


def database_url() -> str:
    # Tests pass a disposable database via config attributes so they never touch DATABASE_URL.
    url = context.config.attributes.get("url") or os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    # .env.example uses the plain libpq form; SQLAlchemy needs the psycopg 3 driver name.
    return url.replace("postgresql://", "postgresql+psycopg://", 1)


def include_name(name: str | None, type_: str, parent_names: object) -> bool:
    # TimescaleDB adds this index itself when prices_daily becomes a hypertable.
    return not (type_ == "index" and name == "prices_daily_date_idx")


def run_migrations_online() -> None:
    engine = create_engine(database_url(), poolclass=pool.NullPool)  # no pooled conn left open
    with engine.connect() as connection:
        context.configure(
            connection=connection, target_metadata=Base.metadata, include_name=include_name
        )
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
