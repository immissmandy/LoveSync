# LoveSync — Projektstatus

Stand: **2026-12-28**

## Abgeschlossen

- [x] Repository analysiert und Monorepo-Struktur bereinigt (`@lovesync/shared`, `@lovesync/server`, `@lovesync/web`)
- [x] `@lovesync/shared`: zentrale Konfiguration, browser-sichere Exports, Node-only `./crypto` (Rejection Sampling, SHA-256, Timing-Safe Matching), `./questions` (365 eindeutige DE/EN-Fragen & 36 Überraschungen), Zod-Schemas, Zeit-/Countdown-Helfer, Live-Touch- & Puzzle-Logik, typisierte DTOs & Socket.IO-Events
- [x] Prisma-Datenmodell (27 Modelle, Fremdschlüssel, Indizes, Kaskaden), initiale SQL-Migration (`apps/server/prisma/migrations/20261228000000_init/migration.sql`) & idempotentes Seed-Skript (`apps/server/prisma/seed.mjs`) gegen PostgreSQL 16 getestet
- [x] Fastify-5-Backend mit Security-Härtung (HttpOnly/SameSite/Secure Cookies, CSRF Double-Submit, Origin-Prüfung, Helmet CSP, Rate-Limiting, Pino-Log-Redaction, Magic-Byte-Uploads ohne SVG, private Dateiauslieferung mit Zeitkapsel-Schutz)
- [x] Socket.IO-4-Echtzeitserver (Presence, Typing, Read Receipts, server-autorisiertes Live Touch 5s inkl. Heartbeat/Stale-Sweep/Reset, High-Five 1,5s, Drawing mit sequenzierter DB-Persistenz/Undo/Clear-Confirm, Puzzle-Tile-Locking & Completion)
- [x] Designsystem (eigene Light- & Dark-Mode-Paletten, lokale `@fontsource`-Schriften Nunito / DM Sans / Caveat, Anti-Flash `theme-init.js`, Accessibility-Fokus & `prefers-reduced-motion`)
- [x] Lokales SVG-Art-Studio (5 anpassbare Maskottchen × 8 Accessoires, 8 Sticker, Cosmos/Envelope/SleepingCat/Ghost/Paw, 4 Puzzle-Artworks, interaktives Sterne-Glas)
- [x] PWA & iOS (Manifest, 5 echte generierte PNG-Icons inkl. Maskable & Apple Touch Icon, Service Worker ohne API-Caching, Offline-Fallback, Safe Areas, Safari-Installationsanleitung)
- [x] Alle Ansichten implementiert & funktional (Onboarding, Zuhause, Chat, Zusammen-Hub, Live Touch, Malen, High-Five, Puzzle, Tagesfrage, Date-Ideen, Zeitkapseln, Abendritual, Sterne-Glas, Erinnerungen inkl. Kalender, Unser Raum)
- [x] Deployment & Doku (`Dockerfile`, `docker-compose.yml` validiert, `Caddyfile`, `.env.example`, `scripts/backup.sh`, `scripts/restore.sh`, `README.md`, `DEVELOPMENT.md`, `SECURITY.md`, `DEPLOYMENT.md`, `docs/IOS_MANUAL_TEST.md`)

## Durchgeführte Verifikationen

- [x] `docker compose config -q` erfolgreich validiert
- [x] `npm run typecheck`, `npm run lint`, `npm run build` für alle 3 Workspaces erfolgreich
- [x] Unit-Tests `@lovesync/shared`: **13 / 13 bestanden**
- [x] Unit-Tests `@lovesync/web`: **3 / 3 bestanden** (inkl. DE/EN Key-Parität & Theme-Persistenz)
- [x] Integrationstests `@lovesync/server` gegen echtes PostgreSQL 16: **15-stufiger End-to-End-Suite-Test bestanden** (inkl. atomarer 2-Personen-Race-Sperre `[201, 409]`, CSRF, Cross-Room-Isolation, SVG-Upload-Sperre, Zeitkapsel- & Anhang-Sperre, Tagesfragen-Sperre, Live Touch 5s, High-Five, Drawing-Sync, Recovery-Code-Widerruf)
- [x] Playwright E2E mit **zwei unabhängigen Browser-Kontexten** auf **Chromium Mobile (Pixel 7)**: **bestanden (22,1 s)** inkl. Onboarding, Chat-Sync, Live Touch Abbruch + 5s-Erfolg, High-Five, Malen, Puzzle, Tagesfrage, Sterne-Glas, Dark/Light Mode + Reload-Persistenz & Mobile Navigation
- [x] Visuelle Prüfung der Mobile-Screenshots in Light & Dark Mode → 2 reale UI-Bugs entdeckt und behoben (`min-w-0` im Chat-Composer + Dark-Mode-Kontrastfarben der Aktivitätskacheln + Scroll-Reset bei Tab-Wechsel)

## Bekannte Einschränkungen / Offene Umgebungspunkte

- [ ] **Playwright WebKit (`webkit-iphone`)**: Konnte auf diesem CachyOS-Arch-Linux-Host nicht starten, weil das vorkompilierte Playwright-WebKit-Binary `libicudata.so.74` benötigt, die hier nicht installiert ist. Auf einem echten iPhone (Safari) oder Ubuntu-CI mit `npx playwright install-deps webkit` gegen `docs/IOS_MANUAL_TEST.md` nachtesten.
- [ ] **Keine Ende-zu-Ende-Verschlüsselung (E2EE)**: Daten sind über HTTPS und private Volumes geschützt, liegen aber entschlüsselt auf dem eigenen Server (siehe `SECURITY.md`).
- [ ] **In-Memory Live-State**: Aktive Live-Touch-/High-Five-Zeitfenster sind für Single-Instance-Self-Hosting ausgelegt (für Multi-Instance wäre ein Redis-Adapter erforderlich).
