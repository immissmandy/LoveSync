# Entwicklung & Architektur

## Monorepo-Struktur

- `packages/shared` (`@lovesync/shared`): Gemeinsame Konfiguration, Zod-Schemas, Zeit-/Countdown-Helfer, Puzzle- & Live-Touch-Logik, DTOs, Socket.IO-Eventtypen, 365 Fragen (`./questions`) und Node-only Krypto-Helfer (`./crypto`).
- `apps/server` (`@lovesync/server`): Fastify 5 REST-API, Socket.IO 4 Echtzeitserver, Prisma ORM 6 + PostgreSQL 16, private Dateiuploads mit Magic-Byte-Prüfung.
- `apps/web` (`@lovesync/web`): React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Motion + Zustand + TanStack Query + IndexedDB + lokale `@fontsource`-Schriften + SVG-Art-Studio.
- `scripts/`: Entrypoint-, Backup- und Restore-Skripte sowie Icon-Generator.
- `tests/e2e/`: Playwright End-to-End-Tests mit zwei unabhängigen Browser-Kontexten.

## Voraussetzungen

- Node.js >= 22
- PostgreSQL 16 (z. B. über Docker)

## Lokales Setup

```bash
npm install
# PostgreSQL starten
docker run --name lovesync-pg -e POSTGRES_USER=lovesync -e POSTGRES_PASSWORD=devpass -e POSTGRES_DB=lovesync -p 5432:5432 -d postgres:16-alpine

export DATABASE_URL="postgresql://lovesync:devpass@localhost:5432/lovesync?schema=public"
npm run build -w @lovesync/shared
npm run db:generate -w @lovesync/server
npm run db:migrate -w @lovesync/server
npm run db:seed -w @lovesync/server

# Entwicklung (Server :3001 + Vite :5173 mit Proxy)
npm run dev
```

## Build, Typecheck & Tests

```bash
npm run build
npm run typecheck
npm run test
npm run test:e2e
```
