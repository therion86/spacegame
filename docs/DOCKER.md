# Docker-Betrieb

## Start

```bash
docker compose up -d --build
```

Öffnen: http://localhost:8742 (Port über `AETERNIS_HTTP_PORT` in `.env` änderbar).

Voraussetzung: Docker Compose v2.24+ (wegen `env_file … required: false`).

## Dienste (`compose.yaml`)

| Dienst | Image / Ziel | Aufgabe | Öffentlich |
|---|---|---|---|
| `migrate` | `aeternis-app` (`Dockerfile` Ziel `app`) | Einmalig: Datenbank anlegen, Migrationen, Spieldefinitionen installieren, Integritätsprüfung. Endet mit Exit 0. | nein |
| `app` | `aeternis-app` | PHP-FPM auf Port 9000 **nur im internen Netz** | nein |
| `worker` | `aeternis-app` | `php bin/worker.php`: persistente Simulation mit Lease, `SIGTERM` → kontrolliertes Ende, `stop_grace_period: 20s` | nein |
| `web` | `aeternis-web` (Ziel `web`, nginx 1.27.3) | Einziger veröffentlichter Port; statische Dateien, FastCGI an `app:9000` | **ja** |
| `backup` | `aeternis-app`, Profil `backup` | `php bin/backup.php --loop <Sek.>` (Standard 6 h) | nein |

Startreihenfolge: `migrate` muss erfolgreich enden (`service_completed_successfully`), dann starten `app` und `worker`; `web` wartet auf einen gesunden `app`-Dienst. Der Worker beendet sich mit Code 3, falls Migrationen ausstehen.

## Healthchecks

- `app`: `php bin/healthcheck.php` – Datenbank erreichbar, keine ausstehenden Migrationen.
- `worker`: `php bin/healthcheck.php --worker` – zusätzlich Lease-Herzschlag jünger als 60 s.
- `web`: `wget http://127.0.0.1/healthz`.

## Volumes

| Volume | Pfad im Container | Inhalt |
|---|---|---|
| `db` | `/var/www/aeternis/storage/database` | `aeternis.sqlite` inkl. `-wal`/`-shm` |
| `assets` | `…/storage/assets` | generierte Grafiken (vorbereitet) |
| `exports` | `…/storage/exports` | Spielstand-Exporte |
| `backups` | `…/storage/backups` | Sicherungen (nur Backup-Dienst) |

Die SQLite-Datei liegt auf einem lokalen Docker-Volume, nicht auf einem Netzwerkdateisystem (WAL benötigt funktionierende Dateisperren). Sie liegt außerhalb von `public/`; nginx verweigert zusätzlich `*.sqlite`, Punktdateien und jede PHP-Datei außer dem Front-Controller.

## Images

`Dockerfile` (mehrstufig):

- `composer:2.8` → Abhängigkeiten ohne Dev-Pakete (`vendor`-Stufe)
- `php:8.3.14-fpm-alpine3.20` + `pdo_sqlite`, `pcntl`, `opcache` (`base`/`app`), läuft als `www-data`
- `test`-Stufe mit Dev-Abhängigkeiten (PHPUnit/PHPStan im Container)
- `nginx:1.27.3-alpine` (`web`) mit `docker/nginx/default.conf` und `locations.inc`

## Konfiguration (`.env`)

Siehe `.env.example`: `AETERNIS_HTTP_PORT`, `AETERNIS_DEV_MODE` (Zeitsprünge in neuen Welten), `AETERNIS_SINGLEPLAYER_AUTOLOGIN`, `AETERNIS_SECURE_COOKIES`, `AETERNIS_DB_BUSY_TIMEOUT_MS`, `AETERNIS_BACKUP_KEEP`, `AETERNIS_BACKUP_INTERVAL`.

## HTTPS

`docker/nginx/https.conf.example` enthält einen TLS-Serverblock (HSTS, COOP). Zertifikate nach `docker/nginx/certs/` legen, Datei als `docker/nginx/https.conf` kopieren, in `compose.yaml` die auskommentierten Zeilen für Port 443 und Mounts aktivieren und `AETERNIS_SECURE_COOKIES=true` setzen.

## Wartung

```bash
docker compose ps
docker compose logs -f worker
docker compose exec app php bin/migrate.php --status
docker compose exec app php bin/simulate.php status [welt]
docker compose exec app php bin/simulate.php process [welt]
docker compose restart worker                    # kontrollierter Neustart, Offline-Zeit wird nachverarbeitet
docker compose up -d --build                     # Update: neue Images, migrate läuft automatisch
docker compose down                              # Stoppen, Volumes bleiben erhalten
docker compose down -v                           # ACHTUNG: löscht alle Spielstände
```

Sicherung und Wiederherstellung: `BACKUP_RESTORE.md`.

## Hinweise zum Port

Der Standardport 8742 wurde gewählt, weil 8080–8095 auf Entwicklungsrechnern häufig belegt sind. Belegt ein anderer Dienst den Port, meldet Docker „port is already allocated“ – dann `AETERNIS_HTTP_PORT` setzen.
