# Roadmap

Gemäß `writing-block.md` Abschnitt 39. Jede Phase liefert einen lauffähigen, getesteten Stand.

| Phase | Inhalt | Stand |
|---|---|---|
| 0 – Technische Grundlage | Projektstruktur, Docker Compose, nginx, PHP-FPM, Worker, SQLite, Migrationen, API, Entwicklungs- und Testumgebung, Doku | **abgeschlossen (0.1.0)** |
| 1 – Spielbares Fundament | Hauptmenü, neuer Spielstand, Speziesauswahl, freie Heimatweltwahl, prozedurales Startsystem, Planetenrenderer, persistenter Heimatplanet, Heimatplanetenschutz, Ressourcenproduktion, Energie, erste Gebäude, Bauwarteschlangen, Offline-Fortschritt, Hauptnavigation | **abgeschlossen (0.1.0)** |
| 2 – Raumfahrt und Kolonisierung | Forschung, Technologiebaum, Schiffswerft, erste Schiffe, Flottenmissionen, Erkundung, Kolonisierung, Ressourcenübertragung (Sonnensystem- und Galaxieansicht existieren bereits) | **abgeschlossen (0.5.0)** – Forschung (0.3.0), Orbitalwerft (0.4.0), Flotten und Missionen (0.5.0); Unterhalt folgt mit Phase 4 |
| 3 – Raumstationen | Kern, Modulkatalog, Anschlüsse, Three.js-Editor, sichtbare Erweiterungen, Energie, Lager, Andocken, Reparaturen, Aufwertungen, Persistenz, Vorschaubilder | **in Arbeit** – Schritt 1 (0.6.0): Gründung per Konstruktionsschiff, 16 Module, Anschlüsse, 3D-Editor, Energie, Lager, Förderung, Sensoren, Ausbau, Abriss, Ausbaustufen, Vorschaubilder, Export/Import; offen: Andocken, Reparatur, Unterhalt |
| 4 – Wirtschaft und lebendiges Universum | Bevölkerung, Produktionsketten, Spezialisierung, Märkte, Handelsrouten, KI-Imperien, KI-Stationen, Diplomatie | geplant |
| 5 – Militärische Konflikte | Schiffssystem, Formationen, Kampfsimulation, planetare und Stationsverteidigung, Kampfberichte, Animationen, Invasionen, Trümmer, Spionage, Modulreparatur | geplant |
| 6 – Asymmetrische Spezies | Speziesmechaniken, -designs, -gebäude, -module, erweiterte Diplomatie, Terraforming, Koloniewachstum, Expeditionen, Archäologie | geplant |
| 7 – Großprojekte und Endgame | Megawerften, Kapitalschiffe, Titanen, Megastrukturen, Dyson-Schwärme, Sprungtore, intergalaktische Expansion, künstliche Welten | geplant |
| 8 – Qualität und Betrieb | Performance, SQLite-Optimierung, Balancing, Sound, Tests, Backup/Restore (Grundlage vorhanden), Spielstandmigration, Sicherheitsprüfung, Mehrspieler-Vorbereitung | laufend |

## Nächste konkrete Schritte (Phase 3)

1. ~~Konstruktionsschiff gründet Station (Mission `construct`), Kern als Bauauftrag~~ (0.6.0).
2. ~~Modulkatalog mit Anschlusspunkten, serverseitige Prüfung (Kollision, Typen, Plätze, Energie, Technik, Orbit)~~ (0.6.0, siehe `STATION_SYSTEM.md`).
3. ~~Ereignisgesteuerte Bauwarteschlange, Ausbau, Abschalten, Abriss, Ausbaustufen~~ (0.6.0).
4. ~~Three.js-Editor mit Geistermodell und Vorschaubildern je `config_hash`~~ (0.6.0, siehe `STATION_EDITOR.md`).
5. Flotten docken an Stationen an und laden aus dem Stationslager; Andockplätze begrenzen das.
6. Reparatur und Strukturschäden (Grundlage für Phase 5), Unterhalt mit Phase 4.
7. Weitere Modulkategorien (Schiffbau, Handel, Bevölkerung, Speziesmodule) und Designvorlagen.
