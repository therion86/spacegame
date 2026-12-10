# Wirtschaft

Definitionen: `config/resources/resources.php`, `config/buildings/buildings.php`, Parameter: `config/balance/balance.php`. Code: `src/Economy/`, `src/Buildings/`.

## Ressourcen

| Kategorie | Ressourcen | Lagerklasse |
|---|---|---|
| Grundstoffe | Metall, Kristalle, Nahrung, seltene Erden, Biomasse (ab Phase 4) | fest |
| | Wasser, Deuterium | flüssig |
| | Edelgase | gasförmig |
| Verarbeitet | Legierungen, Mikrochips, Verbundwerkstoffe (P4), Hochtechnologie (P4) | fest |
| | Treibstoff (P2) | flüssig |
| | Antimaterie (P7) | exotisch |
| Kapazität | Forschungspunkte (werden erzeugt; Verwendung ab Phase 2) | – |
| Währung | Credits (Imperiumskonto) | – |

Bestände werden je Halter gebucht (`resource_balances`: Kolonie, Station, Flotte, Imperium) und jede Änderung im Journal `resource_transactions` protokolliert.

## Produktion je Gebäude

```
Produktion/h = Basis × Stufe × 1,10^(Stufe−1) × Planetenfaktor × (1 + Speziesmodifikator) × Laufgrad × Geschwindigkeit
```

- **Planetenfaktor:** Vorkommen der Ressource (Minen), Sonneneinstrahlung (Solar), geologische Aktivität × 2 (Geothermie).
- **Laufgrad** = Energieeffizienz × Rohstoffverfügbarkeit.
- **Energie:** Erzeuger liefern `Basis × Skalierung × Faktoren`; Verbraucher benötigen `|Basis| × Skalierung × Energiebedarfsfaktor`. Effizienz = min(1, Erzeugung / Bedarf) und wirkt auf alle Verbraucher.
- **Rohstoffdrosselung:** Ist ein Eingangsrohstoff leer und reicht der Zufluss nicht, laufen Verbraucher nur anteilig (Fixpunkt mit 3 Iterationen). Dadurch fallen Bestände nie unter null.
- **Kolonieverwaltung:** Grundversorgung unabhängig von Energie: Metall 30, Kristalle 15, Wasser 15, Nahrung 15 je Stunde und 20 Energie – zusammen mit dem Heimatplanetenschutz bleibt die Produktionsfähigkeit immer erhalten.

## Lager

`Kapazität = Basis × 1,6^(Stufe Lagergebäude)` je Lagerklasse: fest 12 000, flüssig 8 000, gasförmig 3 000, exotisch 50. Lagerhaus erhöht feste, Tanklager flüssige und gasförmige Kapazität.

## Gebäude (Phase 1)

| Gebäude | Kategorie | Wirkung (Stufe 1) | Voraussetzung |
|---|---|---|---|
| Kolonieverwaltung | Entwicklung | Grundversorgung, +10 % Bautempo je Stufe | – |
| Metallmine | Rohstoffe | +40 Metall, −10 Energie | – |
| Kristallmine | Rohstoffe | +25 Kristalle, −10 Energie | – |
| Wasserförderanlage | Rohstoffe | +30 Wasser, −8 Energie | – |
| Gasförderanlage | Rohstoffe | +8 Edelgase, −12 Energie | Verwaltung 2, Edelgasvorkommen |
| Raffinerie für seltene Erden | Rohstoffe | +6 seltene Erden, −18 Energie | Metall- und Kristallmine 3 |
| Solarkraftwerk | Energie | +22 Energie × Einstrahlung | – |
| Geothermiekraftwerk | Energie | +34 Energie × Geologie | Verwaltung 2, Geologie ≥ 0,25 |
| Fusionskraftwerk | Energie | +120 Energie, −10 Deuterium | Synthetisierer 5, Technologie (Phase 2) |
| Deuterium-Synthetisierer | Industrie | +10 Deuterium, −20 Wasser | Wasserförderung 2 |
| Hydroponikfarm | Bevölkerung | +25 Nahrung, −10 Wasser | Wasserförderung 1 |
| Legierungswerk | Industrie | +10 Legierungen, −40 Metall | Metallmine 5 |
| Chipfabrik | Industrie | +4 Mikrochips, −20 Kristalle, −4 seltene Erden | Kristallmine 5, Raffinerie 1 |
| Forschungslabor | Forschung | +8 Forschungspunkte | Verwaltung 2 |
| Lagerhaus | Logistik | Lager fest × 1,6 je Stufe | – |
| Tanklager | Logistik | Lager flüssig/gas × 1,6 je Stufe | – |

Kosten: `Basiskosten × Kostenfaktor^(Stufe−1)`; Bauzeit: `Basiszeit × Zeitfaktor^(Stufe−1) / (1 + 0,1 × (Verwaltungsstufe − 1)) / Geschwindigkeit`, mindestens 1 s. Jede Stufe belegt Gebäudefelder des Planeten.

## Bauwarteschlange

- Bis zu 5 Aufträge je Kolonie, sequenziell (Start = Ende des vorherigen).
- Kosten werden bei Auftragserteilung abgebucht.
- Nur der **letzte** Auftrag kann storniert werden: 100 % Erstattung, wenn noch nicht begonnen, 75 % bei laufendem Bau.
- Fertigstellung über das Ereignis `building.complete` (siehe `SIMULATION.md`).

## Entwicklungsstufe

Aus der Summe aller Gebäudestufen; Schwellen und Namen stehen in `config/balance/balance.php` → `development` (0/10/22/45/80/130/200/300 → Stufen 1–8), ausgewertet von `Domain\Colony\Development`. Die Kolonieansicht liefert zusätzlich den stetigen Wert `development.value` (z. B. 2,5 = halbe Strecke zu Stufe 3) sowie die nächste Schwelle. Ein Stufenaufstieg erzeugt eine Meldung (Kategorie `colony`). Der Wert steuert Städte, Lichter, Satelliten und Orbitalring im Planetenrenderer (siehe `GRAPHICS.md`). Ab Phase 4 fließt die Bevölkerung ein.

## Startbedingungen

Gebäude: Verwaltung, Metallmine, Kristallmine, Solarkraftwerk, Wasserförderung je Stufe 1. Bestände: 2000 Metall, 1400 Kristalle, 1000 Wasser, 800 Nahrung, 300 Deuterium; 5000 Credits.

## Tests

`tests/Unit/EconomyTest.php` (Start ohne Energiedefizit, Wachstum, Energiedrosselung, Speziesmodifikator, Modifikatorgrenzen, Lagerkappung, Teilungsinvarianz, keine negativen Bestände, Kosten/Bauzeit, Technologiesperre) und `tests/Integration/SimulationTest.php`.
