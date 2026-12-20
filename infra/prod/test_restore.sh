#!/usr/bin/env bash
# Local restore drill (P5.8 "restore from backup tested"). Needs Docker + uv. From repo root:
#   bash infra/prod/test_restore.sh
# Throwaway TimescaleDB container -> migrations -> marker row -> backup.sh -> drop DB ->
# restore.sh -> marker row and signals_log append-only trigger must both be back.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
name=investiq-restore-test-$$
port=${TEST_RESTORE_PORT:-55432}
export POSTGRES_USER=investiq POSTGRES_DB=investiq BACKUP_RETENTION_DAYS=1
export BACKUP_DIR="$(mktemp -d)" PG_EXEC="docker exec -i $name"
pw=restore-test-only
unset BACKUP_S3_BUCKET

cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$BACKUP_DIR"; }
trap cleanup EXIT

docker run -d --name "$name" -p "127.0.0.1:$port:5432" -e POSTGRES_USER=$POSTGRES_USER \
  -e POSTGRES_PASSWORD=$pw -e POSTGRES_DB=$POSTGRES_DB timescale/timescaledb-ha:pg16 >/dev/null
for _ in $(seq 60); do
  # ready = accepts a real query over TCP (the image restarts once during init)
  docker exec "$name" psql -h 127.0.0.1 -U $POSTGRES_USER -d $POSTGRES_DB -c 'SELECT 1' >/dev/null 2>&1 && break
  sleep 2
done
sql() { $PG_EXEC psql -v ON_ERROR_STOP=1 -tA -U $POSTGRES_USER -d "${2:-$POSTGRES_DB}" -c "$1"; }

(cd "$root" && DATABASE_URL="postgresql://$POSTGRES_USER:$pw@127.0.0.1:$port/$POSTGRES_DB" \
  uv run alembic -c backend/alembic.ini upgrade head)

marker="restore-marker-$$"
sql "INSERT INTO signals_log (entity, signal, score, rule_version) VALUES ('$marker', 'test', 50, 'v1')" >/dev/null

bash "$root/infra/prod/backup.sh"
dump=$(ls "$BACKUP_DIR"/investiq-*.dump)

sql "DROP DATABASE $POSTGRES_DB WITH (FORCE)" postgres >/dev/null
sql "CREATE DATABASE $POSTGRES_DB" postgres >/dev/null
[ "$(sql "SELECT to_regclass('signals_log') IS NULL")" = t ] || { echo "FAIL: DB not empty"; exit 1; }

bash "$root/infra/prod/restore.sh" "$dump"

[ "$(sql "SELECT count(*) FROM signals_log WHERE entity = '$marker'")" = 1 ] ||
  { echo "FAIL: marker row missing"; exit 1; }
echo "ok: marker row restored"
if sql "UPDATE signals_log SET score = 0 WHERE entity = '$marker'" >/dev/null 2>&1; then
  echo "FAIL: signals_log accepted an UPDATE after restore"; exit 1
fi
echo "ok: signals_log UPDATE blocked: $(sql "SELECT string_agg(tgname, ',' ORDER BY tgname) FROM pg_trigger WHERE tgrelid = 'signals_log'::regclass AND NOT tgisinternal")"
echo "ok: alembic version $(sql 'SELECT version_num FROM alembic_version')"
echo "ok: hypertables $(sql 'SELECT string_agg(hypertable_name, $$,$$) FROM timescaledb_information.hypertables')"
echo "PASS: restore from backup tested"
