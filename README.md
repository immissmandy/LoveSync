# LoveSync — Our little world

Eine vollständige, selbstständig hostbare Progressive Web App (PWA) für Paare in Fernbeziehungen.  
Ohne Registrierung, ohne E-Mail-Adressen, ohne Passwörter, ohne Werbung, ohne Tracking. Push-Benachrichtigungen sind freiwillig und standardmäßig aus.

## Gemeinsam nutzen

- **Startseite** – Richtet unter „Zimmer einrichten“ euer Zimmer ein, kümmert euch um Mochi und lasst euren Garten wachsen. Die fünf Farbwelten gelten für beide.
- **Zusammen** – Unter „Spiele für zwei“ teilt ihr einen Spielstand. Ein neues Spiel ersetzt die laufende Runde.
- **Erinnerungen** – Kalender, Monatsalbum, Statistik und Entfernungskarte. Jede Person kann eine Stadt aus der Liste freigeben und die Freigabe zurücknehmen. GPS wird dafür nicht benötigt.
- **Chat** – Über die drei Punkte könnt ihr Entwürfe einplanen, Rubbelkarten senden und Foto-Sticker verwalten. Geplante Nachrichten werden vom laufenden Server zugestellt. Nach einem Ausfall holt er fällige Nachrichten nach.
- **Geräte & Datenschutz** – Die optionale WebAuthn-Sperre schützt die lokale Ansicht beim erneuten Öffnen. Sie ersetzt keine serverseitige Anmeldung. Die optionale Ende-zu-Ende-Verschlüsselung gilt für neue Chattexte und Chatmedien. Zimmerbilder, Kalender, Spielstände und andere Raumdaten liegen weiterhin auf dem Server.

### Push und Sicherungen

Für Web Push ein eigenes VAPID-Schlüsselpaar mit `npx web-push generate-vapid-keys` erzeugen und die drei VAPID-Werte in `.env` setzen. Die App benötigt HTTPS oder localhost. Der Push-Dienst erhält bei Aktivierung eine Benachrichtigung ohne Nachrichtentext.

`bash scripts/encrypted-backup.sh` sichert PostgreSQL und Uploads der lokalen Compose-Instanz mit GnuPG. Beim ersten Lauf erzeugt das Skript einen Schlüssel unter `~/.config/lovesync/backup.key`. Diesen separat und geschützt aufbewahren. Die verschlüsselten Archive liegen unter `~/.local/share/lovesync/backups/`. Das Skript löscht keine alten Sicherungen. Für automatische Läufe das Skript per Timer einplanen. Die Datei `.env` muss separat gesichert werden.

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
