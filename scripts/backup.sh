#!/usr/bin/env bash
set -euo pipefail

# LoveSync Backup Script (PostgreSQL dump + private uploads archive)
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"

mkdir -p "$BACKUP_DIR"

echo "[backup] Dumping PostgreSQL database..."
docker compose -f "$COMPOSE_FILE" exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  | gzip -9 > "$BACKUP_DIR/lovesync-db-${TIMESTAMP}.sql.gz"

echo "[backup] Archiving private uploads..."
docker compose -f "$COMPOSE_FILE" exec -T app \
  tar -czf - -C /app uploads > "$BACKUP_DIR/lovesync-uploads-${TIMESTAMP}.tar.gz"

chmod 600 "$BACKUP_DIR/lovesync-db-${TIMESTAMP}.sql.gz" "$BACKUP_DIR/lovesync-uploads-${TIMESTAMP}.tar.gz"
echo "[backup] Done:"
ls -lh "$BACKUP_DIR/lovesync-db-${TIMESTAMP}.sql.gz" "$BACKUP_DIR/lovesync-uploads-${TIMESTAMP}.tar.gz"
