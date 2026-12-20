#!/usr/bin/env bash
# Dump Postgres to $BACKUP_DIR/investiq-<UTC timestamp>.dump, keep $BACKUP_RETENTION_DAYS days,
# then copy it to S3-compatible storage when BACKUP_S3_BUCKET is set.
# pg_dump runs inside the postgres container so client and server versions always match.
# PG_EXEC overrides how we reach it (test_restore.sh uses `docker exec -i <container>`).
set -euo pipefail
cd "$(dirname "$0")"

: "${POSTGRES_USER:?}" "${POSTGRES_DB:?}"
BACKUP_DIR=${BACKUP_DIR:-/var/backups/investiq}
BACKUP_RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}
PG_EXEC=${PG_EXEC:-docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres}

mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/investiq-$(date -u +%Y%m%dT%H%M%SZ).dump"
# Custom format is already compressed (-Z 6), so no extra gzip step.
$PG_EXEC pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z 6 >"$file.part"
mv "$file.part" "$file" # only complete dumps get the final name
echo "backup: $file ($(wc -c <"$file") bytes)"

find "$BACKUP_DIR" -name 'investiq-*.dump' -mtime +"$BACKUP_RETENTION_DAYS" -delete

if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  # Uses AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY from the environment; endpoint for non-AWS (R2, B2, MinIO).
  aws s3 cp "$file" "s3://$BACKUP_S3_BUCKET/" ${BACKUP_S3_ENDPOINT:+--endpoint-url "$BACKUP_S3_ENDPOINT"}
  echo "backup: uploaded to s3://$BACKUP_S3_BUCKET/"
else
  echo "backup: BACKUP_S3_BUCKET not set, off-site upload skipped"
fi
