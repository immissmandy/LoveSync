# LoveSync — Vollständige Projekt- und Technikdokumentation

**Stand:** 28. Dezember 2026  
**Projektname:** LoveSync — *Our little world* (zentral konfigurierbar über Umgebungsvariablen)  
**Ziel:** Eine private, selbstständig hostbare Progressive Web App (PWA) für zwei Menschen in einer Fernbeziehung – ohne Registrierung, ohne E-Mail-Adressen, ohne Passwörter, ohne Werbung, ohne Tracking und ohne Push-Benachrichtigungen.

---

## 1. Inhaltsverzeichnis

1. [Produktüberblick & Architektur](#2-produktüberblick--architektur)
2. [Monorepo-Struktur](#3-monorepo-struktur)
3. [Datenmodell (PostgreSQL + Prisma)](#4-datenmodell-postgresql--prisma)
4. [Wie Authentifizierung, Sitzungen & Sicherheit funktionieren](#5-wie-authentifizierung-sitzungen--sicherheit-funktionieren)
5. [Alle implementierten Funktionen im Detail](#6-alle-implementierten-funktionen-im-detail)
6. [Echtzeit-Architektur (Socket.IO)](#7-echtzeit-architektur-socketio)
7. [Designsystem, Illustrationen & Anti-Slop-Redesign](#8-designsystem-illustrationen--anti-slop-redesign)
8. [PWA, iOS & Offline-Verhalten](#9-pwa-ios--offline-verhalten)
9. [Lokales Ausführen & Deployment](#10-lokales-ausführen--deployment)
10. [Tests, Verifikation & gefundene Fehler](#11-tests-verifikation--gefundene-fehler)
11. [Bekannte Einschränkungen](#12-bekannte-einschränkungen)
12. [Verzeichnis wichtiger Dateien](#13-verzeichnis-wichtiger-dateien)

---

## 2. Produktüberblick & Architektur

LoveSync verbindet Kommunikation, Rituale, gemeinsame Erinnerungen und kooperative Echtzeit-Minispiele in einer einheitlich betriebenen Web-Anwendung:

```text
Browser (Person A / B, iOS PWA / Desktop)
   │  HTTPS / HTTP + HttpOnly Cookie (ls_session) + CSRF Header (X-CSRF-Token)
   ▼
Caddy 2 Reverse Proxy (automatisches HTTPS in Produktion, Gzip/Zstd, Security-Header)
   │
   ▼
LoveSync Node.js Server (Fastify 5 + Socket.IO 4, Port 3001 intern)
   ├── Statische Auslieferung des gebauten Frontends (apps/web/dist, SPA-Fallback)
   ├── REST-API (/api/*, Zod-validiert, strikt raumisoliert, Cache-Control: no-store)
   ├── Private Dateiauslieferung (/api/attachments/:id, Magic-Byte-geprüft)
   ├── Socket.IO Echtzeithub (/socket.io, authentifiziert über HttpOnly-Cookie)
   ├── PostgreSQL 16 (Prisma ORM 6, 27 normalisierte Modelle, Migrationen, Seed)
   └── Privates Datei-Volume (/app/uploads, außerhalb des Web-Roots)
```

### Technologie-Stack

| Schicht | Technologien |
| --- | --- |
| **Shared Package** | TypeScript 5.9, Zod 4, Node `crypto` (getrennter `./crypto`-Export) |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS 4, Motion 12, Lucide Icons, Zustand 5, TanStack Query 5, Socket.IO Client 4, IndexedDB (`idb`), lokale `@fontsource`-Schriften (`Nunito`, `DM Sans`, `Caveat`) |
| **Backend** | Node.js >= 22, Fastify 5 (`cookie`, `cors`, `helmet`, `multipart`, `rate-limit`, `static`), Socket.IO 4, Pino (Redaction), Prisma ORM 6, PostgreSQL 16 |
| **Infrastruktur** | Docker (Multi-Stage-Build, Non-Root-User `lovesync`), Docker Compose, Caddy 2, Bash-Skripte für Backup & Restore |
| **Qualitätssicherung** | Vitest (Unit- & Integrationstests), Playwright (`chromium-mobile` Pixel 7), WebKit-Konfiguration für iPhone |

---

## 3. Monorepo-Struktur

```text
lovesync/
├── packages/
│   └── shared/                 # @lovesync/shared (gemeinsame Logik, Schemas, Typen)
│       ├── src/
│       │   ├── config.ts       # Zentrale App-Konfiguration & Konstanten (Touch, High-Five, Farben, Maskottchen ...)
│       │   ├── codes-shared.ts # Browser-sichere Code-Formatierung & Validierung
│       │   ├── crypto.ts       # Node-only CSPRNG (Rejection Sampling), SHA-256, Timing-Safe Vergleich
│       │   ├── schemas.ts      # Vollständige Zod-v4-Schemas für alle API- und Socket-Payloads
│       │   ├── time.ts         # Zeitzonen-Datumsschlüssel, Beziehungsdauer, Wiedersehens-Countdown
│       │   ├── touch.ts        # Normalisierte Distanz, Toleranz, Stale-Prüfung, 5s-Progress
│       │   ├── puzzle.ts       # Shuffle, Fortschritt, Lösungsprüfung, konfliktfreies Tauschen
│       │   ├── types.ts        # REST-DTOs & typisierte Socket.IO-Eventmaps
│       │   ├── questions.ts    # 365 eindeutige DE/EN-Tagesfragen & 36 Überraschungen
│       │   └── index.ts        # Browser-sicherer Barrel-Export (ohne node:crypto)
│       └── test/shared.test.ts # 13 Unit-Tests
│
├── apps/
│   ├── server/                 # @lovesync/server (Fastify API + Socket.IO + Prisma)
│   │   ├── prisma/
│   │   │   ├── schema.prisma   # 27 Modelle mit Indizes, Unique-Constraints & Kaskaden
│   │   │   ├── migrations/     # Initiale PostgreSQL-Migration (20261228000000_init)
│   │   │   └── seed.mjs        # Idempotentes Seeding der 365 Tagesfragen (ohne tsx-Runtime)
│   │   ├── src/
│   │   │   ├── env.ts          # Typisierte Umgebungsvariablen
│   │   │   ├── db.ts           # PrismaClient-Singleton & Readiness-Check
│   │   │   ├── errors.ts       # Einheitliches AppError- & Fehlerhandling (keine Stacktraces)
│   │   │   ├── auth.ts         # Cookies, CSRF Double-Submit, Origin-Check, Sitzungsauflösung
│   │   │   ├── uploads.ts      # Magic-Byte-Erkennung & sichere private Dateiverwaltung
│   │   │   ├── mappers.ts      # DB -> DTO Mapping inkl. Zeitkapsel- & Tagesfragen-Sperre
│   │   │   ├── stars.ts        # Transaktionssichere Vergabe von MemoryStar + Memory
│   │   │   ├── realtime.ts     # Socket.IO-Hub (Live Touch, High-Five, Drawing, Puzzle, Chat)
│   │   │   ├── app.ts          # Fastify-App-Factory (Helmet CSP, CORS, Rate Limit, Static SPA)
│   │   │   ├── index.ts        # Server-Start & Graceful Shutdown
│   │   │   └── routes/
│   │   │       ├── system.ts   # /api/health, /api/ready, /api/config, /api/csrf, /api/bootstrap
│   │   │       ├── auth.ts     # Raum erstellen/beitreten, Invite, Recovery, Profil, Export, Löschen
│   │   │       ├── chat.ts     # Nachrichten, Reaktionen, Read Receipts, private Anhänge
│   │   │       └── features.ts # Herzen, Stimmungen, Malen, Puzzle, Frage, Dates, Kapseln, Ritual, Sterne, Album
│   │   └── test/api.test.ts    # End-to-End-Integrationstest gegen echtes PostgreSQL 16
│   │
│   └── web/                    # @lovesync/web (React 19 PWA)
│       ├── public/
│       │   ├── theme-init.js   # Synchrones Anti-Flash-Theme-Skript (CSP-konform)
│       │   ├── manifest.webmanifest
│       │   ├── sw.js           # Service Worker (cached nur statische Shell, niemals /api/*)
│       │   ├── offline.html    # Liebevolle Offline-Fallback-Seite
│       │   └── icon*.png / icon.svg / apple-touch-icon.png
│       ├── src/
│       │   ├── styles/tokens.css     # Light-/Dark-Tokens, Papiertexturen, Washi-Tape, Folio-Klassen
│       │   ├── lib/            # api.ts, socket.ts, store.ts, offlineDb.ts, i18n.ts (DE/EN)
│       │   ├── art/            # Mascot, Stickers, ActivityArt, Illustrations, PuzzleArt, StarJar
│       │   ├── components/     # AppNavigation, ScratchCard, Ui (Sheets, Dialoge, Toasts, HeartBurst), ErrorBoundary
│       │   ├── views/          # 15 vollständige Ansichten (Onboarding, Home, Chat, Zusammen, Live Touch, Malen, High-Five, Puzzle, Tagesfrage, Dates, Zeitkapseln, Abendritual, Sterne-Glas, Album, Unser Raum)
│       │   ├── App.tsx
│       │   └── main.tsx
│       └── test/web.test.ts    # 3 Unit-Tests (i18n-Parität, Theme- & Reduced-Motion-Persistenz)
│
├── scripts/
│   ├── docker-entrypoint.sh    # Migration -> idempotentes Seed -> Serverstart
│   ├── generate-icons.mjs      # Erzeugt echte PNG-PWA-Icons aus icon.svg via Chromium
│   ├── backup.sh               # PostgreSQL-Dump + Uploads-Archiv (0600)
│   └── restore.sh              # Wiederherstellung von Datenbank und Uploads
├── tests/e2e/lovesync.spec.ts  # Playwright-E2E-Test mit zwei unabhängigen Browser-Kontexten
├── docs/IOS_MANUAL_TEST.md     # Checkliste für reale iPhones (Safari / Home-Bildschirm)
├── Dockerfile                  # Hardened Multi-Stage-Build (Non-Root-User)
├── docker-compose.yml          # postgres + app + caddy
├── Caddyfile                   # Reverse Proxy, Kompression, Security-Header, Auto-HTTPS
├── .env.example                # Konfigurationsvorlage ohne Secrets
├── .dockerignore
├── .gitignore
├── README.md
├── DEVELOPMENT.md
├── SECURITY.md
├── DEPLOYMENT.md
├── PROJECT_STATUS.md
└── DOKUMENTATION.md            # Diese Datei
```

---

## 4. Datenmodell (PostgreSQL + Prisma)

Das Schema ([apps/server/prisma/schema.prisma](apps/server/prisma/schema.prisma)) umfasst **27 Modelle**:

- **Raum & Identität:** `Room`, `RoomSettings`, `Participant`, `ParticipantSettings`, `Session`, `Invitation`, `RecoveryCredential`
- **Kommunikation & Gefühle:** `Message`, `MessageReaction`, `Attachment`, `HeartSignal`, `Mood`
- **Kreative Bereiche & Spiele:** `Drawing`, `DrawingOperation`, `GameSession`, `GameCompletion`
- **Rituale & Alltag:** `DailyQuestion`, `DailyAnswer`, `DateIdea`, `DateVote`, `TimeCapsule`, `EveningRitual`, `EveningContribution`, `ReunionCountdown`, `DailySurprise`
- **Erinnerungen:** `Memory`, `MemoryStar`

Wichtige Integritätsregeln:
- `@@unique([roomId, role])` auf `Participant` verhindert strukturell doppelte Rollen.
- `Message.id` ist eine vom Client generierte UUID (Idempotenz gegen doppelte Nachrichten bei schlechter Verbindung / Reconnect).
- `DrawingOperation` hat sowohl eine eindeutige `opId` als auch `@@unique([drawingId, seq])` für konfliktfreie Reihenfolge.
- `onDelete: Cascade` am `Room` räumt beim Löschen alle verknüpften Zeilen atomar ab; zusätzlich löscht `DELETE /api/room` alle zugehörigen Dateien auf der Festplatte.

---

## 5. Wie Authentifizierung, Sitzungen & Sicherheit funktionieren

1. **Keine klassischen Konten:** Es gibt weder Registrierung noch E-Mail-Adressen oder Passwörter.
2. **Raum erstellen (`POST /api/rooms`):**
   - Erzeugt einen kryptografisch zufälligen 10-stelligen Einladungscode aus einem verwechslungsfreien Alphabet (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`, per Rejection Sampling ohne Modulo-Bias).
   - Nur der SHA-256-Hash wird in `Invitation.codeHash` gespeichert.
   - Erzeugt **6 einmalige 16-stellige Wiederherstellungscodes** (SHA-256-gehasht in `RecoveryCredential`).
   - Stellt ein zufälliges 256-Bit-Sitzungstoken aus, speichert ausschließlich den Hash in `Session.tokenHash` und sendet es im Cookie `ls_session` (`HttpOnly`, `SameSite=Lax`, `Secure` bei `COOKIE_SECURE=true`).
3. **Atomarer Raumbeitritt (`POST /api/rooms/join`):**
   - Läuft in einer PostgreSQL-Transaktion mit `SELECT id, status FROM "Room" WHERE id = $1 FOR UPDATE`.
   - Prüft Einladungscode (gültig, unbenutzt, nicht abgelaufen, nicht widerrufen), Raumstatus (`OPEN`) und Teilnehmerzahl (`< 2`).
   - Markiert den Code atomar als eingelöst, widerruft alle übrigen offenen Codes, setzt den Raum auf `FULL` und legt die zweite Person an.
   - Gleichzeitige Beitrittsversuche (Race-Condition zwischen Person B und Person C) werden sauber serialisiert: einer erhält `201`, der zweite `409 ROOM_FULL`.
4. **Gerätewechsel / Wiederherstellung (`POST /api/auth/recover`):**
   - Vergleicht den eingegebenen Code gehasht & timing-sicher.
   - Verbraucht den Code einmalig, **widerruft alle alten Sitzungen** der Person, trennt aktive WebSockets und stellt eine neue Sitzung aus.
5. **CSRF & Origin-Schutz:**
   - Double-Submit-Pattern (`ls_csrf`-Cookie + `X-CSRF-Token`-Header) auf allen zustandsverändernden HTTP-Anfragen.
   - Strikte `Origin`-Prüfung sowohl für HTTP-Mutationen als auch für Socket.IO-Handshakes.
6. **CSP, Header & Logging:**
   - Helmet setzt `Content-Security-Policy` mit `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`.
   - `upgrade-insecure-requests` und `HSTS` werden **automatisch nur bei `COOKIE_SECURE=true` (HTTPS)** aktiviert, damit lokales Testen unter `http://localhost:8090` reibungslos funktioniert.
   - `Cache-Control: no-store` für private API-Antworten.
   - Pino-Logs entfernen automatisch `cookie`, `authorization`, `x-csrf-token`, `code`, `recoveryCode`, `text`, `message` und `answer`.
7. **Sichere private Dateiuploads:**
   - Nur PNG, JPEG, WebP und GIF – erkannt über **Magic Bytes** (SVG wird abgewiesen, um Stored XSS auszuschließen).
   - Gespeichert unter zufälligen UUID-Namen mit Mode `0600` außerhalb des statischen Web-Roots.
   - Auslieferung ausschließlich über `GET /api/attachments/:id` nach Sitzungs- und Raumprüfung (`X-Content-Type-Options: nosniff`). Ist die Datei mit einer noch verschlossenen Zeitkapsel verknüpft, antwortet der Server mit `403 CAPSULE_LOCKED`.

---

## 6. Alle implementierten Funktionen im Detail

### Onboarding
- Willkommensszene mit Kosmos-Illustration und zwei aufeinander zutreibenden Katzen-Maskottchen.
- Zwei Einstiege (*Unseren Raum erstellen*, *Einem Raum beitreten*) plus *Gerät wiederherstellen*.
- Einladungscode kopieren, Einladungslink kopieren (`/join?code=...`), native Teilen-Funktion (`navigator.share`) und Code erneuern.
- Einmalige Anzeige der 6 Wiederherstellungscodes mit verständlichem Hinweis zu Datenverlust.

### Gemeinsames Zuhause (`HomeView`)
- Beide Maskottchen, Namen, Raumname, Live-Online-Status (ohne traurige/manipulative Offline-Texte), Beziehungsdauer, Live-Wiedersehens-Countdown, Stimmungslichter mit Reaktionsmöglichkeit, Vorschau der letzten Nachrichten, kompaktes Sterne-Glas, Tagesfrage-Teaser, **großer Herz-Button** (live animiert oder offline gespeichert bis zum nächsten Öffnen), **tägliche Rubbelkarte** (echtes Canvas-Freirubbeln + barrierefreier Aufdecken-Button + eigene Überraschung hinterlassen) und illustrierte Schnellzugriffe.

### Privater Echtzeit-Chat (`ChatView`)
- Textnachrichten, Emoji-Leiste, **8 eigene SVG-Sticker**, private Bildnachrichten, Emoji-Reaktionen, Antworten, Bearbeiten & Soft-Delete eigener Nachrichten, Zeitstempel, Gelesen-Haken, Tippindikator, Online-Status, Cursor-Pagination nach oben.
- Lokale Entwürfe und **Offline-Warteschlange in IndexedDB** (`lovesync-local`): Bei Verbindungsverlust werden Nachrichten zwischengespeichert und beim Reconnect dank clientseitiger UUID idempotent nachgesendet.

### Live Touch (`LiveTouchView`)
- Proportional quadratische Fläche (Nachthimmel oder Papier) für identische normalisierte Koordinaten (`0..1`) auf unterschiedlichen Bildschirmgrößen.
- Pointer Events mit `setPointerCapture`, `pointercancel`-Behandlung, gedrosselten Move-Events (`45 ms`) und Heartbeat (`350 ms`).
- **Serverseitige Validierung:** Ein 100-ms-Server-Timer prüft beide aktiven Berührungspunkte auf Aktualität (`TOUCH_STALE_MS = 1400 ms`) und Abstand (`TOUCH_TOLERANCE = 0.095`). Bei Loslassen, Disconnect oder Abdriften wird der Countdown sofort zurückgesetzt (`touch:reset`).
- Nach vollen **5 Sekunden** erzeugt der Server transaktionssicher einen `MemoryStar` + `Memory` und löst `touch:success` mit Herzanimation aus.
- Tastaturalternative (*Mitte gedrückt halten*) für Barrierefreiheit.

### Gemeinsames Malen (`DrawingView`)
- Mehrere Zeichenblätter, 4 Hintergründe (`paper`, `night`, `dots`, `grid`), persönliche & freie Farbwahl, Pinselgrößen, Radiergummi, **5 Stempel** (`heart`, `star`, `flower`, `moon`, `paw`).
- Jede Zeichenoperation erhält eine eindeutige `opId` und auf dem Server über eine pro Blatt serialisierte Warteschlange eine monotone Sequenznummer `seq`, sodass beide Clients stets dasselbe Bild rendern.
- Undo eigener Operationen, zweistufig bestätigtes Zurücksetzen (inkl. Benachrichtigung an Partner), Umbenennen, PNG-Export und Speichern ins Album + Sterne-Glas.

### Virtuelles High-Five (`HighFiveView`)
- Zwei niedliche Katzenpfoten treffen sich in einem server-koordinierten Zeitfenster von **1,5 Sekunden**. Bei Erfolg: Konfetti-Animation, Herzimpuls und ein neuer Erinnerungsstern.

### Gemeinsames Puzzle (`PuzzleView`)
- Schwierigkeiten `3×3`, `4×4` und `5×5`.
- **4 eingebaute SVG-Motive** (*Sternenkatzen*, *Mondgarten*, *Teewolken*, *Papierplaneten*) oder eigenes privates Foto als Puzzle-Vorlage.
- Tippe zwei Teile nacheinander an, um sie zu tauschen (touch- & tastaturfreundlich).
- Serverseitiges **Tile-Locking** (5 s TTL) verhindert Konflikte bei gleichzeitigem Verschieben; abgeschlossene Puzzles landen automatisch im Album und im Sterne-Glas.

### Tagesfrage (`DailyQuestionView`)
- 365 eigenständige, respektvolle Fragen (DE & EN), deterministisch nach Tag im Jahr in der Raum-Zeitzone rotiert.
- **Strikte serverseitige Verheimlichung:** Die Partnerantwort wird von API und Socket-Broadcasts erst ausgeliefert, wenn beide geantwortet haben.
- Überspringen jederzeit ohne Druck; Archiv aller gemeinsam beantworteten Tage.

### Stimmungslicht (`HomeView`)
- 8 Stimmungen (*Glücklich*, *Müde*, *Kuschelbedürftig*, *Gestresst*, *Traurig*, *Aufgeregt*, *Ich vermisse dich*, *Brauche etwas Ruhe*) mit optionaler Notiz, Live-Anzeige und liebevoller Reaktion.

### Unser nächstes Date (`DateIdeasView`)
- Ideen mit Kategorie anlegen und unabhängig Interesse markieren.
- Sobald beide dieselbe Idee wählen, entsteht ein **Match** mit Animationskarte, Erinnerungsstern und optionalem Termin.

### Zeitkapseln (`TimeCapsulesView`)
- Titel, Brief/Botschaft, Wunsch, optionales Bild und Öffnungsdatum (`openAt`).
- Vor Erreichen der Serverzeit sind `message`, `wish` und verknüpfte Bilder weder über `/api/capsules` noch über `/api/room/export` noch über `/api/attachments/:id` abrufbar.
- Nach Ablauf bricht man das Siegel mit Öffnungsanimation und erhält einen Stern.

### Abendritual (`EveningRitualView`)
- Jede Person malt einen leuchtenden Strich, wählt Farbe, Symbol und einen kurzen Gedanken.
- Sobald beide Beiträge vorliegen, entsteht eine kombinierte **digitale Postkarte** (dauerhaft gespeichert, im Archiv ansehbar und als PNG exportierbar) plus Stern.

### Sterne-Glas (`StarJarView`)
- Interaktives Apothekerglas, das sich durch gemeinsame Momente füllt (*Live Touch*, *High-Five*, *Puzzle*, *Zeichnung*, *Tagesfrage*, *Abendritual*, *Date-Match*, *Zeitkapsel*).
- Antippen eines Sterns öffnet ein Bottom Sheet mit Datum, Aktivität, Erinnerung und optionalem Bild. Ohne Verlustmechanik oder Bestrafung.

### Erinnerungsalbum (`MemoriesView`)
- Scrapbook-Zeitstrahl mit Washi-Tape-Polaroids und **Kalenderansicht**, Filter nach Art und Favoriten, Detail-Sheet, manuelles Hinzufügen inkl. Foto, Löschen und JSON-Export.

### Unser Raum (`RoomSettingsView`)
- Profil & Maskottchen (Name, 10 Farben in `2×5`-Raster, 5 Tiere, 8 Accessoires).
- Farbmodus (*Hell*, *Dunkel*, *System*), Sprache (*Deutsch*, *English*), *Weniger Animationen*.
- Gemeinsame Einstellungen (Raumname, Beziehungsbeginn, Zeitzone, Dekoration, Wiedersehens-Countdown).
- iOS-Safari-Installationsanleitung, neue Wiederherstellungscodes, JSON-Datenexport, individueller Raumaustritt und doppelt bestätigte Raumlöschung (`DELETE`).

---

## 7. Echtzeit-Architektur (Socket.IO)

Alle Socket-Verbindungen werden beim Handshake über das `HttpOnly`-Cookie `ls_session` authentifiziert und gegen `Origin`/`Host` geprüft. Jeder Client tritt nur seinem eigenen Raumkanal `room:<roomId>` (plus optional `drawing:<id>` / `puzzle:<id>`) bei.

| Bereich | Client → Server | Server → Client |
| --- | --- | --- |
| Präsenz & Raum | — | `presence:update`, `room:joined`, `room:updated`, `participant:updated`, `room:deleted` |
| Chat | `typing:set`, `message:read` | `message:new`, `message:updated`, `message:deleted`, `message:reaction`, `message:read`, `typing:update` |
| Herzen & Stimmungen | (via REST) | `heart:received`, `mood:updated` |
| Live Touch | `touch:event` | `touch:peer`, `touch:countdown`, `touch:reset`, `touch:success` |
| Malen | `drawing:join`, `drawing:leave`, `drawing:op`, `drawing:undo`, `drawing:clear-request`, `drawing:clear-confirm` | `drawing:op`, `drawing:undo`, `drawing:clear-request`, `drawing:cleared`, `drawing:updated` |
| High-Five | `highfive:tap` | `highfive:tap`, `highfive:success` |
| Puzzle | `puzzle:join`, `puzzle:lock`, `puzzle:unlock`, `puzzle:swap` | `puzzle:state`, `puzzle:completed` |
| Rituale & Erinnerungen | (via REST) | `question:updated`, `date:updated`, `date:matched`, `capsule:updated`, `ritual:updated`, `ritual:completed`, `memory:created`, `memory:updated`, `memory:deleted`, `star:earned` |

---

## 8. Designsystem, Illustrationen & Anti-Slop-Redesign

### Farbpaletten (individuell gestaltet, nicht invertiert)

- **Light Mode (warmes Papier):** Hintergrund `#FFF9F6`, Oberfläche `#FFFFFF`, Primär `#C65D7B` (AA-Button `#AD4664`), Zartrosa `#F7DCE5`, Lavendel `#E5DDF5`, Mint `#D9EEE4`, Text `#382D35`, Sekundärtext `#6C5E67`, Rahmen `#EDE3E7`.
- **Dark Mode (gemütliches Nachtzimmer):** Hintergrund `#15131B`, Oberfläche `#211E29`, Erhöht `#2C2735`, Primär `#F2A5BE`, Lavendel `#B9A5DF`, Mint `#9CCBB7`, Text `#F6EDF4`, Sekundärtext `#B7AAB9`, Rahmen `#3B3444`.

### Typografie (100 % lokal via `@fontsource`, kein Google Fonts CDN)
- **Nunito** für Überschriften und Buttons.
- **DM Sans** für Fließtext und UI.
- **Caveat** dezent für handschriftliche Akzente (Untertitel, Postkarten, Scrapbook-Daten).

### Überarbeitung der Menüs („Anti-Slop“-Runde)
Auf Feedback hin wurden die generischen Icon-in-Quadrat-Listen durch eine eigenständige Notizbuch-/Scrapbook-Sprache ersetzt:
- 9 eigene SVG-Spot-Illustrationen in [ActivityArt.tsx](file:///home/mandy/Projekte/lovesync/apps/web/src/art/ActivityArt.tsx).
- Papiertexturen in [tokens.css](file:///home/mandy/Projekte/lovesync/apps/web/src/styles/tokens.css) (`.paper-dots`, `.paper-grid`, `.paper-lines`, `.washi-strip`, `.stitched-divider`, `.ls-folio`).
- **„Zusammen“-Heft:** Kapitel *Gerade jetzt zu zweit* (Live-Touch-Ticket + Bento-Paar), *Ruhige Rituale* (linierte Tagesfrage + Abendritual-Postkarte + gestapeltes Zeitkapsel-/Date-Ticket) und *Spielen & Sammeln* (kariertes Puzzle + Sterne-Glas mit Live-Zähler).
- **Erinnerungsalbum:** Gedrehte Pastell-Washi-Tape-Karten, deutsches Bottom-Nav-Label kurz **`Album`** (kein `Erinnerung...`).
- **„Unser Raum“:** Gruppierte Folio-Blöcke mit feinen Trennlinien, rundem Maskottchen-Porträt und symmetrischem `2×5`-Farbraster.
- **Rubbelkarte:** Kürzerer Canvas-Text (`Rubbel mich frei`) ohne abgeschnittene Wörter.

---

## 9. PWA, iOS & Offline-Verhalten

- **Manifest & Icons:** `manifest.webmanifest` (`display: standalone`), 5 echte gerenderte PNG-Icons (`icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png`).
- **Service Worker ([sw.js](file:///home/mandy/Projekte/lovesync/apps/web/public/sw.js)):** Cacht App-Shell, Icons und gehashte Assets; **umgeht `/api/*` und `/socket.io/*` strikt**, damit keine privaten Daten unkontrolliert im Cache landen.
- **iOS-Anpassungen:** `viewport-fit=cover`, `env(safe-area-inset-*)`, `100dvh`, `font-size >= 16px` auf allen Eingabefeldern (kein Safari-Auto-Zoom), `touch-action: none` auf Canvas-Flächen und Schritt-für-Schritt-Safari-Installationsanleitung unter *Unser Raum*.
- **Keine Push-Benachrichtigungen.**

---

## 10. Lokales Ausführen & Deployment

### Aktuell lokal gestartet

```text
App-URL:        http://localhost:8090   (Port 8080 war auf diesem Host belegt)
Readiness:      http://localhost:8090/api/ready -> {"status":"ready","db":true}
Container:      lovesync-postgres-1 (healthy), lovesync-app-1 (healthy), lovesync-caddy-1
Konfiguration:  .env (lokal erzeugt, nicht in Git!)
```

Zum Testen zu zweit: ein normales Browserfenster (Person A) und ein Inkognito-/Privatfenster (Person B) auf `http://localhost:8090` öffnen.

### Nützliche Befehle

```bash
cd /home/mandy/Projekte/lovesync

# Starten / neu bauen
docker compose up -d --build

# Logs prüfen
docker compose logs -f app

# Backup (Datenbank + private Uploads)
./scripts/backup.sh

# Restore
./scripts/restore.sh backups/lovesync-db-XXXX.sql.gz backups/lovesync-uploads-XXXX.tar.gz

# Stoppen (persistente Volumes bleiben erhalten)
docker compose down
```

### Produktion auf einem Linux-VPS
In `.env` `DOMAIN=deine.domain.tld`, `HTTP_PORT=80`, `HTTPS_PORT=443`, `PUBLIC_ORIGIN=https://deine.domain.tld`, `COOKIE_SECURE=true`, `TRUST_PROXY=true` und ein starkes `POSTGRES_PASSWORD` setzen. Details stehen in [DEPLOYMENT.md](DEPLOYMENT.md).

---

## 11. Tests, Verifikation & gefundene Fehler

### Durchgeführte Tests

| Suite | Ergebnis |
| --- | --- |
| `docker compose config -q` | Gültig |
| `npm run typecheck` / `npm run lint` / `npm run build` | Alle 3 Workspaces grün |
| `@lovesync/shared` Unit-Tests | **13 / 13 bestanden** |
| `@lovesync/web` Unit-Tests | **3 / 3 bestanden** (inkl. DE/EN-Key-Parität & Theme-Persistenz) |
| `@lovesync/server` Integrationstests gegen echtes PostgreSQL 16 | **bestanden** (CSRF, 2-Personen-Race `[201, 409]`, Recovery-Code-Widerruf, Cross-Room-Isolation, SVG-Upload-Sperre, Zeitkapsel- & Anhang-Sperre, Tagesfragen-Sperre, Date-Match, Abendritual, High-Five, Drawing-Sync, Live Touch 5 s) |
| Playwright E2E (2 Kontexte, **Chromium Mobile Pixel 7**) | **bestanden (22,1 s)** inkl. Onboarding, Chat, Live Touch Abbruch + 5 s Erfolg, High-Five, Malen, Puzzle, Tagesfrage, Sterne-Glas, Dark/Light-Reload-Persistenz |
| Live-Smoke-Test `http://localhost:8090` | **0 Konsolenfehler**, alle 3 Docker-Container gesund |

### Während der Entwicklung/Verifikation entdeckte & behobene Fehler

1. **Paralleler Raumbeitritt (`40001` → `500`):** PostgreSQL-`Serializable`-Abbruch beim Race-Test von Person B & C auf `ReadCommitted` + `SELECT ... FOR UPDATE` + Konflikt-Mapping (`409 ROOM_FULL`) korrigiert.
2. **Socket.IO-CORS ohne Host:** Origin-Prüfung sauber in `allowRequest` gebündelt, da der CORS-Callback keinen `Host`-Header kennt.
3. **Chat-Composer-Überlauf auf 390 px:** Fehlendes `min-w-0` am `<input>` schob den Senden-Button aus dem Viewport → behoben.
4. **Dark-Mode-Kontrast in Aktivitätskacheln:** Hartkodiertes `#382D35` durch semantische Theme-Tokens ersetzt.
5. **CSP `upgrade-insecure-requests` auf lokalem HTTP:** An `COOKIE_SECURE` gekoppelt, damit `http://localhost:8090` ohne TLS funktioniert und HTTPS-Produktion geschützt bleibt.
6. **Docker-Kontext & Workspace-Hoisting:** `.dockerignore` angelegt und überflüssige `COPY`-Zeile für `apps/server/node_modules` im `Dockerfile` entfernt.
7. **Menü-Redesign & DE-Politur:** Eigene SVG-Spot-Illustrationen, Papiertexturen, `Album`-Label, nicht abgeschnittene Rubbelkarte, kurze Karten-Untertitel, symmetrisches `2×5`-Farbraster.

---

## 12. Bekannte Einschränkungen

- **Playwright WebKit (`webkit-iphone`):** Konnte auf diesem Arch/CachyOS-Host nicht starten, weil dem vorkompilierten Playwright-WebKit-Binary die Systembibliothek `libicudata.so.74` fehlt. Bitte vor Produktivnutzung auf einem echten iPhone (Safari) anhand von [docs/IOS_MANUAL_TEST.md](docs/IOS_MANUAL_TEST.md) oder in einer Ubuntu-CI mit `webkit`-Systemabhängigkeiten prüfen.
- **Keine Ende-zu-Ende-Verschlüsselung (E2EE):** Übertragung über HTTPS, Speicherung auf privaten Volumes, aber nicht E2EE (Details siehe [SECURITY.md](SECURITY.md)).
- **In-Memory Live-State:** Aktive Live-Touch- und High-Five-Zeitfenster sind für Single-Instance-Self-Hosting ausgelegt (Multi-Instance bräuchte einen Redis-Adapter).

---

- **v2-Erweiterungen (komplett umgesetzt):**
  - **EXIF-/GPS-Entfernung & Bildkompression:** Clientseitig (`imageUtils.ts`) + serverseitig über `sharp` (`uploads.ts`, ohne `.withMetadata()`, max. 1600 px, automatische Orientierung).
  - **Private Sprachnotizen:** `MediaRecorder` im Chat + strikte Audio-Magic-Byte-Prüfung (WebM, M4A, Ogg, WAV, MP3) + Inline-Audioplayer.
  - **Chat-Suche, Antwort-Sprung & Vollbild-Lightbox:** Raumisolierte Suche (überspringt E2EE-Geheimtext), Klick auf Antwort-Zitate scrollt zur Originalnachricht, Bilder lassen sich im Vollbild öffnen.
  - **Optionale echte Ende-zu-Ende-Verschlüsselung (Chat):** Web Crypto API (`PBKDF2-SHA256` 250k → `AES-GCM-256`) in `apps/web/src/lib/e2ee.ts`, Schlüssel bleibt nur im Arbeitsspeicher des Browsers.
  - **„Öffne mich, wenn…“-Briefe:** Neues Modell `OpenWhenLetter`, Vorlagen (*wenn du müde bist*, *wenn du mich vermisst* …), versiegelte Umschläge und eigene Ansicht im „Zusammen“-Heft.
  - **Zwei Ortszeit-Uhren (ohne GPS) & „Gerade läuft“-Karte:** Persönliche Zeitzone pro Person, Tageszeit-Anzeige (Morgen/Nachmittag/Abend/Nacht), sanfte Nacht-Schlafpose der Maskottchen, sichere `http(s)`-Linkprüfung.
  - **Meilenstein-Karten:** Automatische ruhige Karten bei 7, 30, 50, 100, 180, 365, 500, 730 und 1000 Tagen.
  - **Live-Zeichen-Vorschau & Partner-Cursor:** Ephemeres Socket-Event `drawing:preview` ohne DB-Last während des Ziehens + Löschen-Dialog + übersetzte Stempel.
  - **Saisonale Maskottchen-Accessoires:** Zusätzlich `moonhat`, `sakura` und `headphones`.
  - **100-%-DE/EN-Übersetzungen & Album-Verlinkung:** Date-Kategorien, Stempel, Abend-Symbole, Start-Meilenstein und Tagesfragen-Sterne vollständig zweisprachig; Erinnerungen verlinken direkt zur Zeichnung/Postkarte/Zeitkapsel.
  - **Housekeeping-Scheduler:** Bereinigt periodisch abgelaufene Sessions, alte Einladungen und verwaiste Attachments (`apps/server/src/cleanup.ts`).
  - **Performance, Desktop & CI:** `React.lazy`-Code-Splitting (Web-Startchunk 465 kB, keine Warnung mehr), `lg:max-w-4xl` Desktop-Breite und GitHub-Actions-Workflow `.github/workflows/ci.yml` (Typecheck, Unit, PostgreSQL-Integration, Chromium- **und** WebKit-E2E).

## 13. Verzeichnis wichtiger Dateien

- [README.md](README.md) — Kurzüberblick & Schnellstart
- [DEVELOPMENT.md](DEVELOPMENT.md) — Lokales Entwickler-Setup
- [SECURITY.md](SECURITY.md) — Sicherheitsmodell & Grenzen
- [DEPLOYMENT.md](DEPLOYMENT.md) — Linux-VPS, HTTPS, Backups & Restore
- [PROJECT_STATUS.md](PROJECT_STATUS.md) — Status-Checkliste
- [docs/IOS_MANUAL_TEST.md](docs/IOS_MANUAL_TEST.md) — Testanleitung für reale iPhones
