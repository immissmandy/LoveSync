#!/usr/bin/env sh
set -eu

cd /app/apps/server
echo "[LoveSync] Applying database migrations..."
npx prisma migrate deploy

echo "[LoveSync] Seeding daily questions (idempotent)..."
node prisma/seed.mjs || echo "[LoveSync] Seed skipped or already applied."

echo "[LoveSync] Starting server..."
exec node dist/index.js
