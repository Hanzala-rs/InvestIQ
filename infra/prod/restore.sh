#!/usr/bin/env bash
# Restore a backup.sh dump into a FRESH, EMPTY database: ./restore.sh <file.dump>
# Stop api/web first so nothing writes during the restore. Same PG_EXEC override as backup.sh.
set -euo pipefail
cd "$(dirname "$0")"

file=${1:?usage: restore.sh <file.dump>}
: "${POSTGRES_USER:?}" "${POSTGRES_DB:?}"
PG_EXEC=${PG_EXEC:-docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres}
psql_db() { $PG_EXEC psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"; }

# TimescaleDB needs pre/post restore hooks around pg_restore (hypertable catalog).
psql_db -c "CREATE EXTENSION IF NOT EXISTS timescaledb" -c "SELECT timescaledb_pre_restore()" >/dev/null
$PG_EXEC pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error <"$file" ||
  { psql_db -c "SELECT timescaledb_post_restore()" >/dev/null; exit 1; }
psql_db -c "SELECT timescaledb_post_restore()" >/dev/null
echo "restore: $file -> $POSTGRES_DB done"
