# AETERNIS – Beyond the Stars

Persistentes 4X-Weltraum-Strategiespiel für Desktop-Browser. Die Spielwelt läuft serverseitig weiter, auch wenn der Browser geschlossen ist.

**Stand:** Version 0.10.0 – Phase 0 (technische Grundlage) und Phase 1 (spielbares Fundament) sind umgesetzt und getestet; dazu lebende Planeten (Besiedlung nach Entwicklungsstufe und Umwelt: Seestädte, Kuppeln, Solarparks; realistische Städte, Flug- und Nachtverkehr der Terraner; Satelliten nach Forschung; Tag und Nacht in Weltzeit). Phase 2 ist abgeschlossen: Forschung und Technologiebaum (0.3.0), Orbitalwerft und erste Schiffe (0.4.0) sowie Flotten mit Erkundung, Transport, Stationierung und Kolonisierung (0.5.0). Phase 3 läuft: Raumstationen mit Modulbau, Energie, Förderung und 3D-Stationseditor (0.6.0). Seit 0.7.0 stehen die Gebäude der Kolonie als 3D-Modelle auf dem Planeten, je Volk in eigener Architektur und mit Verkehr, der mit jeder Ausbaustufe zunimmt. Seit 0.10.0 hat jedes Volk ab einer Entwicklungsstufe ein eigenes Verkehrssystem, und die Städte leuchten nachts bis in den Orbit. Details: [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md).

## Was heute spielbar ist

- Hauptmenü mit Spielstandverwaltung (Fortsetzen, Löschen, Export/Import als JSON)
- Neues Spiel: Spielstand- und Imperiumsname, sechs Spezies, Flagge, Farben, KI-Schwierigkeit (gespeichert, KI folgt in Phase 4), Spielgeschwindigkeit 1x–100x, frei wählbarer oder zufälliger Universums-Seed
- Prozedurales Universum: 16 Galaxien × 64 × 64 Sektoren, rund 130 000 Sternsysteme und über 2 Millionen Himmelskörper je Spielstand, deterministisch aus dem Seed
- Freie Heimatplanetenwahl über Galaxie → Sektor → Sonnensystem → Planet, mit Bewohnbarkeitsanalyse je Spezies und Vorschlagsfunktion
- Echtzeit-WebGL-Planeten (Three.js, eigene GLSL-Shader): Kontinente, Ozeane, Gebirge, Polkappen, Wolken, Atmosphärenstreuung, Stadtlichter, Ringe, Gasriesen-Bänder und -Stürme
- Verbindlicher Heimatplanetenschutz in Spiellogik **und** Datenbank (Trigger)
- 16 Gebäude, 16 Ressourcen, Energieversorgung, Lager, Bauwarteschlange (5 Aufträge), Stornierung mit Rückerstattung
- Echtzeit- und Offline-Fortschritt durch einen eigenen Simulations-Worker
- Forschung mit Technologiebaum, Orbitalwerft, Flotten mit Erkundung, Transport, Stationierung und Kolonisierung
- Raumstationen: Bau per Konstruktionsschiff, 16 Module an Anschlusspunkten, Energie, Förderung, Ausbaustufen und ein Three.js-Stationseditor
- Sonnensystem- und Galaxieansicht mit Nebel des Krieges, Meldungen, Einstellungen (Grafikqualität, UI-Skalierung)

## Schnellstart (Docker)

Voraussetzung: Docker mit Compose v2.24 oder neuer.

```bash
docker compose up -d --build
```

Danach im Browser öffnen: **http://localhost:8742**

Der Port lässt sich über `AETERNIS_HTTP_PORT` ändern (siehe `.env.example`):

```bash
cp .env.example .env      # optional, z. B. AETERNIS_HTTP_PORT=9000
docker compose up -d --build
```

Dienste: `web` (nginx, einziger öffentlicher Port), `app` (PHP-FPM, nur intern), `worker` (Simulation), `migrate` (einmalig beim Start), optional `backup` (`docker compose --profile backup up -d`). Ausführlich: [docs/DOCKER.md](docs/DOCKER.md).

Nützliche Befehle:

```bash
docker compose ps                                        # Status und Healthchecks
docker compose logs -f worker                            # Simulation beobachten
docker compose exec app php bin/simulate.php status      # Spielstände auflisten
docker compose exec app php bin/simulate.php status 1    # Bestände und Raten von Welt 1
docker compose --profile backup run --rm backup php bin/backup.php   # Sicherung jetzt
docker compose down                                      # stoppen (Daten bleiben in Volumes)
```

## Entwicklung ohne Docker

PHP ≥ 8.2 mit `pdo_sqlite`, `mbstring`; Composer.

```bash
composer install
php bin/migrate.php
php -S localhost:8000 -t public public/index.php   # Webserver
php bin/worker.php                                 # Simulation (zweites Terminal)
```

Entwicklungsmodus mit Zeitsprüngen (Offline-Fortschritt prüfen): `AETERNIS_DEV_MODE=true` setzen, dann in neuen Spielständen unter *Einstellungen → Zeit vorspulen* oder per `php bin/simulate.php advance <welt> <stunden>`.

## Tests

```bash
composer test                 # PHPUnit (Unit + Integration)
composer analyse              # PHPStan Level 6
```

JavaScript-Unit-Tests und Playwright-E2E laufen in Containern, siehe [docs/TESTING.md](docs/TESTING.md).

## Dokumentation

| Thema | Datei |
|---|---|
| Projektregeln für die Weiterentwicklung | [CLAUDE.md](CLAUDE.md) |
| Umsetzungsstand | [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) |
| Architektur, Entscheidungen | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DECISIONS.md](docs/DECISIONS.md) |
| Docker, Sicherung | [docs/DOCKER.md](docs/DOCKER.md), [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md) |
| Datenbank, API | [docs/DATABASE.md](docs/DATABASE.md), [docs/API.md](docs/API.md) |
| Simulation, Wirtschaft, Balancing | [docs/SIMULATION.md](docs/SIMULATION.md), [docs/ECONOMY.md](docs/ECONOMY.md), [docs/BALANCING.md](docs/BALANCING.md) |
| Universum, Grafik | [docs/UNIVERSE_GENERATION.md](docs/UNIVERSE_GENERATION.md), [docs/GRAPHICS.md](docs/GRAPHICS.md) |
| Heimatplanetenschutz | [docs/HOMEWORLD_PROTECTION.md](docs/HOMEWORLD_PROTECTION.md) |
| Forschung, Schiffe, Flotten, Stationen | [docs/RESEARCH.md](docs/RESEARCH.md), [docs/SHIPS.md](docs/SHIPS.md), [docs/FLEETS.md](docs/FLEETS.md), [docs/STATION_SYSTEM.md](docs/STATION_SYSTEM.md), [docs/STATION_EDITOR.md](docs/STATION_EDITOR.md) |
| Spieldesign, Spezies, Roadmap | [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md), [docs/SPECIES.md](docs/SPECIES.md), [docs/ROADMAP.md](docs/ROADMAP.md) |
| Spätere Systeme | [Bevölkerung](docs/POPULATION.md), [Kampf](docs/COMBAT.md), [KI](docs/AI_DESIGN.md), [Megastrukturen](docs/MEGASTRUCTURES.md) |
| Tests | [docs/TESTING.md](docs/TESTING.md) |

## Lizenz und Inhalte

Universum, Spezies, Namen und Grafiken sind eigenständig für AETERNIS entworfen bzw. werden prozedural erzeugt. Three.js (MIT-Lizenz) liegt unter `public/js/vendor/`.
