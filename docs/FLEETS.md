# Flotten und Missionen

**Status:** umgesetzt in 0.5.0 (Phase 2, Schritt 3). Spezifikation: `writing-block.md` Abschnitt 17. Code: `src/Fleets/FleetService.php`, Oberfläche `public/js/views/fleets.js`, Schema `database/migrations/0004_fleets.sql` und `0005_fleet_mission_history.sql`.

## Grundidee

Jedes Schiff existiert genau einmal: entweder im Hangar einer Kolonie (`ship_inventories`) oder in einer Flotte (`fleet_units`). Eine Flotte bilden heißt, Schiffe aus dem Hangar zu nehmen; Auflösen legt sie dorthin zurück. Fracht liegt wie alle Bestände in `resource_balances` (Halter `fleet`) und läuft über das Journal `resource_transactions`.

| Zustand | Bedeutung |
|---|---|
| `docked` | Die Flotte steht an `location_coord`, bei einer eigenen Kolonie zusätzlich mit `colony_id`. Nur angedockte Flotten können starten, geteilt, vereint oder aufgelöst werden. |
| `in_flight` | Die Flotte hat genau eine laufende Mission (eindeutiger Teilindex `uq_fleet_missions_active`). |

## Verwaltung

| Aktion | Regel |
|---|---|
| Bilden | Schiffe aus dem Hangar einer eigenen Kolonie; Name 2–40 Zeichen. |
| Umbenennen | jederzeit, auch im Flug. |
| Teilen | angedockt; die neue Flotte entsteht am selben Ort und bekommt nur Schiffe, die Fracht bleibt. |
| Vereinen | beide angedockt am selben Ort; Schiffe und Fracht wandern in die Zielflotte. |
| Auflösen | nur bei einer eigenen Kolonie; Schiffe in deren Hangar, Fracht in deren Lager. |

## Kennwerte einer Flotte

- **Tempo** = das langsamste Schiff (Lj/h). **Reichweite** = die kleinste Reichweite (Lj).
- **Frachtraum** = Summe `cargo × Anzahl`. Fracht belegt `Menge × volume` der Ressource.
- **Treibstoff** = Σ `fuel` je Lichtjahr × Anzahl, bezahlt in Deuterium.
- **Sensoren** = der beste Wert (bestimmt die Reichweite der Erkundung).

## Flugzeit und Verbrauch

- Gleiches System: 0 Lj, Unterlichtstrecke = |AE Start − AE Ziel|.
- Anderes System: Lichtjahre zwischen den Systempositionen (ein Sektor misst 40 Lj), Unterlichtstrecke = AE Start + AE Ziel.
- Flugzeit = (Lj / Tempo + AE / `sublight_au_per_hour`) / Weltgeschwindigkeit, mindestens `min_flight_seconds` (Werte in `config/balance/balance.php` → `fleets`).
- Treibstoff = ⌈Treibstoff je Lj × Lj × Etappen⌉. Etappen: 2 bei Erkundung und Transport (Hin- und Rückflug), 1 bei Stationierung, Kolonisierung und Stationsbau. Der gesamte Treibstoff wird beim Start fällig: aus der Kolonie, an der die Flotte liegt, sonst aus der Fracht.
- Ziele außerhalb der Reichweite (`OUT_OF_RANGE`) und in anderen Galaxien werden abgelehnt.

## Missionen

| Mission | Ziel | Wirkung bei Ankunft | Danach |
|---|---|---|---|
| Erkundung (`explore`) | beliebiges System der Heimatgalaxie | Zielsystem vollständig erfasst (Detailstufe 3), dazu die nächsten Nachbarsysteme (Sensorwert × `explore_neighbours_per_sensor`) als bekannt (Stufe 1) | Rückflug zum Start |
| Transport (`transport`) | eigene Kolonie | Fracht wird ins Lager entladen | Rückflug zum Start |
| Stationierung (`station`) | eigene Kolonie | Fracht wird entladen, die Flotte bleibt dort angedockt | – |
| Kolonisierung (`colonize`) | freier, besiedelbarer Körper (kein Asteroidengürtel) in einem erkundeten System, Bewohnbarkeit ≥ `colonize_min_habitability` | `ColonyOwnershipService::establish` gründet die Kolonie (nie Heimatplanet), Kolonieverwaltung Stufe 1, ein Kolonieschiff wird verbraucht, die Fracht wird Grundstock der Kolonie; übrige Schiffe docken an | – |
| Stationsbau (`construct`, 0.6.0) | Körper in einem erkundeten System ohne fremde Kolonie und ohne Station; Konstruktionsschiff und Raumstationstechnik nötig, Start an eigener Kolonie | `StationService::found` legt die Station mit Kern im Bau an, ein Konstruktionsschiff wird verbraucht, Fracht geht ins Stationslager; übrige Schiffe docken an | – |

Ist ein Kolonisierungsziel bei der Ankunft schon besiedelt, kehrt die Flotte mit ihrem Kolonieschiff zurück; die Mission endet als `failed`. Liegt am Transportziel keine eigene Kolonie mehr, bringt die Flotte die Fracht zurück. Ist der Bauplatz einer Station bei der Ankunft belegt, kehrt die Flotte mit dem Bausatz in der Fracht zurück (`failed`). Der Bausatz (Kosten des Stationskerns) wird beim Start aus der Kolonie bezahlt; bei einem Rückruf bringt die Flotte ihn ebenfalls als Fracht zurück (D-028).

**Rückruf:** Nur auf dem Hinflug. Die Flotte kehrt sofort um und braucht für den Rückweg so lange, wie sie bisher unterwegs war. Verbrauchter Treibstoff wird nicht erstattet.

## Zustandsmaschine und Ereignisse

```
outbound ──fleet.arrive──▶ returning ──fleet.return──▶ completed | failed
outbound ──fleet.arrive──▶ completed            (Stationierung, Kolonisierung, Stationsbau)
outbound ──Rückruf──────▶ returning
```

Beide Ereignisse laufen über `scheduled_events` und werden vom Worker oder beim Aufholen eines API-Aufrufs idempotent verarbeitet (`processed_events`). Offline-Verläufe ergeben daher denselben Zustand wie Online-Verläufe (`FleetTest::testOfflineCatchUpRunsArrivalAndReturnInOrder`).

Das Missionsprotokoll (`fleet_missions`) überdauert die Flotte: Wird eine Flotte aufgelöst oder durch eine Kolonisierung verbraucht, bleibt die Mission mit `fleet_id = NULL` erhalten (Migration 0005, D-026).

## Planung (Vorschau)

`POST /fleets/{id}/mission-plan` rechnet dieselbe Prüfung wie der Start, ohne etwas zu ändern. Die Antwort enthält: Start, Ziel (Name, bei Kolonisierung Bewohnbarkeit, Typ und Felder), Entfernung, Unterlichtstrecke, Flugzeit, Ankunft, Rückkehr, Treibstoff und Quelle, Zusammensetzung, Tempo, Reichweite, Frachtraum, Fracht, Fehlmengen (`missing`), Risiken und `can_launch`. Risiken sind Hinweise, keine Würfe: unerforschtes Ziel, Ziel nahe der Reichweitengrenze, Kolonisierungsziel kann bis zur Ankunft vergeben sein.

## Heimatplanetenschutz

Flotten verändern keine fremde Kolonie. Transport und Stationierung akzeptieren nur eigene Kolonien. Eine Kolonisierung kann nur einen freien Körper besiedeln. Doppelt abgesichert:

- `establish` lehnt besetzte Körper ab (`ALREADY_COLONIZED`);
- die Datenbank lässt keine zweite Kolonie auf einem Körper zu (`UNIQUE colonies.body_id`).

Getestet in `HomeworldProtectionTest::testFleetsCannotColonizeOrSupplyForeignHomeworlds`.

## Export und Import

Spielstände enthalten Flotten mit Schiffen, Fracht und laufender Mission. Beim Import werden die Zeiten auf die neue Weltzeit verschoben und die Ankunfts- bzw. Rückkehrereignisse neu geplant. Abgeschlossene Missionen werden nicht exportiert.

## Bewusst noch nicht enthalten

- **Unterhalt und Besatzung:** werden mit Bevölkerung und Handel (Phase 4) abgerechnet (D-020).
- **Kampf, Abfangen, Blockaden, Invasion:** Phase 5. Risiken in der Vorschau sind deshalb reine Hinweise.
- **Weitere Missionen** (Patrouille, Eskorte, Handelsrouten, Bergbau, Andocken an Stationen): spätere Phasen.
- **Intergalaktische Flüge:** Endgame (Phase 7).
- **Darstellung von Flotten auf den Karten:** Flotten erscheinen bisher nur in der Flottenansicht.
