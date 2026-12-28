#!/usr/bin/env bash
set -euo pipefail

# LoveSync Restore Script
# Usage: ./scripts/restore.sh backups/lovesync-db-XXXX.sql.gz backups/lovesync-uploads-XXXX.tar.gz

DB_DUMP="${1:?Provide path to db .sql.gz dump}"
UPLOADS_TAR="${2:-}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"

echo "[restore] Restoring database from $DB_DUMP ..."
gunzip -c "$DB_DUMP" | docker compose -f "$COMPOSE_FILE" exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

if [[ -n "$UPLOADS_TAR" ]]; then
  echo "[restore] Restoring private uploads from $UPLOADS_TAR ..."
  docker compose -f "$COMPOSE_FILE" exec -T app \
    sh -c 'rm -rf /app/uploads/* && tar -xzf - -C /app' < "$UPLOADS_TAR"
fi

echo "[restore] Restore complete."
