# InvestIQ production deploy (P5.8, ADR-020)

One VPS, Docker Compose, Caddy for HTTPS. Services: `postgres` (TimescaleDB + pgvector), `redis`,
`api` (FastAPI), `web` (Next.js standalone), `caddy` (only public ports, 80/443), `grafana`
(localhost only). No Mailpit, MinIO or Prefect in prod yet.

## 1. VPS setup (Ubuntu 24.04, ≥ 2 vCPU / 4 GB RAM)

```bash
curl -fsSL https://get.docker.com | sh          # Docker Engine + compose plugin
sudo ufw default deny incoming && sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443
sudo ufw enable
git clone <repo> /opt/investiq && cd /opt/investiq
cp infra/prod/.env.prod.example infra/prod/.env.prod && chmod 600 infra/prod/.env.prod
# fill in SITE_DOMAIN, POSTGRES_PASSWORD, AUTH_SECRET, EMAIL_*, GRAFANA_ADMIN_PASSWORD, ...
```

Note: Docker publishes ports past ufw. Only Caddy publishes ports (Grafana is bound to 127.0.0.1).

Point the DNS A record for `SITE_DOMAIN` at the VPS **before** first start. Caddy gets the certificate itself.

## 2. Start / update

```bash
docker compose -f infra/prod/docker-compose.prod.yml --env-file infra/prod/.env.prod up -d --build
docker compose -f infra/prod/docker-compose.prod.yml --env-file infra/prod/.env.prod ps   # all healthy
```

The `api` container runs `alembic upgrade head` on every start (`entrypoint.sh`) before uvicorn.
Routing: `/api/auth/*` goes to web (Auth.js), all other `/api/*` goes to api, and everything else goes to web.

## 3. Backups (cron)

`backup.sh` runs `pg_dump -Fc` inside the postgres container and writes
`$BACKUP_DIR/investiq-<UTC>.dump`. It keeps `BACKUP_RETENTION_DAYS` days, then uploads to S3-compatible
storage if `BACKUP_S3_BUCKET` is set (needs the `aws` CLI on the host). Without a bucket it skips the upload, so backups stay on the VPS only. Set a bucket.

```cron
# /etc/cron.d/investiq — 21:00 UTC = 02:00 Asia/Karachi
0 21 * * * root cd /opt/investiq/infra/prod && set -a && . ./.env.prod && set +a && ./backup.sh >> /var/log/investiq-backup.log 2>&1
```

## 4. Restore

```bash
cd /opt/investiq/infra/prod && set -a && . ./.env.prod && set +a
C="docker compose -f docker-compose.prod.yml --env-file .env.prod"
$C stop api web
$C exec -T postgres psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE $POSTGRES_DB WITH (FORCE)" -c "CREATE DATABASE $POSTGRES_DB"
./restore.sh /var/backups/investiq/investiq-<stamp>.dump
$C start api web
```

`restore.sh` wraps `pg_restore` in `timescaledb_pre_restore()` / `timescaledb_post_restore()`.

**Tested locally:** `bash infra/prod/test_restore.sh` starts a throwaway TimescaleDB container and runs the
migrations. It inserts a marker row, then backs up, drops the DB and restores. It passes only if the marker row is back and the
`signals_log` append-only triggers still block UPDATE. Run it before any change to these scripts. The
`pg_dump: warning: circular foreign-key constraints ... continuous_agg` line is TimescaleDB's own
catalog and is harmless for a full dump.

## 5. Grafana

`ssh -L 3000:localhost:3000 <vps>`, then open http://localhost:3000 (admin / `GRAFANA_ADMIN_PASSWORD`).
It comes provisioned with the Postgres datasource and an "InvestIQ pipeline health" dashboard (days since the last price row, signals per day).
Shortcut: the API has no `/metrics` yet, so there are no latency or error panels. Add
`prometheus-fastapi-instrumentator` plus a Prometheus service when they are needed.

## 6. Sentry

`SENTRY_DSN` is in `.env.prod.example`, but **the code does not read it yet**. Next step (needs code
changes in `backend/app` and `web/`, outside this infra PR):
- api: add `sentry-sdk[fastapi]` and call `sentry_sdk.init(dsn=os.environ.get("SENTRY_DSN"))` in `app/main.py`
  (a no-op when it is unset).
- web: `pnpm add @sentry/nextjs` and `npx @sentry/wizard -i nextjs`, using `SENTRY_DSN`.

## Open items (Hanzala)

Domain name, VPS, a Sentry project (DSN), an S3/R2 bucket plus keys for off-site backups, and a production SMTP server.
