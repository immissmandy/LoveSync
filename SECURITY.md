# Sicherheits- und Datenschutzmodell

## Grundsätze

- Keine Benutzerkonten, keine E-Mails, keine Passwörter, keine Werbung, kein Tracking, keine externen Analytics oder CDN-Schriften.
- Keine Standortdaten, keine heimliche Aktivitätsüberwachung, keine Push-Benachrichtigungen.
- Zentrale Projektkonfiguration über Umgebungsvariablen (`APP_NAME`, `APP_TAGLINE`, ...).

## Umgesetzte Schutzmaßnahmen

1. **Authentifizierung & Sitzungen**:
   - Kryptografisch zufällige 256-Bit-Sitzungstokens (`crypto.randomBytes(32)`).
   - Gespeichert **ausschließlich als SHA-256-Hash** in PostgreSQL (`Session.tokenHash`).
   - Transport über `HttpOnly`, `SameSite=Lax` und in Produktion `Secure` Cookies (`ls_session`).
   - Sitzungsrotation (`POST /api/auth/rotate`) und Widerruf bei Abmeldung, Raumaustritt oder Geräte-Wiederherstellung.
2. **Einladungscodes & 2-Personen-Limit**:
   - 10-stelliger Code aus verwechslungsfreiem Alphabet per Rejection Sampling (kein Modulo-Bias), SHA-256-gehasht gespeichert.
   - Atomarer Beitritt in PostgreSQL-Transaktion (`Serializable` + `SELECT ... FOR UPDATE` auf `Room`), einmalige Einlösung (`usedAt IS NULL`), Ablaufzeit (`expiresAt`), Rate-Limiting.
   - Nach Beitritt wird der Raum auf `FULL` gesetzt und alle verbleibenden Codes widerrufen.
3. **Wiederherstellungscodes**:
   - 6 einmalige 16-stellige Codes (SHA-256-gehasht, timing-sicher verglichen).
   - Bei Einlösung werden **alle vorherigen Sitzungen widerrufen** und aktive WebSockets getrennt.
4. **CSRF, Origin & Browser-Header**:
   - Double-Submit-CSRF-Cookie (`ls_csrf`) + `X-CSRF-Token`-Header-Prüfung auf allen verändernden HTTP-Endpunkten.
   - Strenge `Origin`-Prüfung für HTTP-Mutationen und Socket.IO-Handshakes.
   - Helmet CSP (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, HSTS in Produktion).
   - `Cache-Control: no-store` für private API-Antworten; Service Worker umgeht `/api/*` und `/socket.io/*` strikt.
5. **Private Uploads**:
   - Magic-Byte-Validierung erlaubt nur PNG, JPEG, WebP und GIF (kein SVG-Upload gegen Stored XSS) sowie Browser-Sprachnotizen (WebM, M4A, Ogg, WAV, MP3).
   - **EXIF-/GPS-Entfernung & Bildkompression**: Bilder werden sowohl clientseitig (Canvas) als auch serverseitig (`sharp`, ohne `.withMetadata()`) neu kodiert, wodurch GPS-Koordinaten, Kameramodell und sonstige EXIF-/XMP-/IPTC-Metadaten entfernt werden.
   - Speicherung außerhalb des öffentlichen Static-Roots unter zufälligen UUID-Dateinamen (`0600`); automatisches Aufräumen verwaister Dateien nach 24 h.
   - Abruf nur über `GET /api/attachments/:id` mit Raumprüfung und `X-Content-Type-Options: nosniff`.
6. **Serverseitige Vertraulichkeitsregeln**:
   - **Tagesfragen**: Partnerantwort wird serverseitig zurückgehalten, bis beide geantwortet haben; Socket-Broadcasts enthalten keinen Antwort-Klartext.
   - **Zeitkapseln**: Nachrichten, Wünsche, Zeichnungsreferenzen und verknüpfte Bilder werden vor Ablauf von `openAt` (Serverzeit) weder in der API noch im Export noch über `/api/attachments/:id` ausgeliefert.
7. **Logging & Löschung**:
   - Pino-Logs entfernen automatisch `cookie`, `authorization`, `x-csrf-token`, `code`, `recoveryCode`, `text`, `message` und `answer`.
   - Datenexport (`GET /api/room/export`), individueller Austritt (`POST /api/room/leave`) und vollständige Raumlöschung inkl. Dateien (`DELETE /api/room`).

## Bewusste Grenzen (Ehrliche Offenlegung)

- **Optionale Chat-Ende-zu-Ende-Verschlüsselung (E2EE)**: In „Unser Raum“ können beide Personen optional eine gemeinsame Passphrase aktivieren. Neue Chatnachrichten werden im Browser per Web Crypto API (`PBKDF2-SHA256`, 250.000 Iterationen → `AES-GCM-256`) verschlüsselt; Passphrase und Schlüssel verlassen den Browser nie. Medienanhänge, Notizen, Erinnerungen und andere Bereiche außerhalb des Chattexts werden weiterhin über TLS/HTTPS geschützt und unverschlüsselt auf dem eigenen Server gespeichert. Bei Verlust der Passphrase kann der Server verschlüsselte Chatnachrichten nicht wiederherstellen.
- **Sitzungs- & Code-Verlust**: Wenn ein Teilnehmer sowohl seine Browser-Cookies verliert als auch alle Wiederherstellungscodes verlegt hat, ist keine garantierte Wiederherstellung möglich.
- **In-Memory Live-State**: Aktive Live-Touch-Koordinaten und High-Five-Zeitfenster liegen im Arbeitsspeicher eines einzelnen Serverprozesses. Bei Multi-Instance-Skalierung wäre ein Redis-Adapter nötig.
