# Sicherung und Wiederherstellung

## Konsistente Sicherungen

`Infrastructure\Backup\BackupService` erzeugt Sicherungen mit `VACUUM INTO` – eine transaktionskonsistente Kopie auch während PHP-FPM und Worker laufen. Jede Sicherung wird anschließend schreibgeschützt geöffnet und mit `PRAGMA integrity_check` sowie einer Schemaprüfung verifiziert; fehlerhafte Dateien werden verworfen. Rotation behält die neuesten `AETERNIS_BACKUP_KEEP` (Standard 14).

Dateiname: `aeternis-YYYYMMDD-HHMMSS-<label>.sqlite` im Volume `backups`.

## Docker

```bash
# Einmalige Sicherung
docker compose --profile backup run --rm backup php bin/backup.php

# Vorhandene Sicherungen
docker compose --profile backup run --rm backup php bin/backup.php --list

# Automatisch alle 6 h (AETERNIS_BACKUP_INTERVAL in Sekunden)
docker compose --profile backup up -d

# Sicherung auf den Host kopieren
docker compose --profile backup run --rm -v "$PWD:/host" backup sh -c 'cp storage/backups/*.sqlite /host/'
```

## Wiederherstellung

1. Dienste stoppen, die schreiben: `docker compose stop app worker`
2. Wiederherstellen:
   ```bash
   docker compose --profile backup run --rm backup \
     php bin/restore.php aeternis-20261209-204144-manual.sqlite
   ```
   `restore.php` prüft die Sicherung, sichert die aktuelle Datenbank zuvor als `pre-restore`, entfernt `-wal`/`-shm`, kopiert über eine temporäre Datei und benennt atomar um.
3. Dienste starten: `docker compose up -d` (der `migrate`-Dienst bringt das Schema bei älteren Sicherungen auf den aktuellen Stand).

Ohne Docker: `php bin/restore.php <datei> [--force]` mit gestopptem Webserver und Worker.

## Spielstand-Export

Einzelne Spielstände lassen sich unabhängig von der Datenbank sichern:

- Oberfläche: Einstellungen → „Spielstand exportieren“; Import im Hauptmenü.
- API: `GET /api/v1/worlds/{id}/export`, `POST /api/v1/worlds/import`.
- CLI: `php bin/backup.php --export <welt-id>` → `storage/exports/`.

Format `aeternis-save` Version 1: Welt, Imperien, Himmelskörper, Kolonien, Gebäude, Bestände, offene Bauaufträge, Entdeckungen, Meldungen. Beim Import werden alle Referenzen, Ressourcen-/Gebäude-IDs, Wertebereiche und die Heimatplanetenkonsistenz geprüft; Zeiten werden relativ verschoben, sodass ein importierter Stand dort weiterläuft, wo er exportiert wurde. Ein fehlerhafter Import hinterlässt keine Daten.

## Getestet

`InfrastructureTest::testBackupAndRestoreRoundTrip` (Sicherung, Prüfung, Wiederherstellung, Ablehnung beschädigter Dateien), `HomeworldProtectionTest::testImportCannotStripHomeworld`, `ApiTest::testFullGameFlow` (Export → Import), Docker-Lauf der Sicherung am 2026-12-09.
