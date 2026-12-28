# LoveSync — Our little world

Eine vollständige, selbstständig hostbare Progressive Web App (PWA) für Paare in Fernbeziehungen.  
Ohne Registrierung, ohne E-Mail-Adressen, ohne Passwörter, ohne Werbung, ohne Tracking, ohne Push-Benachrichtigungen.

## Kernfunktionen

- **Zwei Menschen, ein privater Raum**: Kryptografisch sicherer, einmalig verwendbarer Einladungscode (atomare 2-Personen-Grenze in PostgreSQL), automatische Schließung nach Beitritt, gerätebasierte HttpOnly-Sitzungen und 6 einmalige Wiederherstellungscodes.
- **Individuelle Maskottchen & lokale SVG-Kunst**: 5 Tier-Maskottchen (Standard: Katze), 8 Accessoires, 8 Chat-Sticker, handgezeichnete Szenen und interaktives Sterne-Glas – alles lokal gespeichert ohne externe Bild-APIs.
- **Light Mode & Dark Mode + DE/EN**: Vollständig individuell gestaltete Farbpaletten (warmes Papier / gemütliches Nachtzimmer), System-Modus, Theme-Flash-Schutz via `/theme-init.js`, lokale Schriften (`Nunito`, `DM Sans`, `Caveat`).
- **Privater Echtzeit-Chat**: Text, Emojis, SVG-Sticker, private Bild-Uploads, Reaktionen, Antworten, Bearbeiten/Löschen, Gelesen-Status, Tippindikator, Cursor-Pagination, lokale Entwürfe & Offline-Warteschlange in IndexedDB mit UUID-Idempotenz.
- **Live Touch**: Synchronisierte Berührungsfläche mit Pointer Events, normalisierten Koordinaten, Wellen, server-autorisiertem 5-Sekunden-Countdown, Heartbeat/Stale-Erkennung und Erinnerungsstern bei Erfolg.
- **Gemeinsames Malen**: Mehrere Zeichenblätter, Echtzeit-Synchronisierung mit atomaren Sequenznummern, eigene/freie Farben, Pinselgrößen, Radierer, 5 Stempel, 4 Hintergründe, Undo, bestätigtes Zurücksetzen, PNG-Export und Speichern ins Album.
- **Virtuelles High-Five**: Kooperatives Pfoten-Treffen im server-koordinierten 1,5-Sekunden-Zeitfenster.
- **Gemeinsames Puzzle**: 3×3 / 4×4 / 5×5, 4 eingebaute SVG-Motive oder eigenes Foto, konfliktfreies Tile-Locking, Echtzeit-Sync, automatisches Speichern.
- **Tagesfrage**: 365 eigenständige Fragen (DE & EN). Antworten werden serverseitig erst sichtbar, sobald beide geantwortet haben.
- **Stimmungslichter**: 8 sanfte Stimmungen mit optionaler Notiz und Reaktion.
- **Unser nächstes Date**: Ideen sammeln, unabhängig voten, Match-Animation & optionales Datum.
- **Zeitkapseln**: Versiegelte Briefe/Wünsche/Bilder. Inhalte & Anhänge bleiben bis zum Erreichen der Serverzeit gesperrt.
- **Gemeinsames Abendritual**: Leuchtender Strich + Symbol + Gedanke → kombinierte digitale Postkarte (PNG-Export).
- **Wiedersehens-Countdown & Rubbelkarte**: Live-Countdown in Raum-Zeitzone plus tägliche interaktive Rubbelkarte (inkl. barrierefreier Alternative).
- **Erinnerungsalbum**: Zeitstrahl, Kalenderansicht, Favoriten, Filter, manuelle Einträge mit Foto, JSON-Export.
- **PWA & iOS**: Web App Manifest, Icons, Apple Touch Icon, Service Worker (cached niemals `/api/*`), Offline-Fallback, Safe-Area-Support und Safari-Installationsanleitung.

## Schnellstart mit Docker Compose

```bash
cp .env.example .env
# POSTGRES_PASSWORD in .env setzen!
docker compose up -d --build
```

Anschließend erreichbar unter `http://localhost:8080` (oder deiner konfigurierten Domain mit HTTPS über Caddy).

## Dokumentation

- [DEVELOPMENT.md](./DEVELOPMENT.md) — Lokale Entwicklung, Architektur, Tests
- [SECURITY.md](./SECURITY.md) — Sicherheitsmodell, Grenzen, Datenschutz
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Linux-VPS, Domain, HTTPS, Backups & Restore
- [docs/IOS_MANUAL_TEST.md](./docs/IOS_MANUAL_TEST.md) — Manuelle Checkliste für reale iPhones
- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — Projektstatus & Verifikationsergebnisse
