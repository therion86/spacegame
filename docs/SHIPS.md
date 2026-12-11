# Orbitalwerft und Schiffe

**Status:** umgesetzt in 0.4.0 (Phase 2, Schritt 2: Schiffswerft und erste Schiffe). Spezifikation: `writing-block.md` Abschnitt 16. Seit 0.5.0 bilden Schiffe Flotten und fliegen Missionen (Abschnitt 17, siehe `FLEETS.md`).

## Weg zum ersten Schiff

1. Forschungslabor bauen und **Grundlagenwissenschaften 2** sowie **Materialwissenschaften 1** erforschen.
2. **Raumfahrttechnik** erforschen. Das schaltet das Gebäude **Orbitalwerft** frei (braucht zusätzlich Kolonieverwaltung Stufe 3).
3. Orbitalwerft errichten. Die Ansicht „Schiffswerft“ zeigt die Schiffstypen der gewählten Kolonie.

## Schiffstypen

Vorkonfigurierte Typen stehen in `config/ships/ships.php` (geladen von `Content`, geprüft von `Ships\ShipCatalog`). Neue Typen werden dort angelegt.

| Typ | Rolle | Werft | Technologien |
|---|---|---|---|
| Erkundungssonde | Sonde | 1 | Raumfahrttechnik 1 |
| Leichter Frachter | Transport | 2 | Raumfahrttechnik 1 |
| Aufklärer | Aufklärung | 2 | Raumfahrttechnik 2 |
| Konstruktionsschiff | Konstruktion | 3 | Raumfahrttechnik 2, Industrielle Verfahren 1 |
| Kolonieschiff | Kolonisierung | 4 | Raumfahrttechnik 2, Kolonisierung 1 |

Jeder Typ hat die in der Spezifikation geforderten Felder: Klasse, Rolle, Name, Beschreibung, Baukosten, Bauzeit, Kennwerte (`stats`: Rumpf, Panzerung, Schild, Waffenstärke, Waffentyp, Feuerrate, Zielgenauigkeit, Ausweichen, Geschwindigkeit, Reichweite, Sensoren, Tarnung, Treibstoff je Lichtjahr, Frachtraum, Besatzung), Technologie- und Werftanforderungen sowie Darstellungsparameter (`visual.shape`).

- **Geschwindigkeit** in Lichtjahren je Stunde bei Weltgeschwindigkeit 1. Ein Sektor misst 40 Lichtjahre (`UniverseGenerator::LY_PER_SECTOR`).
- **Darstellung:** eigene SVG-Silhouetten (`public/js/ui/shipArt.js`), Akzente in der Imperiumsfarbe. Die Farbe wird vor der Ausgabe geprüft.
- **Spezies:** Typen sind vorerst speziesneutral. Der Speziesmodifikator `ship_cost` wirkt auf die Kosten (Elyndra +30 %).
- **Treibstoff** (`fuel` je Lichtjahr) wird seit 0.5.0 bei jedem Missionsstart in Deuterium abgerechnet (D-022). **Noch nicht abgerechnet:** Unterhalt und Besatzung; sie werden mit der Bevölkerung (Phase 4) wirksam, bis dahin zeigt die Oberfläche keinen Unterhalt an (D-020).

## Regeln (`Ships\ShipyardService`)

| Regel | Formel / Wert |
|---|---|
| Kosten je Schiff | `cost × (1 + ship_cost)`, auf ganze Einheiten gerundet |
| Bauzeit je Schiff | `time / (1 + speedup_per_level × (Werftstufe − 1)) / (1 + ship_build_speed) / Weltgeschwindigkeit` |
| `ship_build_speed` | Raumfahrttechnik +5 % je Stufe (Modifikatorsystem, gedeckelt) |
| Warteschlange | je Kolonie, höchstens `shipyard.queue_max` = 5 Aufträge, nacheinander |
| Auftrag | 1 … `shipyard.max_quantity` = 50 Schiffe eines Typs |
| Buchung | Kosten aller Schiffe beim Einreihen (nach Fortschreibung der Bestände) |
| Fertigstellung | Schiff k ist zum Zeitpunkt `start_at + k × unit_ms` im Hangar |
| Festschreibung | Bauzeit und Stückkosten gelten ab Einreihen (`unit_ms`, `unit_cost_json`). Spätere Werftstufen oder Forschung beschleunigen laufende Aufträge nicht. |
| Stornierung | nur der letzte Auftrag. Fertige Schiffe bleiben, das begonnene Schiff wird zu 75 %, nicht begonnene zu 100 % erstattet. |

### Ereignisse

Je Auftrag ist immer nur das Ereignis des **nächsten** Schiffs geplant (`ship.complete`). Der Handler liefert alle bis `run_at` fälligen Schiffe aus (idempotent über `delivered`) und plant das folgende Ereignis. Erst das letzte Schiff erzeugt eine Meldung (Kategorie `shipbuilding`).

Damit Folgeereignisse beim Offline-Aufholen in derselben Runde und in strenger Zeitreihenfolge laufen, holt `EventProcessor::processDue` seit 0.4.0 jeweils das nächste fällige Ereignis neu (siehe `SIMULATION.md`, D-019).

### Hangar und Besitz

Gebaute Schiffe liegen im Hangar der Kolonie (`ship_inventories`), bis eine Flotte sie aufnimmt (`fleet_units`); Auflösen legt sie zurück. Jedes Schiff existiert genau an einem der beiden Orte. Wird eine Kolonie aufgegeben oder zerstört, gehen Hangar und offene Werftaufträge mit ihr verloren (Fremdschlüssel mit `ON DELETE CASCADE`). Ein späterer Besitzwechsel über `ColonyOwnershipService::transfer` übergibt Hangar und Aufträge mit der Kolonie (D-018). Heimatplaneten bleiben davon unberührt geschützt.

## API

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/colonies/{id}/shipyard` | Werftstufe, Schiffstypen (Kosten je Schiff, Bauzeit je Schiff, Kennwerte, `unmet`, Hangarbestand, eingereiht), Warteschlange, Hangar, aktive Modifikatoren |
| POST | `/ship-orders` | `colony_id`, `ship_id`, `quantity` (Ganzzahl) → 201. Idempotent. Fehler: `NO_SHIPYARD`, `REQUIREMENTS_NOT_MET`, `INVALID_QUANTITY`, `UNKNOWN_SHIP`, `QUEUE_FULL`, `INSUFFICIENT_RESOURCES` |
| DELETE | `/ship-orders/{id}` | Letzten Auftrag stornieren → `delivered`, `cancelled`, `in_progress`, `refund` |

## Tests

`ShipyardTest` (Freischaltung, Einzelauslieferung, Offline-Aufholen, Idempotenz, Stornierung mit Teilerstattung, Grenzen, Modifikatoren, Forschungsfreischaltungen, Export/Import, Aufgabe einer Kolonie), `SimulationTest::testFollowUpEventsRunInSamePassAndInTimeOrder`, `ApiTest::testShipyardEndpoints`, `tests/js/ships.test.mjs`, E2E-Schritt „Orbitalwerft“.
