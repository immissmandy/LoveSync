#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
key="${LOVESYNC_BACKUP_KEY:-$HOME/.config/lovesync/backup.key}"
dest="${BACKUP_DIR:-$HOME/.local/share/lovesync/backups}"
mkdir -p "$dest" "$(dirname "$key")"
if [[ ! -e "$key" ]]; then
  ( set -C; openssl rand -base64 48 > "$key" )
fi
test -s "$key"
encrypt() {
  gpg --batch --pinentry-mode loopback --passphrase-file "$key" --symmetric --cipher-algo AES256 --output "$1"
}
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
stage="$(mktemp -d "$dest/.partial-XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' | gzip | encrypt "$stage/db.sql.gz.gpg"
docker compose exec -T app tar -czf - -C /app uploads | encrypt "$stage/uploads.tar.gz.gpg"
mv -T "$stage" "$dest/$stamp"
