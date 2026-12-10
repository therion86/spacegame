# Architektur

## Überblick

```
Browser (ES-Module, Three.js/WebGL, Canvas 2D, SVG)
   │  HTTPS/HTTP, JSON, Session-Cookie, X-CSRF-Token
   ▼
nginx (web)  ── statische Dateien aus public/, Sicherheitsheader, gzip
   │  FastCGI (nur internes Docker-Netz)
   ▼
PHP-FPM (app)  ── public/index.php → Http\Kernel → Anwendungsdienste
   │                                        │
   │                                        ▼
   │                                SQLite (WAL) im Volume „db“
   ▲                                        ▲
game-worker (worker) ── bin/worker.php ─────┘  verarbeitet fällige Ereignisse
migrate (einmalig)  ── bin/migrate.php: Schema, Definitionen, Integrität
backup (optional)   ── bin/backup.php --loop: VACUUM INTO + Rotation
```

Kein Framework: ein kleiner Router, ein Dienstcontainer (`Application\App`) und klar getrennte Fachmodule. Das hält Abhängigkeiten minimal (Laufzeit: nur PHP-Erweiterungen) und macht jede Regel im Code sichtbar.

## Schichten und Module (`src/`)

| Namespace | Verantwortung |
|---|---|
| `Http` | `Request`, `Response`, `Router`, `Kernel` (Routen, CSRF, Ratenbegrenzung, Idempotenz, Fehlerabbildung, Nachholen fälliger Ereignisse vor Abfragen) |
| `Application` | Anwendungsfälle: `WorldService` (Spielstände, Gründung, Entwicklungszeit), `UniverseService` (Kartenprojektionen mit Nebel des Krieges), `SaveGameTransfer` (Export/Import), `UserService`, `Notifier`, `App` (Verdrahtung, Umgebungsvariablen) |
| `Domain` | Fachregeln ohne HTTP-Bezug: `Homeworld\HomeworldGuard`, `Colony\ColonyService`, `Colony\ColonyOwnershipService`, `GameException` |
| `Economy` | `Units` (Milli-Einheiten), `ProductionModel` (Raten, Energie, Engpässe, Lager), `Settlement` (analytische Fortschreibung), `ResourceLedger` (Bestände + Buchungsjournal), `ColonyContext` |
| `Buildings` | `BuildingRules` (Kosten, Dauer, Felder, Voraussetzungen), `BuildQueueService` (Aufträge, Stornierung, Ereignis-Handler) |
| `Simulation` | `GameClock`, `EventQueue`, `EventProcessor`, `EventHandler`, `WorkerLease` |
| `Universe`, `Planets` | `Rng`, `Coordinate`, `NameGenerator`, `UniverseGenerator`, `PlanetGenerator` |
| `Species` | `Modifiers`, `Habitability` |
| `GameEngine` | `Content` – lädt und validiert alle Inhalte aus `config/` |
| `Security` | `Session` (`NativeSession`, `ArraySession` für Tests), `RateLimiter` |
| `Infrastructure` | `Database` (PDO-Hülle), `Migrator`, `Backup\BackupService` |
| `Stations` | reserviert für Phase 3 (Datenmodell und Moduldefinitionen existieren bereits) |

Regel: Fachlogik hängt nie von `Http` ab. Der Kernel übersetzt nur zwischen HTTP und Diensten.

## Datenfluss einer Aktion (Beispiel Gebäudeausbau)

1. `POST /api/v1/build-orders` → Kernel prüft Ratenlimit, CSRF, Idempotenzschlüssel, Besitz der Kolonie.
2. Kernel verarbeitet überfällige Ereignisse der Welt (`catchUp`), damit die Aktion auf aktuellem Stand aufsetzt.
3. `BuildQueueService::enqueue` in **einer** `BEGIN IMMEDIATE`-Transaktion: Kolonie bis „jetzt“ abrechnen, Voraussetzungen/Felder/Warteschlange prüfen, Kosten abbuchen (Journal), Auftrag anlegen, Ereignis `building.complete` planen.
4. Der Worker (oder ein späterer Request) verarbeitet das Ereignis zum Fälligkeitszeitpunkt: abrechnen bis `run_at`, Stufe setzen, Entwicklungsstufe, Meldung – idempotent über `processed_events`.

## Lesende Abfragen

`ColonyService::view()` projiziert Bestände rechnerisch auf „jetzt“, ohne zu schreiben. Damit sind GET-Anfragen frei von Schreibsperren; persistiert wird nur bei Aktionen und Ereignissen.

## Frontend (`public/js/`)

- `app.js` – Einstieg, Hash-Router (`#/`, `#/new`, `#/setup/{id}`, `#/w/{id}/{ansicht}/{kolonie}`).
- `core/` – `api.js` (Fetch, CSRF, Idempotenz, Serverzeitabgleich), `dom.js` (sichere Element-Erzeugung), `router.js` (gemeinsamer Zustand, Navigation), `i18n.js`, `format.js`, `settings.js`.
- `render/` – `planet.js` (PlanetView, Vorschaubilder), `shaders.js` (GLSL), `maps.js` (Galaxie-/Sektorkarte Canvas 2D), `starfield.js`.
- `ui/` – Icons, Gebäude-Illustrationen (SVG), Sonnensystemansicht (SVG), Planeteninfo.
- `views/` – Menü, Neues Spiel/Heimatweltwahl, Spielbildschirm.

Kein Build-Schritt; Three.js wird über eine Importmap als lokale Datei geladen. Die Importmap ist per SHA-256 in der Content-Security-Policy freigegeben.

## Erweiterungspunkte

- Neue Ereignistypen: `EventHandler` implementieren und in `App` am `EventProcessor` registrieren.
- Neue Inhalte: `config/*` ergänzen; `Content` validiert Referenzen und Zyklen beim Laden.
- Neue Besitzpfade: ausschließlich über `ColonyOwnershipService` (siehe `HOMEWORLD_PROTECTION.md`).
- Mehrspieler: Benutzerkonten, Passwort-Login und Besitzprüfungen existieren; siehe `DECISIONS.md` (D-010).
