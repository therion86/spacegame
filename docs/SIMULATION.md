# Persistente Echtzeitsimulation

## Prinzip

Die Welt läuft serverseitig weiter, unabhängig davon, ob ein Browser offen ist. Es gibt **keine** Ticks je Sekunde und Kolonie. Stattdessen:

1. **Analytische Fortschreibung** von Beständen zwischen zwei Zeitpunkten (`Economy\Settlement`).
2. **Geplante Ereignisse** für diskrete Zustandsänderungen (`scheduled_events`), z. B. „Gebäude fertig“.
3. Ein **Worker** verarbeitet fällige Ereignisse in zeitlicher Reihenfolge; zusätzlich holt jeder API-Aufruf überfällige Ereignisse der betroffenen Welt nach.

## Zeit

- `GameClock::realNowMs()` – Echtzeit in ms UTC.
- Weltzeit = Echtzeit + `worlds.time_offset_ms`. Der Versatz ist 0, außer in Entwicklungswelten (`dev_mode = 1`), in denen `POST /worlds/{id}/dev/advance` bzw. `bin/simulate.php advance` die Zeit vorspult. So wird Offline-Zeit realistisch nachgestellt, ohne Daten zu manipulieren.
- Spielgeschwindigkeit (`worlds.speed`, 1/2/5/10/100) skaliert Produktionsraten und Bauzeiten, nicht die Uhr.

## Fortschreibung (`Settlement::advance`)

Zwischen zwei Zeitpunkten sind alle Raten konstant, **solange kein Bestand leerläuft**. Läuft ein Bestand mit negativer Nettorate auf 0, beginnt dort ein neues Segment, weil sich die Laufgrade der Verbraucher ändern. Pro Segment:

- Rate je Ressource aus `ProductionModel::rates()` (Energieeffizienz, Rohstoffdrosselung, Modifikatoren, Planetenfaktoren).
- Zugewinn `Units::accrued(rate, dt)` – Gewinne abgerundet, Verbräuche aufgerundet (Milli-Einheiten).
- Positive Zuwächse werden am Lagerlimit gekappt; Bestände über dem Limit (z. B. Startbestände) werden nicht gekürzt, wachsen aber nicht weiter.
- Höchstens `max_settlement_segments` (64) Segmente; danach wird der Rest mit den letzten Raten abgerechnet.

**Eigenschaft:** Ein Zeitraum am Stück oder in vielen Teilschritten abgerechnet ergibt dasselbe Ergebnis bis auf Rundung (≤ 1 Milli-Einheit je Schritt). Geprüft in `EconomyTest::testSettlementIsSplitInvariant` und `SimulationTest::testOfflineAndOnlineProduceSameResult` (48 stündliche Abrechnungen vs. eine Abrechnung nach 48 h).

Wann wird persistiert? Nur bei Aktionen (Bauauftrag, Stornierung) und bei Ereignissen – jeweils bis genau zu deren Zeitpunkt. Lesende Abfragen projizieren rechnerisch (`ColonyService::view`) ohne Schreibzugriff.

## Ereignisse

Tabelle `scheduled_events`: `world_id`, `event_type`, `entity_type/id`, `run_at` (Weltzeit), `priority`, `payload_json`, `status` (`pending`/`done`/`cancelled`/`failed`), `attempts`, `last_error`.

`EventProcessor::processDue(world, limit)`:

- holt jeweils das **nächste** fällige Ereignis (`run_at <= jetzt + time_offset_ms` der Welt, Reihenfolge `run_at, priority, id`) – auch solche, die ein Handler gerade erst geplant hat (z. B. das nächste Schiff eines Werftauftrags). So bleibt die Zeitreihenfolge auch beim Offline-Aufholen streng (seit 0.4.0, D-019). Ein in diesem Aufruf fehlgeschlagenes Ereignis wird im selben Aufruf nicht erneut versucht;
- verarbeitet **jedes Ereignis in einer eigenen `BEGIN IMMEDIATE`-Transaktion**: Handler ausführen, `processed_events` einfügen (Primärschlüssel = Ereignis-ID → keine Doppelverarbeitung), Status `done`, `simulation_state` aktualisieren;
- bei Fehlern: `attempts + 1`, Fehlertext; nach 3 Versuchen `failed` – das Ereignis blockiert die Welt nicht dauerhaft;
- liefert `processed`, `failed`, `remaining` (Paketgröße `event_batch_size` = 200).

Registrierte Typen:
- `building.complete` → `BuildQueueService::handle`: abrechnen bis `run_at` mit alten Stufen, dann Stufe erhöhen, Entwicklungsstufe, Meldung.
- `research.complete` → `ResearchService::handle`: **alle** Kolonien des Imperiums bis `run_at` mit den alten Boni abrechnen, dann Technologiestufe setzen, Meldung (0.3.0).
- `ship.complete` → `ShipyardService::handle`: alle bis `run_at` fälligen Schiffe eines Werftauftrags in den Hangar, nächstes Schiff planen; nach dem letzten Meldung (0.4.0, siehe `SHIPS.md`).
- `fleet.arrive` → `FleetService::handle`: Missionswirkung am Ziel (Erkundung, Entladen, Stationierung, Gründung über `ColonyOwnershipService::establish`), betroffene Kolonien vorher bis `run_at` abrechnen; bei Hin- und Rückflug wird `fleet.return` geplant (0.5.0, siehe `FLEETS.md`).
- `fleet.return` → `FleetService::handle`: Flotte dockt an der Startkolonie an, Fracht wird entladen, die Mission endet als `completed` bzw. `failed` (0.5.0).
- `station.order_complete` → `StationService::handle`: Station bis `run_at` abrechnen (Förderung ins Lager, analytisch bis zur Lagergrenze), dann Modul fertigstellen bzw. Stufe erhöhen, Betriebszustand und Konfigurations-Hash neu berechnen; steigt der Sensorwert, werden Nachbarsysteme entdeckt. Gründung über `fleet.arrive` mit Mission `construct` (0.6.0, siehe `STATION_SYSTEM.md`).

## Worker (`bin/worker.php`)

- Holt per `WorkerLease` die Lease `world-simulation` (TTL 15 s, Erneuerung jede Sekunde). Ein zweiter Worker wartet, bis die Lease abläuft → nie parallele Simulation.
- Schleife: Lease erneuern → `processDue(null, 200)` → bei Rückstand sofort weiter, sonst 1 s schlafen.
- `SIGTERM`/`SIGINT`: beendet nach dem laufenden Ereignis, gibt die Lease frei („Worker kontrolliert beendet“).
- Nach einem Neustart werden alle inzwischen fälligen Ereignisse in Paketen nachverarbeitet. Bei ausstehenden Migrationen beendet sich der Worker mit Code 3.
- `--once` für einen einzelnen Durchlauf (Cron/Tests).

## Werkzeuge

```bash
php bin/simulate.php status                 # Welten auflisten
php bin/simulate.php status <welt>          # Weltzeit, Ereignisse, Bestände, Raten, Energie
php bin/simulate.php advance <welt> <h>     # nur Entwicklungswelten
php bin/simulate.php process [welt]         # fällige Ereignisse jetzt verarbeiten
```

## Geprüfte Eigenschaften

| Eigenschaft | Test |
|---|---|
| Bau wird nach Offline-Zeit fertig, Bestand bis Fertigstellung korrekt | `SimulationTest::testOfflineProgressCompletesBuildingsAndIsIdempotent` |
| Doppelte Verarbeitung wirkungslos | ebenda (`processOne` liefert `false`, 1 Eintrag in `processed_events`) |
| Online = Offline | `SimulationTest::testOfflineAndOnlineProduceSameResult` |
| Lesende Projektion schreibt nicht | `SimulationTest::testViewProjectionDoesNotWrite` |
| Fehlerhafte Ereignisse → `failed` nach 3 Versuchen | `SimulationTest::testFailingEventIsMarkedFailedAfterRetries` |
| Lease exklusiv, Übernahme nach Ablauf | `SimulationTest::testWorkerLeaseIsExclusive` |
| Bestände nie negativ | `EconomyTest::testStocksNeverNegative` + `CHECK`-Constraint |
| Worker im Docker-Betrieb | manuell geprüft: Bauaufträge wurden ~1 s nach Fälligkeit ohne offenen Browser abgeschlossen |
