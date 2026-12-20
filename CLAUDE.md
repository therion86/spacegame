# CLAUDE.md – dauerhafte Projektregeln für AETERNIS

Diese Datei gilt für jede Weiterentwicklung. Die vollständige Spezifikation steht in `writing-block.md` (Master Development Prompt V2.0). Bei Widersprüchen gilt die Spezifikation; Abweichungen werden in `docs/DECISIONS.md` begründet.

## Grundregeln

1. **Echter Spielzustand.** Alle angezeigten Werte stammen aus der Datenbank bzw. aus serverseitigen Berechnungen. Keine Platzhalterwerte, keine Mock-Daten in der Oberfläche. Noch nicht umgesetzte Bereiche werden in der Navigation als „geplant (Pn)“ markiert.
2. **Datengetrieben.** Ressourcen, Gebäude, Spezies, Stationsmodule und Balancing liegen in `config/` und werden von `Aeternis\GameEngine\Content` geladen und validiert. Neue Inhalte zuerst dort anlegen, nicht im Code.
3. **Heimatplanetenschutz ist unverhandelbar.** Jede Besitzänderung, Aufgabe, Zerstörung, Plünderung oder Störung einer Kolonie läuft über `ColonyOwnershipService` / `HomeworldGuard`. Datenbank-Trigger sichern dasselbe zusätzlich ab. Neue Pfade (Kampf, Diplomatie, Import, KI, Superwaffen) brauchen Tests in `tests/Integration/HomeworldProtectionTest.php`. Siehe `docs/HOMEWORLD_PROTECTION.md`.
4. **Simulation über Ereignisse.** Zeitabhängige Effekte werden als `scheduled_events` geplant und vom Worker idempotent verarbeitet (`processed_events`). Bestände werden analytisch fortgeschrieben (`Economy\Settlement`), nie durch Ticks pro Sekunde. Siehe `docs/SIMULATION.md`.
5. **Ganzzahlige Ressourcen.** Bestände und Kosten sind Milli-Einheiten (`Units::SCALE = 1000`). Gewinne werden ab-, Verbräuche aufgerundet. Zeiten sind Millisekunden UTC (Weltzeit = Echtzeit + `worlds.time_offset_ms`).
6. **SQLite-Regeln.** Schreibende Vorgänge in `Database::transaction()` (BEGIN IMMEDIATE, Retry bei Sperren). Schemaänderungen nur als neue Migration `database/migrations/NNNN_name.sql`; bestehende Migrationen nie ändern (Prüfsumme). Die Datenbank liegt außerhalb von `public/`.
7. **Determinismus.** Das Universum wird aus Seed + Koordinate erzeugt (`Universe\Rng`, xoshiro128**). Änderungen, die gespeicherte Welten anders aussehen lassen würden, erfordern eine neue `generator_version` (`config/balance/universe.php`). Reine Darstellungsparameter (`visual`) dürfen ohne Versionssprung angepasst werden, solange die Reihenfolge der Zufallszahlen gleich bleibt.
8. **Sicherheit.** Mutierende API-Aufrufe brauchen `X-CSRF-Token`; Texte werden serverseitig validiert und im Frontend nur per `textContent` ausgegeben (`core/dom.js` → `h()`); Farbwerte werden geprüft. Keine Geheimnisse im Frontend.
9. **Originalität.** Nur eigene Namen, Spezies und Grafiken. Keine geschützten Inhalte bestehender Spiele oder Franchises.
10. **Ehrliche Berichte.** Nie einen Test als bestanden melden, der nicht ausgeführt wurde. Nicht ausführbare Tests mit Grund dokumentieren (`docs/TESTING.md`). Status in `docs/IMPLEMENTATION_STATUS.md` aktuell halten, Änderungen in `CHANGELOG.md`.

## Arbeitsablauf

- Vor Änderungen: betroffene Doku lesen (siehe Tabelle unten).
- Nach Änderungen: `composer test`, `composer analyse` (Level 6, keine Unterdrückungen), bei Frontend-Änderungen JS-Tests und E2E (`docs/TESTING.md`).
- Frontend: ES-Module ohne Build-Schritt. Kein Modul darf `app.js` importieren (sonst doppelte Ausführung); gemeinsamer Zustand liegt in `core/router.js`.
- Texte für die Oberfläche auf Deutsch über `core/i18n.js` / `i18n/de.js`; neue Konfigurationsschlüssel (Planetentypen, Kategorien, Modifikatoren) dort ergänzen – `I18nCoverageTest` prüft das.

## Wo was steht

| Bereich | Code | Doku |
|---|---|---|
| HTTP-API | `src/Http/Kernel.php` | `docs/API.md` |
| Spielstände, Gründung | `src/Application/WorldService.php` | `docs/GAME_DESIGN.md` |
| Universum | `src/Universe/`, `src/Planets/` | `docs/UNIVERSE_GENERATION.md` |
| Wirtschaft | `src/Economy/`, `src/Buildings/` | `docs/ECONOMY.md`, `docs/BALANCING.md` |
| Simulation | `src/Simulation/`, `bin/worker.php` | `docs/SIMULATION.md` |
| Heimatplanetenschutz | `src/Domain/Homeworld/`, Trigger in `0001_initial_schema.sql` | `docs/HOMEWORLD_PROTECTION.md` |
| Datenbank | `database/migrations/` | `docs/DATABASE.md` |
| Grafik | `public/js/render/` | `docs/GRAPHICS.md` |
| Kolonieviertel (3D-Gebäude, Verkehr) | `render/colonyKit.js`, `render/colonyLayout.js`, `render/colonyDistrict.js`, `architecture` in `config/species/`, `src/Species/Architecture.php` | `docs/GRAPHICS.md` |
| Landschaft und Städte (3D), Verkehrssysteme, Stadtlichter | `render/colonyTerrain.js`, `render/colonyCity.js`, `render/colonyLand.js`, `render/colonyTransit.js`, `transit` in `config/species/` | `docs/GRAPHICS.md` |
| Städte- und Planetennamen | `town_names` in `config/species/`, `src/Species/TownNames.php`, `ColonyService::rename*`, Tabelle `colony_towns` (0007) | `docs/API.md` |
| Docker | `Dockerfile`, `compose.yaml`, `docker/` | `docs/DOCKER.md`, `docs/BACKUP_RESTORE.md` |
| Forschung | `config/technologies/`, `src/Research/`, `views/research.js` | `docs/RESEARCH.md` |
| Schiffbau | `config/ships/`, `src/Ships/`, `views/shipyard.js`, `ui/shipArt.js` | `docs/SHIPS.md` |
| Flotten, Missionen | `src/Fleets/`, `views/fleets.js`, Tabellen `fleets*` (0004, 0005) | `docs/FLEETS.md` |
| Raumstationen (Phase 3) | `config/station_modules/`, `src/Stations/`, `views/stations.js`, `render/station.js`, `core/stationGeometry.js`, Tabellen `stations*`, `station_orders` (0006) | `docs/STATION_SYSTEM.md`, `docs/STATION_EDITOR.md` |

## Lokale Besonderheit

Unter Windows/XAMPP meldet PHP beim Start eine fehlende Xdebug-Erweiterung. Das ist eine Einstellung der lokalen `php.ini`, kein Projektfehler; die Ausgaben können ignoriert werden.
