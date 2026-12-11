# Roadmap

Gemäß `writing-block.md` Abschnitt 39. Jede Phase liefert einen lauffähigen, getesteten Stand.

| Phase | Inhalt | Stand |
|---|---|---|
| 0 – Technische Grundlage | Projektstruktur, Docker Compose, nginx, PHP-FPM, Worker, SQLite, Migrationen, API, Entwicklungs- und Testumgebung, Doku | **abgeschlossen (0.1.0)** |
| 1 – Spielbares Fundament | Hauptmenü, neuer Spielstand, Speziesauswahl, freie Heimatweltwahl, prozedurales Startsystem, Planetenrenderer, persistenter Heimatplanet, Heimatplanetenschutz, Ressourcenproduktion, Energie, erste Gebäude, Bauwarteschlangen, Offline-Fortschritt, Hauptnavigation | **abgeschlossen (0.1.0)** |
| 2 – Raumfahrt und Kolonisierung | Forschung, Technologiebaum, Schiffswerft, erste Schiffe, Flottenmissionen, Erkundung, Kolonisierung, Ressourcenübertragung (Sonnensystem- und Galaxieansicht existieren bereits) | **abgeschlossen (0.5.0)** – Forschung (0.3.0), Orbitalwerft (0.4.0), Flotten und Missionen (0.5.0); Unterhalt folgt mit Phase 4 |
| 3 – Raumstationen | Kern, Modulkatalog, Anschlüsse, Three.js-Editor, sichtbare Erweiterungen, Energie, Lager, Andocken, Reparaturen, Aufwertungen, Persistenz, Vorschaubilder | Datenmodell vorbereitet |
| 4 – Wirtschaft und lebendiges Universum | Bevölkerung, Produktionsketten, Spezialisierung, Märkte, Handelsrouten, KI-Imperien, KI-Stationen, Diplomatie | geplant |
| 5 – Militärische Konflikte | Schiffssystem, Formationen, Kampfsimulation, planetare und Stationsverteidigung, Kampfberichte, Animationen, Invasionen, Trümmer, Spionage, Modulreparatur | geplant |
| 6 – Asymmetrische Spezies | Speziesmechaniken, -designs, -gebäude, -module, erweiterte Diplomatie, Terraforming, Koloniewachstum, Expeditionen, Archäologie | geplant |
| 7 – Großprojekte und Endgame | Megawerften, Kapitalschiffe, Titanen, Megastrukturen, Dyson-Schwärme, Sprungtore, intergalaktische Expansion, künstliche Welten | geplant |
| 8 – Qualität und Betrieb | Performance, SQLite-Optimierung, Balancing, Sound, Tests, Backup/Restore (Grundlage vorhanden), Spielstandmigration, Sicherheitsprüfung, Mehrspieler-Vorbereitung | laufend |

## Nächste konkrete Schritte (Phase 2)

1. ~~Migration 0002 Forschung: `technology_definitions`, `empire_technologies`, `research_orders`~~ (0.3.0). Schiffe und Flotten bekommen eine eigene Migration.
2. ~~Forschung: Technologiebaum in `config/technologies/`, Forschungspunkte verbrauchen, Freischaltung `fusion_power` → Fusionskraftwerk~~ (0.3.0, siehe `RESEARCH.md`).
3. ~~Schiffswerft-Gebäude und erste Schiffstypen (Kolonieschiff, Sonde, Transporter, Konstruktionsschiff)~~ (0.4.0, siehe `SHIPS.md`; zusätzlich Aufklärer, Hangar je Kolonie, Migration 0003).
4. ~~Flottenbewegung als Ereignisse (Abflug/Ankunft) mit Entfernungen aus `UniverseGenerator::distanceLy`~~ (0.5.0, siehe `FLEETS.md`).
5. ~~Erkundung erweitert `discovered_objects`; Kolonisierung legt normale Kolonien an (ohne Heimatplanetenstatus)~~ (0.5.0).
6. ~~Ressourcentransport zwischen Kolonien über Flotten-Ledger~~ (0.5.0, Transport und Stationierung).
7. ~~Tests für jeden neuen Pfad, insbesondere Besitzregeln~~ (`FleetTest`, `HomeworldProtectionTest`).
