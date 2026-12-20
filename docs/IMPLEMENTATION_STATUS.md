# Umsetzungsstand

Stand: 2026-12-20, Version 0.10.0.

Legende: **Getestet** = implementiert und durch automatisierte Tests abgedeckt · **Implementiert** = vorhanden, nur manuell/indirekt geprüft · **In Entwicklung** · **Geplant** · **Fehlerhaft** · **Bewusst zurückgestellt**

## Infrastruktur (Phase 0)

| Bereich | Status | Nachweis |
|---|---|---|
| Docker Compose (web, app, worker, migrate, backup) | Getestet | `docker compose up -d --build`, Healthchecks grün, E2E gegen Stack |
| nginx als einziger öffentlicher Dienst, Sicherheitsheader, CSP | Getestet | E2E ohne Konsolenfehler; `.sqlite` → 404 |
| PHP-FPM nicht veröffentlicht | Getestet | `docker compose ps` (nur 9000/tcp intern) |
| Worker mit Lease, Signalbehandlung, Nachverarbeitung | Getestet | `SimulationTest::testWorkerLeaseIsExclusive`; Docker: kontrolliertes Beenden, Ereignisse ohne Browser verarbeitet |
| SQLite WAL, Busy-Timeout, FK, Retry, Rollback | Getestet | `InfrastructureTest` |
| Versionierte Migrationen mit Prüfsumme | Getestet | `InfrastructureTest::testMigrationsAreIdempotentAndChecksummed` |
| Sicherung, Rotation, Wiederherstellung | Getestet | `InfrastructureTest::testBackupAndRestoreRoundTrip`; Docker-Lauf von Backup und Restore |
| API-Grundstruktur, CSRF, Ratenlimit, Idempotenz, Fehlercodes | Getestet (Ratenlimit: Implementiert) | `ApiTest` |
| Passwortkonten (Registrierung/Anmeldung) | Implementiert | API vorhanden, nur Besitzprüfung getestet; keine Oberfläche |
| HTTPS | Implementiert (Vorlage) | `docker/nginx/https.conf.example`, nicht im Betrieb getestet |

## Spielbares Fundament (Phase 1)

| Bereich | Status | Nachweis |
|---|---|---|
| Hauptmenü, Spielstandliste, Löschen | Getestet | E2E, `ApiTest` |
| Export/Import von Spielständen | Getestet | `ApiTest`, `HomeworldProtectionTest` |
| Neues Spiel: Namen, Spezies, Flagge, Farben, Schwierigkeit, Tempo, Seed | Getestet | E2E, `ApiTest::testValidationErrors` |
| Prozedurales Universum (16 Galaxien, ~130 000 Systeme) | Getestet | `UniverseTest` |
| Planeten-DNA (Physik, Vorkommen, Felder, Monde, Ringe, Darstellung) | Getestet | `UniverseTest::testBodiesHaveConsistentDna` |
| Freie Heimatweltwahl inkl. Vorschlag | Getestet | E2E, `ApiTest::testSectorSuitabilityMatchesSystemEligibility` |
| Sechs Spezies mit Modifikatoren und Bewohnbarkeit | Getestet | `EconomyTest`, `HomeworldGuardTest` |
| WebGL-Planetenrenderer | Implementiert | E2E-Screenshots (Software-WebGL); keine Pixeltests |
| Verkehrssysteme je Volk (Straße, Dammweg, Leuchtspur, Magnetschiene, Güterbahn, Kristallpfad) mit Wechsel nach Entwicklungsstufe; zusammenhängendes Wegenetz ohne offene Enden; Stadtlichter mit Lichthöfen | Getestet (Netz, Systeme, Stufenwechsel); Optik: Implementiert | `tests/js/roads-*.test.mjs`, `tests/js/transit.test.mjs`, `ArchitectureTest`; alle sechs Völker bei Tag und Nacht, Nahansicht und Orbit mit nicht eingecheckten Playwright-Skripten begutachtet |
| Städtenamen erzeugt und änderbar, Planet umbenennen | Getestet | `TownNamesTest`, `ApiTest::testRenamePlanetAndTowns`, E2E |
| Landschaft und Städte in 3D: Geländerelief, Natur je Planetentyp, Wohnhäuser je Volk, Straßen, Wasserstädte, Anpassung an die Umgebung, Nahansicht aller Städte | Getestet (Geometrie, Verteilung, Planetentypen); Optik und Navigation: Implementiert | `tests/js/terrain.test.mjs`, E2E; acht Ansichten und die Navigation mit nicht eingecheckten Playwright-Skripten geprüft |
| Kolonieviertel: 3D-Gebäude je Stufe und Volk, Baustellen, Verkehr, Nahansicht, Gebäudekarten | Getestet (Geometrie, Bebauungsplan, Straßennetz, Verkehrsmenge, Nahansicht); Optik: Implementiert | `tests/js/colony.test.mjs`, `ArchitectureTest`, E2E; alle sechs Völker mit einem nicht eingecheckten Playwright-Skript begutachtet |
| Lebende Planeten: Entwicklungswert, Siedlungen an Land und auf See, umweltabhängige Bebauung (Landgewinnung, Kuppeln, Solarparks, Eisstädte), Siedlungsstil je Volk (realistisch für Terraner), Seeplattformen mit Brücken, Hochhäuser mit Schatten und Warnlichtern, Stadtlichter, Felder, Straßen, Satelliten nach Satellitentechnik, Flugverkehr nach Flugkontrolle und fließender Nachtverkehr auf Autobahnen (Terraner), Orbitalring | Implementiert | `DevelopmentTest`, `SimulationTest::testStageUpCreatesNotificationAndViewShowsDevelopment`, `tests/js/settlements.test.mjs`; Optik visuell geprüft (Software-WebGL) |
| Forschung: Technologiebaum (DAG-Prüfung), imperiumsweite Warteschlange, Forschungspunktevorrat, Boni, Freischaltungen, Flugkontrolle (5 Stufen, Voraussetzung der Raumfahrt) und Satellitentechnik (20 Stufen) mit sichtbarer Infrastruktur | Getestet | `TechTreeTest`, `ResearchTest`, `ApiTest::testResearchEndpoints`, E2E (Baumansicht) |
| Orbitalwerft und erste Schiffe: 5 Schiffstypen, Werftwarteschlange, Einzelauslieferung in den Hangar, Stornierung mit Teilerstattung, Export/Import | Getestet | `ShipyardTest`, `SimulationTest::testFollowUpEventsRunInSamePassAndInTimeOrder`, `ApiTest::testShipyardEndpoints`, `ships.test.mjs`, E2E (Werftansicht) |
| Flotten und Missionen: Bilden aus dem Hangar, Teilen, Vereinen, Umbenennen, Auflösen; Erkundung, Transport, Stationierung, Kolonisierung mit Vorschau (Flugzeit, Treibstoff, Fracht, Risiken), Rückruf, Offline-Aufholen, Missionsprotokoll, Export/Import; Ziele aus System- und Sektoransicht vorschlagen | Getestet | `FleetTest`, `ApiTest::testFleetEndpoints`, `HomeworldProtectionTest::testFleetsCannotColonizeOrSupplyForeignHomeworlds`, E2E (leere Flottenansicht, CSRF); Ablauf mit Schiffen im Docker-Stack visuell geprüft |
| Raumstationen (Phase 3, Schritt 1): Gründung per Konstruktionsschiff (Mission „Stationsbau“, Bausatz beim Start), 16 Module mit Anschlusspunkten, serverseitige Platzierungsprüfung (Kollision, Typen, Plätze, Technik, Orbit), Energie mit Priorität, Bauwarteschlange mit Zahlerwahl und Stornierung, Modulausbau, Abschalten, Abriss, Ausbaustufen 1–7, Förderung ins Stationslager, Sensoren, Export/Import | Getestet | `StationTest`, `StationGeometryTest`, `stationGeometry.test.mjs`, `ApiTest::testStationEndpoints`, `HomeworldProtectionTest`, E2E (Navigation, leere Ansichten) |
| Stationseditor (Three.js) und Stationsübersicht mit Vorschaubildern: Geistermodell, Drehen, Planvorschau, Modul- und Stationsreiter, Speziesgestaltung, Bauzustände | Implementiert | Im Docker-Stack mit einer Testwelt per Playwright durchgespielt (Anbauen, Bauauftrag, Stationsreiter, Stationsbau über Systemansicht und Flottendialog), keine Konsolenfehler; keine Pixeltests |
| Baukosten-Info (Ressourcenname, Fehlmenge, Wartezeit bis leistbar) | Getestet | E2E (Hover mit genug Vorrat und mit Fehlmenge, Screenshots `06b`/`06c`) |
| Tag/Nacht in Weltzeit, Ortszeit der Hauptstadt, Einstellung Planetenrotation | Implementiert | E2E-Screenshot Übersicht; Stundenwinkel-Rechnung ohne eigenen Test |
| Heimatplanetenschutz (Logik + Trigger, alle Pfade) | Getestet | `HomeworldProtectionTest`, `HomeworldGuardTest`, API/E2E |
| Ressourcen, Energie, Lager, Engpässe | Getestet | `EconomyTest` |
| 16 Gebäude, Voraussetzungen, Felder | Getestet | `EconomyTest`, `SimulationTest`, E2E |
| Bauwarteschlange, Stornierung, Erstattung | Getestet | `SimulationTest` |
| Echtzeit- und Offline-Fortschritt | Getestet | `SimulationTest`, Docker-Worker |
| Spielbildschirm: Übersicht, Planeten, Ressourcen, Gebäude, Sonnensystem, Galaxie, Universum, Meldungen, Einstellungen | Implementiert | E2E (Übersicht, Gebäude, Sonnensystem, Galaxie); Ressourcen, Universum, Meldungen, Einstellungen nur manuell im Code geprüft |
| Nebel des Krieges | Getestet | `ApiTest::testFogOfWarHidesUndiscoveredBodies` |
| Entwicklungsmodus (Zeitsprung) | Getestet | `SimulationTest::testDevAdvanceRequiresDevMode`, `ApiTest` |
| Deutsche Oberfläche mit i18n-System | Getestet | `I18nCoverageTest`, JS-Test |

## Spätere Phasen

| Bereich | Status |
|---|---|
| Raumstationen: Andocken von Flotten, Abholen aus dem Stationslager, Reparatur | Geplant (Phase 3, nächste Schritte) |
| Stationsunterhalt und Personal, weitere Modulkategorien | Geplant (Phase 4/6) |
| Schiffsunterhalt und Besatzung | Geplant (Phase 4, mit Bevölkerung) |
| Weitere Flottenmissionen (Patrouille, Eskorte, Bergbau), Flotten auf den Karten | Geplant (Phase 3–5) |
| Bevölkerung, Handel, KI-Imperien, Diplomatie | Geplant (Phase 4) |
| Kampf, Invasion, Spionage (Schutzregeln dafür bereits Getestet) | Geplant (Phase 5) |
| Speziesmechaniken, Terraforming | Geplant (Phase 6) |
| Megastrukturen, Endgame | Geplant (Phase 7) |
| Sounddesign | Bewusst zurückgestellt (Phase 8) |
| Optionale KI-Bildgenerierung | Bewusst zurückgestellt (Tabelle `generated_assets` vorbereitet) |
| Weitere Sprachen | Bewusst zurückgestellt (i18n-Struktur vorhanden) |
| Mehrspieler | Bewusst zurückgestellt (Konten und Besitzprüfung vorbereitet) |

## Fehlerhaft / bekannte Mängel

Keine bekannten fehlschlagenden Tests. Bekannte Schwächen:

- Sonnensystemansicht: bei 12 Planeten und schmalem Fenster überlappen Ringplaneten und Beschriftungen.
- Vorschaubilder werden ohne GPU (Software-WebGL) langsam erzeugt.
- Die Ratenbegrenzung ist sitzungsbasiert; ohne Cookie wird je Anfrage eine neue Sitzung angelegt (für Mehrspieler auf IP/Konto umstellen).
- E2E-Läufe legen Spielstände im Docker-Volume an und räumen sie nicht auf.
- Balancing ist ungetestet über lange Spielzeiten (siehe `BALANCING.md`).
