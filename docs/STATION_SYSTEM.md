# Raumstationen (Phase 3)

**Status:** Datenmodell und erste Moduldefinitionen vorhanden; Spiellogik, Bau und Editor sind **geplant** (Phase 3). Spezifikation: `writing-block.md` Abschnitte 18–20.

## Konzept

Raumstationen sind eigenständige Objekte im Raum – keine Planetengebäude. Sie haben Position, Eigentümer, Namen, Speziesdesign, Entwicklungsstufe (1 Außenposten … 7 Zitadelle; 4/8/16/24/40/64/96 Modulplätze), Kern, Module, Energie, Ressourcenbestände, Personal, Verteidigung, Andockkapazität, Unterhalt, strukturelle Integrität und ein individuelles 3D-Modell aus ihren Modulen.

## Bereits umgesetzt (0.1.0)

| Baustein | Ort |
|---|---|
| Tabelle `stations` (Welt, Imperium, Koordinate, Orbitkörper, Name, Speziesdesign, Stufe 1–7 per CHECK, Kerntyp, Integrität, Konfigurations-Hash) | `0001_initial_schema.sql` |
| Tabelle `station_module_instances` (Definition, Elternmodul, Anschlusspunkt, Position/Rotation, Modulstufe, Baustatus, Zustand, Betriebsstatus, Designversion; eindeutiger Anschluss je Elternmodul/Punkt) | ebenda |
| Moduldefinitionen mit Kosten, Bauzeit, Energie, Struktur, Abmessungen und **Anschlusspunkten** (Position, Normale, Typ): Außenposten-Kern, Verbindungskorridor, kleine Solarpaneele, Andockarm, Laserturm | `config/station_modules/station_modules.php` |
| Tabelle `station_module_definitions`, wird bei der Migration befüllt | `App::installDefinitions` |
| Ressourcenhalter `station` im Ledger | `resource_balances.holder_type` |
| Navigationseinträge „Raumstationen“, „Stationseditor“ (als P3 markiert) | `views/game.js` |

## Geplante Umsetzung

1. **Bau:** Konstruktionsschiff (Phase 2) setzt Kern im Orbit/an strategischer Position; Kosten über Ledger, Fertigstellung als Ereignis `station.module_complete`.
2. **Module:** Anbau an freie, typkompatible Anschlusspunkte; serverseitige Prüfung von Kollision (Bounding Boxes aus `dimensions`), Energiebilanz, Modulplätzen je Stufe, Voraussetzungen. Konfigurationen werden versioniert (`design_version`, `config_hash`).
3. **Simulation:** Stationen werden wie Kolonien analytisch fortgeschrieben (`Settlement` mit Stationskontext); Energie- und Unterhaltsdefizite schalten Module offline.
4. **Kampf (Phase 5):** Modulschäden, Reparatur, Verteidigungswerte.
5. **Vorschaubilder:** aus dem 3D-Modell, gespeichert über `generated_assets`.

## Testplan (Abschnitt 40)

Anschluss nur an freie, kompatible Punkte; keine Überlappung; Energiebilanz; Modulplatzgrenze je Stufe; Persistenz und Wiederherstellung der Konfiguration; Abbau mit Erstattung; Besitz- und Schutzregeln analog zu Kolonien.
