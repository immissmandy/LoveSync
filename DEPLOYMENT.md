# Deployment auf einem Linux-VPS

## 1. Voraussetzungen

- Linux-VPS (z. B. Debian/Ubuntu, mind. 1 vCPU, 1–2 GB RAM, 20 GB Speicher)
- Docker & Docker Compose Plugin
- Eine Domain (z. B. `ourworld.example.com`) mit DNS-A-Record auf die IP-Adresse des Servers
- Offene Firewall-Ports: `80/tcp`, `443/tcp` (und `443/udp` für HTTP/3)

## 2. Konfiguration

```bash
git clone <dein-repo> lovesync
cd lovesync
cp .env.example .env
```

Passe `.env` an:

```env
APP_NAME=LoveSync
APP_TAGLINE=Our little world
DEFAULT_LANGUAGE=de

DOMAIN=ourworld.example.com
HTTP_PORT=80
HTTPS_PORT=443
PUBLIC_ORIGIN=https://ourworld.example.com
COOKIE_SECURE=true
TRUST_PROXY=true

POSTGRES_DB=lovesync
POSTGRES_USER=lovesync
POSTGRES_PASSWORD=<starkes-zufaelliges-passwort>
```

Ein sicheres Passwort erzeugst du z. B. mit:
```bash
openssl rand -base64 32 | tr -d '/+='
```

## 3. Starten

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f app
```

Caddy holt automatisch ein Let's-Encrypt-Zertifikat und leitet HTTP auf HTTPS um.
Der `app`-Container führt beim Start automatisch `prisma migrate deploy` und das idempotente Seed-Skript (365 Tagesfragen) aus.

## 4. Health Checks

- Liveness: `https://ourworld.example.com/api/health`
- Readiness (inkl. DB): `https://ourworld.example.com/api/ready`

## 5. Backups & Restore

Einmaliges Backup:
```bash
chmod +x scripts/backup.sh scripts/restore.sh
./scripts/backup.sh
```

Automatisiertes tägliches Backup per Cron (`crontab -e`):
```cron
30 3 * * * cd /srv/lovesync && ./scripts/backup.sh >> /var/log/lovesync-backup.log 2>&1
```

Wiederherstellen:
```bash
./scripts/restore.sh backups/lovesync-db-YYYYMMDDTHHMMSSZ.sql.gz backups/lovesync-uploads-YYYYMMDDTHHMMSSZ.tar.gz
```

## 6. Updates

```bash
./scripts/backup.sh
git pull
docker compose up -d --build
```
