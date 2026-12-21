# Tests

## Übersicht

| Art | Werkzeug | Ort | Ausführung |
|---|---|---|---|
| PHP Unit | PHPUnit 11 | `tests/Unit` | `composer test` oder `vendor/bin/phpunit --testsuite unit` |
| PHP Integration | PHPUnit 11, echte SQLite (In-Memory bzw. Temp-Dateien), echte Dienste | `tests/Integration` | `vendor/bin/phpunit --testsuite integration` |
| Statische Analyse | PHPStan 2, Level 6 | `phpstan.neon` | `composer analyse` |
| JS Unit | `node:test` (Node 22) | `tests/js` | siehe unten |
| E2E | Playwright 1.49.1 (Chromium, SwiftShader-WebGL) | `tests/EndToEnd` | siehe unten |

Integrationstests benutzen keine Mocks: `tests/Support/GameTestCase.php` baut die echte `App` mit frischer Datenbank, eingefrorener Uhr und echten Migrationen.

## JS-Unit-Tests (ohne lokales Node)

```bash
docker run --rm -v "$PWD:/src:ro" node:22.12.0-alpine3.20 sh -c \
  'mkdir /work && cp -r /src/public /src/tests /work/ && cd /work && echo "{\"type\":\"module\"}" > package.json \
   && for f in $(find public/js -name "*.js" -not -path "*/vendor/*"); do node --check "$f"; done \
   && node --test tests/js/*.test.mjs'
```

(Git Bash unter Windows: `MSYS_NO_PATHCONV=1` voranstellen und `$(pwd -W)` statt `$PWD`.)

## E2E gegen den laufenden Docker-Stack

```bash
docker compose up -d --build
docker run --rm --network aeternis_internal -e AETERNIS_URL=http://web \
  -v "$PWD/tests/EndToEnd:/src:ro" -v "$PWD/tests/EndToEnd/screenshots:/out" \
  mcr.microsoft.com/playwright:v1.49.1-noble bash -c \
  'mkdir /work && cp /src/package.json /src/playwright.config.js /src/game.spec.js /work/ && cd /work \
   && npm install --silent && ln -s /out screenshots && npx playwright test'
```

Der Test legt einen echten Spielstand an (Menü → Neues Spiel → Startplatzvorschlag → Gründung → Gebäudeausbau → Sonnensystem → Galaxie → Neuladen), prüft, dass **keine** Konsolen- oder Seitenfehler auftreten, und speichert Screenshots. Ein zweiter Test prüft CSRF-Pflicht und den Heimatplanetenschutz über HTTP. E2E-Läufe hinterlassen Spielstände im Docker-Volume.

## Letzter Lauf (2026-12-21, Version 0.10.1)

| Suite | Ergebnis |
|---|---|
| PHPUnit gesamt | **137 Tests, 37 459 Assertions – alle bestanden** (neu in 0.10.0: `ArchitectureTest` prüft Verkehrssystem und Stufe; neu in 0.9.0: `TownNamesTest` mit 2 Tests, `ApiTest::testRenamePlanetAndTowns`; neu in 0.7.0: `ArchitectureTest` mit 9 Tests; neu in 0.6.0: `StationTest` mit 12 Tests, `StationGeometryTest` mit 4 Tests, `ApiTest::testStationEndpoints`; `HomeworldProtectionTest` um Stationsbau erweitert) (PHP 8.2.24 lokal; im Docker-Test-Image seit 0.2.0 nicht erneut ausgeführt) |
| PHPStan Level 6 (`src`, `bin`, `public/index.php`) | **0 Fehler** |
| `php -l` aller PHP-Dateien | keine Syntaxfehler |
| `node --check` aller Frontend-Module | keine Syntaxfehler |
| JS-Unit (`node:test`) | **42 Tests bestanden** (neu in 0.10.0: `roads-land`, `roads-sea`, `roads-hostile.test.mjs` prüfen das Wegenetz auf neun Welten in drei Stufen, laufen parallel in je etwa 12 s; `transit.test.mjs` mit 3 Tests; 0.10.1: Netztests prüfen auch, dass Fahrzeuge auf der Fahrbahn und über dem Gelände bleiben; 0.9.0: `terrain.test.mjs` auf 10 Tests erweitert um Straßen, Plattformen, Landstraßen, Umgebung; neu in 0.8.0: `terrain.test.mjs` mit 7 Tests; neu in 0.7.0: `colony.test.mjs` mit 7 Tests; 0.6.0: `stationGeometry.test.mjs` mit den gemeinsamen Prüfwerten von Server und Client) |
| Playwright E2E | **2 Tests bestanden**, keine Konsolenfehler (inkl. Nahansicht des Kolonieviertels, seit 0.9.0 Umbenennen von Stadt und Planet, Baukosten-Info mit Wartezeit, Forschungsbaum, Orbitalwerft, leerer Flotten- und Stationsansicht, Stationseditor ohne Station, CSRF-Pflicht). Testlimit seit 0.6.0 240 s statt 120 s: ein Lauf brach bei 120 s am Screenshot der Sonnensystemansicht ab (Software-WebGL), mit längerem Limit 1,5–1,6 min |
| Migration im Stack | `docker compose up -d --build` (0.4.0): Migration 0003 ausgeführt, 63 Definitionen installiert, Integritätsprüfung „ok“; 0.4.1 bis 0.4.5 ohne Schemaänderung neu gebaut (neue Technologien werden beim Start als Definitionen installiert); 0.5.0: Migrationen 0004 und 0005 auf dem bestehenden Volume ausgeführt (eine laufende Erkundungsmission blieb beim Tabellenumbau erhalten), `/api/v1/health` meldet 0.5.0 und Schema 0005; 0.6.0: Migration 0006 auf dem bestehenden Volume ausgeführt (die einzige vorhandene, laufende Erkundungsmission samt Rückkehrereignis blieb beim Tabellenumbau von `fleet_missions` erhalten), `/api/v1/health` meldet 0.6.0 und Schema 0006; 0.9.0: Migration 0007 auf dem bestehenden Volume ausgeführt, Schema 0007; 0.10.0 ohne Schemaänderung, `/api/v1/health` meldet 0.10.0 |
| Visuelle Prüfung | 0.10.1: Ozeanwelt des Spielstands mit den echten Ausbaustufen (Tanklager im Meer) aus drei Blickwinkeln, Güterbahn der Zorathi aus der Nähe. 0.10.0: alle sechs Völker mit ihrem Verkehrssystem bei Tag (Stufe 3–6), Khar'Vok auf Stufe 1 noch mit Straßen, Nachtlichter aus dem Orbit (Terraner, Vaelorianer) und in der Nahansicht (Terraner, Zorathi, Elyndra, Nexus, Khar'Vok), Tagseite ohne Lichthöfe, die Ozeanwelt des Spielstands nachts. Wüstenstadt mit heller Salzpfanne nicht weiter untersucht. 0.9.0: Städte auf Ozean-, Erd-, Eis-, Vulkan- und Wüstenwelt mit allen Völkern außer Vaelorianern, bei Tag und Nacht. Eine Aufnahmeserie im Spielstand brach im Zeitlimit des Skripts nach der zweiten von drei Aufnahmen ab (Software-WebGL). 0.8.0: Landschaft und Städte auf Erd-, Ozean-, Wüsten-, Eis-, Vulkan-, Kristall- und Ödlandwelt, Tag und Nacht, Nahansicht und Orbit, fremde Kolonie; Giftwelt, Supererde und Zwergplanet nur über die Geometrietests. Anfliegen, Anklicken per Mausrad und Verschieben mit einem Skript nachgerechnet, Städteumschalter im Docker-Stack mit danach gelöschter Testwelt. 0.7.0: Kolonieviertel aller sechs Völker bei Tag, für Terraner auch bei Nacht, auf Erd-, Ozean-, Wüsten-, Ödland-, Kristall- und Eiswelt; Baufortschritt der Metallmine (Gerüst, dann neue Stufe ohne Neuladen) im Docker-Stack mit danach gelöschten Testwelten. Zuvor: Entwicklungsstufen 1–8 auf Erd-, Ozean-, Wüsten- und Ödlandwelt sowie die Lebensräume (Landgewinnung, Inseln, Wasserwelt, Kuppeln, Solarparks, Eis) mit einem nicht eingecheckten Playwright-Skript gerendert und begutachtet; Seestädte mit Brücken und Hochhäuser (0.4.2/0.4.3) in hoher Auflösung (1800 px) an einem echten Spielstand-Planeten (Ozeanwelt) und der Wasserwelt geprüft; realistischer Terraner-Stil gegen Standardstil (Stufen 1, 2, 4,5, 5, 8, Inselwelt, Ödland mit Kuppeln) verglichen; Satelliten (Stufe 0, 5, 20) in Vorschaubildern und Flugverkehr (Flugkontrolle 5, Stufe 6) in der Live-Ansicht bei größtem Zoom auf Tag- und Nachtseite geprüft (0.4.4); Nachtverkehr auf einer Landwelt (Stufe 6) mit drei Aufnahmen im Abstand von 0,6 s in 4-facher Vergrößerung auf Bewegung geprüft (0.4.5); aktive Werft (Warteschlange, Hangar, freigeschaltete Typen) über eine abgefangene API-Antwort gerendert, da die Docker-Welt keinen Entwicklermodus hat; Flotten (0.5.0) im Docker-Stack mit per SQL in den Hangar gelegten Schiffen durchgespielt (nicht eingecheckte Playwright-Skripte): Flotten bilden, Erkundung mit Vorschau starten, „Kolonisieren“ aus der Systemansicht mit vorbelegtem Dialog, Kolonie mit mitgebrachten 100 Metall vom Worker gegründet, „Transport hierher“ mit Frachtvorschau; keine Konsolenfehler |
| Docker (0.1.0) | `docker compose up -d --build`: alle Dienste gesund; `/healthz` und `/api/v1/health` 200; DB-Datei über HTTP 404; Worker schloss Bauaufträge ohne Browser ab; `docker compose stop worker` → „Worker kontrolliert beendet“; Backup mit Integrität „ok“ |

## Abdeckung nach Spezifikation (Abschnitt 40)

| Bereich | Tests |
|---|---|
| Universum deterministisch, Koordinaten | `UniverseTest` |
| Wirtschaft, Energie, Lager, Engpässe, Offline-Invarianz | `EconomyTest`, `SimulationTest` |
| Bauwarteschlange, Stornierung, Erstattung, Limits, fehlende Ressourcen | `SimulationTest` |
| Ereignis-Idempotenz, Fehlversuche, Worker-Lease | `SimulationTest` |
| Heimatplanetenschutz (alle Pfade inkl. SQL, Import, Löschung) | `HomeworldProtectionTest`, `HomeworldGuardTest` |
| API: CSRF, Validierung, Besitz, Fehlercodes, vollständiger Spielablauf, Nebel des Krieges, Eignungskonsistenz | `ApiTest` |
| Migrationen, WAL, Rollback, CHECK-Constraint, Backup/Restore | `InfrastructureTest` |
| Übersetzungen vollständig | `I18nCoverageTest`, `tests/js/i18n.test.mjs` |
| Frontend-Formatierung, XSS in Flaggen | `tests/js/*.test.mjs` |
| Entwicklungskurve, Stufenaufstieg mit Meldung | `DevelopmentTest`, `SimulationTest` |
| Technologiebaum: DAG, Verweise, Erreichbarkeit | `TechTreeTest` |
| Forschung: Kosten, Warteschlange, Abbruch, Boni, Freischaltung, Export/Import, API | `ResearchTest`, `ApiTest::testResearchEndpoints` |
| Siedlungen nur auf Land, Rausch-Port deterministisch und im Wertebereich | `tests/js/settlements.test.mjs` |
| Kolonieviertel: jede Stufe sichtbar, jedes Volk eigene Form, feste Bauplätze, Straßennetz, Verkehr je Stufe | `tests/js/colony.test.mjs`, `ArchitectureTest` |
| Wegenetz ohne offene Enden und abgeschnittene Plattformen; Verkehrssysteme und Stufenwechsel | `tests/js/roads-*.test.mjs`, `tests/js/transit.test.mjs` |
| Landschaft und Städte: Relief, ebener Baugrund, Natur je Planetentyp, Wachstum mit der Entwicklung, Höchstzahlen, Straßen, Wasserstädte | `tests/js/terrain.test.mjs` |
| Städte- und Planetennamen, Rechte, Export/Import | `TownNamesTest`, `ApiTest::testRenamePlanetAndTowns`, E2E |
| Raumstationen: Anschlüsse, Kollision, Plätze, Energie, Zahler, Warteschlange, Abriss, Ausbau, Sensoren, Export/Import | `StationTest`, `StationGeometryTest`, `tests/js/stationGeometry.test.mjs`, `ApiTest::testStationEndpoints` |
| Gesamter Spielablauf im Browser | `tests/EndToEnd/game.spec.js` |

## Nicht automatisiert / Grenzen

- Kolonieviertel: Bildrate nur mit Software-WebGL beobachtet (langsam), nicht mit echter Grafikkarte gemessen. Voll ausgebaut sind es etwa 2 000 Fahrzeuge.
- Landschaft und Städte: bis zu 670 000 Dreiecke (0.9.0) bei Qualität `medium` (Stufe 6, gemessen); Bildrate auf echter Grafikkarte ungemessen. Der Wechsel zwischen Städten ist nicht Teil der offiziellen E2E-Suite.
- Stationseditor (3D-Auswahl, Geistermodell, Vorschaubilder) nur im Docker-Stack mit nicht eingecheckten Playwright-Skripten und einer anschließend gelöschten Testwelt geprüft; das offizielle E2E sieht nur leere Stationsansichten, weil ein frischer Spielstand keine Raumstationstechnik hat.
- WebGL nur mit Software-Renderer (SwiftShader) geprüft, nicht mit echter GPU.
- Lasttests mit vielen gleichzeitigen Welten fehlen.
- Unter Windows/XAMPP gibt PHP eine Xdebug-Ladewarnung aus (lokale `php.ini`), die Testergebnisse sind davon nicht betroffen.
