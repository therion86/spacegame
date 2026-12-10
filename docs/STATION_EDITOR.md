# Stationseditor (Phase 3)

**Status:** geplant. Grundlage: Anschlusspunkte in `config/station_modules/station_modules.php`, Tabelle `station_module_instances` (siehe `STATION_SYSTEM.md`). Spezifikation: `writing-block.md` Abschnitt 20.

## Ziel

Interaktiver Three.js-Editor, in dem der Spieler Module an die Station anbaut und das Ergebnis sofort als 3D-Modell sieht.

## Aufbau

- **Mitte:** 3D-Ansicht der Station (Orbit-Kamera, Planet im Hintergrund), Hervorhebung freier Anschlusspunkte passend zum gewählten Modul.
- **Links:** Modulkatalog nach Kategorien (Struktur, Energie, Logistik, Schiffbau, Verteidigung, Industrie, Bevölkerung, Forschung, Handel, Speziesmodule) mit Kosten, Energie, Voraussetzungen.
- **Rechts:** Stationswerte (Energiebilanz, Modulplätze, Integrität, Lager, Andockplätze, Verteidigung, Unterhalt) mit Vorschau der Änderung.
- **Unten:** Bauwarteschlange der Station.

## Technik

- Module als prozedurale Geometrien je Typ (Zylinder, Ringe, Paneele, Gittermasten), Speziesdesign über Materialparameter (Farben, Glanz, Leuchtakzente).
- Platzierung: gewählter Anschlusspunkt des Elternmoduls + Anschlusspunkt des neuen Moduls → Transformation (Normalen antiparallel ausrichten); Rotation in 90°-Schritten um die Anschlussachse.
- Vorab-Prüfung im Client (Kollision, Typen, Energie) **und** verbindliche Prüfung auf dem Server; der Server speichert nur gültige Konfigurationen.
- Instancing für wiederholte Module, LOD für große Stationen, Vorschaubild-Export aus dem Editor.

## Offene Entscheidungen

Freie Platzierung zusätzlich zu Anschlusspunkten; Undo/Redo-Umfang; Teilen von Designs zwischen Stationen (Vorlagen).
