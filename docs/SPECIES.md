# Spezies

Sechs eigenständig entworfene, spielbare Zivilisationen. Definition: `config/species/species.php` (Name, Kurzname, Zusammenfassung, Hintergrund, Modifikatoren, Bewohnbarkeit je Planetentyp, Schwerkraft-/Temperaturbereich, Farben, Designsprache, geplante Spezialgebäude/-schiffe/-module).

| ID | Name | Modifikatoren (Phase 1 wirksam **fett**) | Bevorzugte Welten | Schwerkraft | Temperatur |
|---|---|---|---|---|---|
| `terran` | Terranische Union | **Forschung +15 %**, Handel +15 %, Kolonisierung +10 %, Waffen −10 % | erdähnlich, Ozean, Supererde | 0,5–1,6 g | 230–320 K |
| `kharvok` | Khar'Vok-Imperium | Waffen +25 %, Panzerung +20 %, Bodenkampf +15 %, **Forschung −20 %**, Flottenunterhalt +15 % | Wüste, Supererde, Vulkan | 0,8–2,2 g | 270–380 K |
| `vaelorian` | Vaelorianisches Direktorat | Spionage +30 %, Antrieb +20 %, Tarnung +20 %, Bevölkerungswachstum −15 % | Ozean, erdähnlich, Eis | 0,4–1,3 g | 210–300 K |
| `nexus` | Nexus-Kollektiv | **Industrie +30 %**, **Bergbau +20 %**, **Energiebedarf +50 %**, kein Nahrungsbedarf | Ödland, Kristall, Vulkan | 0,1–3,0 g | 60–650 K |
| `zorathi` | Zorathi-Handelskonsortium | Handel +30 %, Frachtraum +40 %, Handelsgebühren −20 %, Angriff −20 % | Wüste, erdähnlich | 0,5–1,5 g | 260–360 K |
| `elyndra` | Elyndra | Schilde +35 %, **Energieeffizienz +25 %**, fortgeschrittene Forschung +20 %, Schiffskosten +30 %, Bevölkerungswachstum −25 % | Kristall, Eis, erdähnlich | 0,3–1,4 g | 180–300 K |

Modifikatoren wirken über `Species\Modifiers` additiv und begrenzt. In Phase 1 greifen Bergbau (`mining_output`), Industrie (`industry_output`), Forschung (`research_output`, Forschungslabor), Energieerzeugung (`energy_output`) sowie Energiebedarf/-effizienz auf Gebäude mit passendem `modifier`. Kampf-, Handels- und Spionageboni sind gespeichert und werden mit den jeweiligen Systemen aktiv (Phasen 2–6).

`settlement_style` (optional) wählt die Darstellung der Städte auf Planeten: `realistic` (Terraner) oder Standard; siehe `GRAPHICS.md`.

`architecture` (Pflicht) legt fest, wie das Volk seine Koloniegebäude baut: `form` (Bauform), `vehicle` (Fahrzeugtyp), Farben für Wand, Sockel, Dach, Akzent, Glas, Leuchten, Fensterlicht, Platz und Straße sowie `smoke` (Rauchfarbe, `null` = raucharm). `Species\Architecture` prüft die Angaben beim Laden.

| Volk | Bauform | Fahrzeug |
|---|---|---|
| Terraner | `block`: helle Quader, Glasfassaden, blaue Bänder | `rover` |
| Khar'Vok | `bastion`: gedrungene Festungen mit Strebepfeilern und Glutschlitzen | `crawler` |
| Vaelorianer | `blade`: dunkle, geneigte Klingen mit grünen Lichtkanten | `glider` |
| Nexus | `cube`: versetzte Würfel aus Schwarzmetall mit kalten Lichtfugen | `cube` |
| Zorathi | `depot`: gestapelte Frachtmodule, Tonnendächer, Goldkuppeln | `hauler` |
| Elyndra | `crystal`: silberne Kristallnadeln mit violettem Kern | `shard` |

## Bewohnbarkeit

Siehe `UNIVERSE_GENERATION.md`. Synthetische Spezies (Nexus) sind gegenüber Strahlung weitgehend unempfindlich. Die Heimatweltwahl verlangt eine Bewohnbarkeit von mindestens 55 % für die gewählte Spezies.

## Asymmetrische Mechaniken (geplant, Phase 6)

Spezialgebäude, -schiffe und -stationsmodule sind je Spezies beschrieben (`special_buildings`, `special_ships`, `special_modules`) und werden in Phase 6 spielmechanisch umgesetzt.
