# Stationseditor (Phase 3)

**Status (0.6.0):** umgesetzt in `public/js/views/stations.js` und `public/js/render/station.js`. Die Spielregeln stehen in `STATION_SYSTEM.md`. Spezifikation: `writing-block.md` Abschnitt 20.

## Aufbau

- **Links:** 3D-Ansicht der Station.
  - Ziehen dreht die Kamera um die Station, das Mausrad zoomt.
  - Ein Klick auf ein Modul wählt es aus.
  - Unten sitzt die Werkzeugleiste: Drehen (Taste R), Abbrechen (Esc), Zur Übersicht.
- **Rechts:** drei Reiter, darüber die Wahl des Zahlers (Stationslager oder eine Kolonie im selben System) mit dessen Vorrat, darunter die Bauwarteschlange.
  - **Anbauen:** Modulkatalog nach Kategorien mit Kosten, Bauzeit und Energie. Gesperrte Module zeigen den Grund.
  - **Modul:** Werte, Ausbauen, Ein- und Abschalten, Abreißen.
  - **Station:** Kennwerte, Lager, Ausbaustufe und Umbenennen.

Die Übersicht „Raumstationen“ zeigt jede Station mit Vorschaubild, Stufe, Kennwerten, Lager und laufendem Auftrag. Ohne Station erklärt sie den Weg zur ersten Station.

## Anbauen

1. Ein Modul im Katalog wählen. Freie Anschlusspunkte erscheinen als blaue Kugeln in der 3D-Ansicht und zusätzlich als Liste im Panel (Bedienung ohne 3D-Klick).
2. Einen Punkt wählen. Ein Geistermodell zeigt sofort die Lage: grün, wenn es passt, rot bei einer Durchdringung. Die Rechnung ist dieselbe wie auf dem Server (`core/stationGeometry.js`).
3. Parallel fragt der Client `POST /stations/{id}/module-plan` ab. Die Vorschau zeigt:
   - Kosten und Bauzeit
   - Energie vorher und nachher, Modulplätze, geänderte Kennwerte
   - Warnungen, z. B. Energiemangel nach der Fertigstellung, und Fehlmengen
4. „Drehen“ wählt die nächste Vierteldrehung um die Anschlussachse; „Bauen“ erteilt den Auftrag.

Der Server ist verbindlich: Er rechnet Lage und Kollision selbst nach und speichert nur gültige Konfigurationen.

## Darstellung

- **Module:** prozedurale Geometrie je `visual.shape`, zum Beispiel:
  - Kern als Druckzylinder mit Ringen und Andockstutzen
  - Korridor als Röhre
  - Träger als Gitter
  - Solarflügel
  - Reaktor mit Leuchtband, Fusionsring
  - Lager, Tanks, Turm, Schildkugel, Förderkegel, Sammeltrichter, Sensorschüssel
- **Speziesdesign:** Rumpfton, Rundung (Segmentzahl) und Lichtfarbe je Spezies. Akzente und Energieleuchten in den Imperiumsfarben.
- **Zustand:**
  - im Bau: Drahtgitter
  - ohne Energie oder abgeschaltet: gedunkelt, ohne Leuchten
  - ausgewählt: gelber Rahmen
- **Vorschaubilder:** eine gemeinsame WebGL-Instanz rendert ein statisches Bild. Es wird im Speicher und in `localStorage` unter `config_hash` abgelegt, also nur bei sichtbaren Änderungen neu gerendert.

## Offen

Freie Platzierung neben Anschlusspunkten, Undo/Redo, Designvorlagen, Instancing und LOD für sehr große Stationen, Planet im Hintergrund der Editoransicht.
