#!/bin/sh
# Bring the schema up to date, then hand over to the server (CMD).
set -e
alembic -c /app/backend/alembic.ini upgrade head
exec "$@"
