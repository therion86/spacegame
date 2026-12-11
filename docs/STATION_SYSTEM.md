# Raumstationen (Phase 3)

**Status (0.6.0):** Schritt 1 spielbar: Gründung per Konstruktionsschiff, 16 Module mit Anschlusspunkten, serverseitig geprüfte Platzierung, ereignisgesteuerte Bauwarteschlange, Modulausbau, Abschalten, Abriss, Ausbaustufen 1–7, Förderung ins Stationslager, Sensoren, Export/Import und ein 3D-Editor (siehe `STATION_EDITOR.md`). Noch offen: Andocken von Flotten, Unterhalt und Personal, Kampf und Reparatur (siehe Ende). Spezifikation: `writing-block.md` Abschnitte 18–20.

## Überblick

Raumstationen sind eigenständige Objekte im Orbit eines Himmelskörpers, keine Planetengebäude. Je Himmelskörper gibt es höchstens eine Station (eindeutiger Index `uq_stations_orbit`). Eine Station hat:

- Eigentümer und Speziesdesign (Gestaltung im Renderer)
- eine Ausbaustufe (1 Außenposten … 7 Zitadelle)
- einen Kern und weitere Module
- ein Lager (Ressourcenhalter `station` im Ledger)
- eine strukturelle Integrität und einen Konfigurations-Hash für Vorschaubilder

| Bereich | Ort |
|---|---|
| Moduldefinitionen (Version 2, 16 Module) | `config/station_modules/station_modules.php` |
| Ausbaustufen, Warteschlange, Erstattung, Sensorfaktor | `config/balance/balance.php` → `stations` |
| Technologie „Raumstationstechnik“ (`station_engineering`, 7 Stufen) | `config/technologies/technologies.php` |
| Prüfung der Konfiguration beim Laden | `src/Stations/StationCatalog.php` (aus `Content::validate`) |
| Anschlussgeometrie, exakt und identisch im Client | `src/Stations/StationGeometry.php`, `public/js/core/stationGeometry.js` |
| Spiellogik, Ereignis `station.order_complete` | `src/Stations/StationService.php` |
| Tabellen `stations`, `station_module_instances`, `station_orders` | `0001_initial_schema.sql`, `0006_stations.sql` |

## Gründung

Eine Flotte mit Konstruktionsschiff erhält die Mission **Stationsbau** (`construct`, siehe `FLEETS.md`). Voraussetzungen:

- `station_engineering` Stufe 1
- ein erkundetes Zielsystem
- kein fremdes Volk auf dem Zielkörper (`INVALID_TARGET`) und noch keine Station dort (`STATION_EXISTS`)
- die Flotte liegt an einer eigenen Kolonie (`NOT_AT_COLONY`), denn dort wird der Bausatz geladen

Der Bausatz entspricht den Kosten des Kerns und wird beim Start aus der Kolonie bezahlt. Bei Ankunft:

1. Die Station wird mit dem Kern im Bau angelegt (Auftrag `core`, ohne weitere Kosten).
2. Ein Konstruktionsschiff wird verbraucht.
3. Mitgebrachte Fracht wandert ins Stationslager.
4. Die restliche Flotte dockt am Ziel an, eine leere Flotte wird aufgelöst.

Ist der Bauplatz inzwischen belegt, kehrt die Flotte mit dem Bausatz in der Fracht zurück (Mission `failed`). Beim Rückruf wird der Bausatz ebenfalls zurückgebracht.

## Module und Anschlüsse

Jedes Modul ist ein Quader (`dimensions`) mit Anschlusspunkten auf seiner Oberfläche. Ein Anschlusspunkt hat Position, Achsennormale und Typ. Derzeit gibt es nur den Typ `standard`; die Prüfung auf passende Typen ist trotzdem schon eingebaut. Beim Anbau gilt:

1. Der Spieler wählt einen freien Punkt eines bestehenden Moduls.
2. Der erste passende Punkt des neuen Moduls (`attach_point_id`) wird mit entgegengesetzter Normale daran gesetzt.
3. `roll` (0–3) dreht das neue Modul in Vierteldrehungen um die Anschlussachse.

Drehungen sind die 24 achsparallelen Drehmatrizen, daher sind Lage, Hülle und Euler-Winkel exakt. Der Server rechnet die Lage selbst aus; vom Client übernimmt er nur Elternmodul, Punkt und `roll`.

**Prüfungen beim Anbau** (Fehlercodes in Klammern):

- Modul bekannt und kein zweiter Kern (`UNKNOWN_MODULE`, `CORE_UNIQUE`)
- Elternmodul gehört zur Station, der Punkt existiert und ist frei (`INVALID_PARENT`, `UNKNOWN_POINT`, `POINT_OCCUPIED`)
- die Anschlusstypen passen (`INCOMPATIBLE_CONNECTION`)
- keine Durchdringung mit einem anderen Modul; Berühren ist erlaubt, Toleranz 0,01 (`COLLISION`, Details: betroffene Module)
- genug Modulplätze für die Ausbaustufe (`SLOTS_EXCEEDED`)
- Voraussetzungen (`REQUIREMENTS_NOT_MET` mit `TIER_TOO_LOW`, `REQUIRES_TECHNOLOGY`, `ORBIT_UNSUITABLE`)

**Module (Version 2):**

| Kategorie | Module |
|---|---|
| Struktur | Außenposten-Kern, Verbindungskorridor, Zentralknoten, Erweiterungsträger |
| Energie | kleine und große Solarflächen, Kernreaktor, Fusionsreaktor |
| Logistik | Andockarm, Lagercontainer, Großlager |
| Verteidigung | Laserturm, Schildgenerator |
| Industrie | Erzförderer (Asteroidengürtel, Zwergplaneten, Ödland, vulkanische Welten, Eiswelten), Gassammler (Gas- und Eisriesen) |
| Forschung und Kommunikation | Sensorphalanx |

## Energie und Betrieb

- Erzeuger liefern immer Energie.
- Verbraucher werden in fester Reihenfolge versorgt, bis die Energie nicht mehr reicht. Die Reihenfolge geht nach Kategorie (Struktur, Verteidigung, Logistik, Industrie, Forschung, Energie), innerhalb einer Kategorie nach Baureihenfolge. Unversorgte Module sind **ohne Energie** und wirken nicht.
- Der Spieler kann fertige Module **abschalten**. Sie verbrauchen dann nichts und wirken nicht. Der Kern lässt sich nicht abschalten (`CORE_REQUIRED`).
- Module im Bau verbrauchen nichts und wirken nicht.
- Solange der Kern im Bau ist, sind Ausbaustufen gesperrt (`CORE_BUILDING`).

Der Wert eines Moduls auf Stufe L ist Grundwert × (1 + 0,5 × (L − 1)). Das gilt für Energie, Kennwerte und Förderung. Kosten und Bauzeit von Stufe L steigen mit `cost_factor`^(L−1) bzw. `time_factor`^(L−1).

## Bauwarteschlange

Aufträge (`build`, `upgrade`, `tier`, `core`) laufen nacheinander; höchstens 3 stehen gleichzeitig in der Schlange. Jeder Auftrag ist ein Ereignis `station.order_complete` zum Fertigstellungszeitpunkt.

**Bezahlen:** aus dem Stationslager oder aus einer eigenen Kolonie im selben Sternsystem (`INVALID_PAYER` sonst). Fehlt etwas, kommt `INSUFFICIENT_RESOURCES` mit der Fehlmenge.

**Stornieren:** nur der letzte Auftrag. Noch nicht begonnen: volle Erstattung, begonnen: 75 %. Der Kernauftrag lässt sich nicht stornieren. Die Erstattung geht an den ursprünglichen Zahler.

**Abriss:** nur fertige Module ohne angebaute Kinder und ohne offenen Auftrag; der Kern lässt sich nicht abreißen. 50 % der Kosten aller Stufen fließen ins Stationslager.

## Ausbaustufen

| Stufe | Name | Modulplätze |
|---|---|---|
| 1 | Orbitaler Außenposten | 4 |
| 2 | Kleine Raumstation | 8 |
| 3 | Erweiterte Raumstation | 16 |
| 4 | Orbitalkomplex | 24 |
| 5 | Sternenbasis | 40 |
| 6 | Megaraumstation | 64 |
| 7 | Zitadelle | 96 |

Stufe t setzt `station_engineering` Stufe t voraus. Kosten und Dauer stehen in `balance.php`. Module tragen eine Mindeststufe (`tier`).

## Förderung, Lager und Sensoren

- **Förderung:** Erzförderer und Gassammler fördern je Stunde in das Stationslager, aber nur in passendem Orbit. Abgerechnet wird analytisch wie bei Kolonien, ohne Ticks. Das Lager füllt sich höchstens bis zur Lagerkapazität, Gewinne werden abgerundet.
- **Sensoren:** Steigt der Sensorwert, werden Nachbarsysteme entdeckt, je Sensorpunkt eines (`sensor_neighbours_per_point`).
- **Erst für spätere Phasen:** Andockplätze, Verteidigung und Schild werden angezeigt, wirken aber erst mit Andocken von Flotten bzw. Kampf (Phase 5).

## Persistenz

Export und Import im Spielstand-Transfer:

- Module werden mit Elternbezug als Index exportiert.
- Beim Import wird die Lage aus dem Modulbaum neu berechnet und wie beim Bau geprüft: Anschlüsse, Kollision, Modulplätze, Stufen, ein einziger Kern an erster Stelle.
- Offene Aufträge werden zeitlich verschoben und ihre Ereignisse neu geplant.
- Eine Station über einer fremden Kolonie oder zwei Stationen am selben Körper lehnt der Import ab.

`config_hash` ändert sich mit jeder sichtbaren Änderung und steuert den Cache der Vorschaubilder.

## Noch nicht umgesetzt

- Andocken von Flotten an Stationen und Abholen aus dem Stationslager
- Unterhalt und Personal (Phase 4)
- Schäden, Reparatur und Verteidigung im Kampf (Phase 5)
- weitere Modulkategorien laut Spezifikation (Schiffbau, Bevölkerung, Handel, Speziesmodule)
- Undo/Redo und Designvorlagen im Editor

## Tests

- `tests/Integration/StationTest.php` (12 Tests):
  - Gründung über die Mission, Voraussetzungen, Rückgabe des Bausatzes
  - Platzierungsregeln, Zahler
  - Energiepriorität und Förderung, Lagergrenze
  - Warteschlange, Stornierung, Abriss
  - Modulausbau und Ausbaustufe, Sensoren, Konfigurations-Hash
  - Export/Import inklusive manipulierter Spielstände
- `tests/Unit/StationGeometryTest.php` und `tests/js/stationGeometry.test.mjs`: gemeinsame Prüfwerte für Server und Client.
- `HomeworldProtectionTest`: Stationsbau an einem fremden Heimatplaneten wird abgelehnt.
- `ApiTest::testStationEndpoints`: CSRF, fremde Benutzer, Planen und Bauen.
