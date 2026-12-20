# Datenbank (SQLite)

## Betriebsparameter

Gesetzt in `Infrastructure\Database\Database`:

- `PRAGMA journal_mode = WAL` (gleichzeitiges Lesen durch PHP-FPM, Schreiben durch Worker)
- `PRAGMA busy_timeout` = `AETERNIS_DB_BUSY_TIMEOUT_MS` (Standard 5000)
- `PRAGMA foreign_keys = ON`, `PRAGMA synchronous = NORMAL`
- Schreibtransaktionen mit `BEGIN IMMEDIATE`; bei `SQLITE_BUSY/LOCKED` bis zu 5 Wiederholungen mit Backoff. Verschachtelte Aufrufe laufen in der äußeren Transaktion. Bei Fehlern wird immer `ROLLBACK` ausgeführt.

## Konventionen

- Zeiten im Spiel: `INTEGER` Millisekunden UTC. Verwaltungszeitstempel (`created_at` u. ä.): ISO-8601-Text.
- Ressourcen: `INTEGER` Milli-Einheiten, `CHECK (amount >= 0)`.
- JSON-Felder enden auf `_json`.
- Koordinaten als Text (`G-001/SEC-0042/SYS-0003/P-03/M-01`) plus zerlegte Spalten für Abfragen.

## Migrationen

`database/migrations/NNNN_name.sql`, ausgeführt von `Migrator` (Tabelle `schema_migrations` mit Version, Zeitpunkt, SHA-256-Prüfsumme). Eine geänderte, bereits angewandte Migration bricht den Start ab. Änderungen immer als neue Datei.

```bash
php bin/migrate.php            # ausführen + Definitionen installieren + integrity_check
php bin/migrate.php --status
```

## Tabellen (Migration 0001)

| Gruppe | Tabellen |
|---|---|
| Definitionen (aus `config/`, versioniert) | `resource_definitions`, `building_definitions`, `species_definitions`, `station_module_definitions` |
| Benutzer und Welten | `users`, `worlds` (Seed, Generatorversion, Geschwindigkeit, KI-Schwierigkeit, Entwicklungsmodus, Zeitversatz, Status `setup`/`active`), `game_settings`, `world_purges` |
| Imperien | `empires` (Spezies, Farben, Flagge, `homeworld_body_id`) |
| Universum | `celestial_bodies` (nur entdeckte/besiedelte/veränderte Körper; Rest wird aus dem Seed erzeugt), `planet_environment_history`, `discovered_objects` |
| Kolonien | `colonies` (`is_homeworld`, `last_settled_at`, `last_raided_at`, `development_stage`), `building_instances`, `build_orders`, `production_priorities` |
| Forschung (0002) | `technology_definitions`, `empire_technologies` (Stufe je Imperium), `research_orders` (`debits_json`: Buchungen je Kolonie für exakte Erstattung) |
| Schiffbau (0003) | `ship_definitions`, `ship_inventories` (Hangar je Kolonie und Typ), `ship_build_orders` (`quantity`, `delivered`, `unit_ms`, `unit_cost_json`; Prüfung `finish_at = start_at + quantity × unit_ms`) |
| Flotten (0004, 0005) | `fleets` (`docked`/`in_flight`, Ort, Kolonie), `fleet_units` (Schiffe je Typ), `fleet_missions` (Zustandsmaschine `outbound`→`returning`→`completed`/`failed`, Treibstoff, Fracht, Ergebnis; Teilindex: höchstens eine laufende Mission je Flotte; `fleet_id` seit 0005 `ON DELETE SET NULL`, damit das Protokoll die Flotte überdauert). Fracht liegt in `resource_balances` (Halter `fleet`) |
| Wirtschaft | `resource_balances` (Halter: Kolonie/Station/Flotte/Imperium), `resource_transactions` (Journal) |
| Städtenamen (0007) | `colony_towns` (`colony_id`, `slot` 0–7, `name`): nur vom Spieler vergebene Namen; alle anderen erzeugt `Species\TownNames` aus dem Planeten-Seed |
| Simulation | `scheduled_events`, `processed_events`, `simulation_state`, `worker_leases` |
| Sonstiges | `notifications`, `idempotency_keys`, `generated_assets` |
| Raumstationen (0001, 0006) | `stations` (seit 0006 `last_settled_at`; eindeutiger Teilindex `uq_stations_orbit`: eine Station je Himmelskörper), `station_module_instances` (seit 0006 `attach_point_id`, `roll`, `built_at`), `station_orders` (0006: `build`/`upgrade`/`tier`/`core`, Zahler `station`/`colony`/`none`, Kosten, Zeiten, Ereignis). Lager in `resource_balances` (Halter `station`). 0006 baut außerdem `fleet_missions` neu auf, um die Mission `construct` in die CHECK-Liste aufzunehmen (Muster wie 0005) |

## Integritätsregeln

- Kolonie ↔ Himmelskörper über zusammengesetzten Fremdschlüssel `(body_id, world_id)`: eine Kolonie kann nie auf einen Körper einer anderen Welt zeigen.
- Trigger `trg_colony_empire_same_world*`: Imperium und Kolonie gehören zur selben Welt.
- Eindeutiger Teilindex `uq_colonies_one_homeworld`: höchstens ein Heimatplanet je Imperium.
- Heimatplaneten-Trigger (Details in `HOMEWORLD_PROTECTION.md`): kein Besitzwechsel, kein Entfernen der Markierung, keine Verlegung, kein Löschen von Kolonie, Himmelskörper oder etabliertem Imperium – außer beim vollständigen Löschen der Welt (Marker in `world_purges`).
- `build_orders`: eindeutiger Teilindex verhindert zwei offene Aufträge für dieselbe Zielstufe.
- `processed_events.event_id` ist Primärschlüssel → jedes Ereignis wirkt höchstens einmal.

## Wartung

- Konsistente Sicherungen per `VACUUM INTO` (siehe `BACKUP_RESTORE.md`).
- `PRAGMA integrity_check` nach Migration und nach jeder Sicherung.
- Die Datenbank darf nie in einem öffentlich ausgelieferten Verzeichnis liegen.
