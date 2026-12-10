# Spieldesign

## Vision

AETERNIS ist ein persistentes 4X-Weltraum-Strategiespiel für Desktop-Browser: erkunden, expandieren, ausbeuten, auslöschen – in einem riesigen prozeduralen Universum, das in Echtzeit weiterläuft. Die Welt soll sichtbar wachsen: Kolonien leuchten nachts heller, Stationen bekommen neue Module, Planeten verändern sich durch Terraforming.

## Spielfluss Phase 1

1. **Hauptmenü** – Spielstände fortsetzen, löschen, importieren; neues Spiel.
2. **Zivilisation** – Spielstand- und Imperiumsname, Spezies (mit Hintergrund, Stärken, Schwächen, bevorzugten Welten), Flagge (Symbol, Muster), Primär-/Sekundärfarbe, KI-Schwierigkeit, Geschwindigkeit, Seed.
3. **Heimatweltwahl** – Galaxieliste → Galaxiekarte (Dichte) → Sektor (Systeme, grün = geeignete Welten) → Sonnensystem (Bahnen, habitable Zone, Körperliste) → Planet (3D-Vorschau, Bewohnbarkeit mit Begründungen, Physik, Vorkommen). „Geeigneten Startplatz vorschlagen“ springt zu einem passenden System.
4. **Gründung** – Kolonie mit Startgebäuden und -beständen, Heimatsystem und Nachbarn entdeckt, Heimatplanet dauerhaft geschützt.
5. **Spielbildschirm** – oben Ressourcenleiste mit Echtzeit-Interpolation, links Hauptnavigation (alle späteren Bereiche sichtbar, als „Pn“ markiert), Mitte Ansicht, rechts Bauaufträge und Meldungen, unten Koloniestreifen.
6. **Ausbau** – Gebäude errichten/ausbauen, Energie und Lager im Blick behalten, Warteschlange planen. Fortschritt läuft weiter, wenn der Browser geschlossen ist.

## Ansichten im Spiel

| Ansicht | Inhalt |
|---|---|
| Übersicht | großer interaktiver Planet, Status, Produktion je Stunde, Planetendaten, Vorkommen |
| Planeten | Kolonien des Imperiums mit Vorschaubild |
| Ressourcen | Bestände, Raten, Lager, Füllzeit; Gebäudeleistung mit Auslastung |
| Gebäude | Katalog nach Kategorien, Wirkung der nächsten Stufe, Kosten, Bauzeit, Voraussetzungen |
| Sonnensystem | Heimatsystem mit Körperdetails |
| Galaxie | Dichtekarte mit eigenen/erkundeten Sektoren |
| Universum | 16 Galaxien |
| Meldungen | Ereignisprotokoll |
| Einstellungen | Grafikqualität, UI-Skalierung, Export, Zeitsprung (Entwicklungsmodus) |

## Grundregeln

- Freie Heimatweltwahl, aber nur auf geeigneten Welten (Bewohnbarkeit ≥ 55 %, ≥ 100 Felder).
- Heimatplanet ist unantastbar (`HOMEWORLD_PROTECTION.md`).
- Alle Werte kommen aus der Simulation; die Oberfläche interpoliert nur zwischen Serverständen.

## Später

Die vollständige Spielvision (Raumfahrt, Stationen, Handel, Diplomatie, KI-Imperien, Kampf, Megastrukturen) ist in `writing-block.md` beschrieben und in `ROADMAP.md` auf Phasen verteilt.
