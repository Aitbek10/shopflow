#!/bin/sh
# ShopFlow API container entrypoint:
#   1. fail fast on invalid configuration (e.g. weak SECRET_KEY in production);
#   2. apply database migrations, retrying while PostgreSQL is still starting;
#   3. load initial data (first admin, optional demo catalog) - idempotent;
#   4. exec the container command (uvicorn by default).
set -e

MAX_ATTEMPTS="${DB_MIGRATION_ATTEMPTS:-10}"
RETRY_DELAY="${DB_MIGRATION_RETRY_DELAY:-3}"

log() {
    echo "[entrypoint] $*" >&2
}

log "Checking configuration..."
python -c "import app.core.config"

attempt=1
until alembic upgrade head; do
    if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then
        log "Database migrations failed after ${attempt} attempts, giving up."
        exit 1
    fi
    log "Migrations failed (attempt ${attempt}/${MAX_ATTEMPTS}), retrying in ${RETRY_DELAY}s..."
    attempt=$((attempt + 1))
    sleep "$RETRY_DELAY"
done
log "Database schema is up to date."

python -m app.initial_data

log "Starting: $*"
exec "$@"
