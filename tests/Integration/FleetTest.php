<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Domain\GameException;
use Aeternis\Economy\Units;
use Aeternis\Fleets\FleetService;
use Aeternis\Species\Habitability;
use Aeternis\Tests\Support\GameTestCase;
use Aeternis\Universe\Coordinate;

final class FleetTest extends GameTestCase
{
    /** @return array<string, mixed> gegründete Welt mit reichlich Ressourcen */
    private function world(): array
    {
        $f = $this->foundedWorld();
        $this->app->ledger->credit((int) $f['world']['id'], 'colony', $f['colony_id'], [
            'metal' => 100_000_000, 'crystals' => 100_000_000, 'deuterium' => 10_000_000,
        ], 'test', null, null, self::T0);
        return $f;
    }

    private function hangar(int $colonyId, string $ship, int $count): void
    {
        $this->app->db->execute(
            'INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, ?, ?) ON CONFLICT (colony_id, ship_id) DO UPDATE SET count = excluded.count',
            [$colonyId, $ship, $count],
        );
    }

    /** @return array<string, int> */
    private function hangarOf(int $colonyId): array
    {
        return $this->app->shipyard->hangar($colonyId);
    }

    private function stock(int $colonyId, string $res): int
    {
        return $this->app->ledger->stocks('colony', $colonyId)[$res] ?? 0;
    }

    private function process(int $worldId, int $atMs): void
    {
        $this->clock->advance($atMs - $this->clock->realNowMs());
        $this->app->processor->processDue($worldId);
    }

    /** Ein noch nicht entdecktes System in Reichweite der Heimat. */
    private function unknownSystem(array $f): string
    {
        $u = $this->app->universe;
        $seed = (int) $f['world']['seed'];
        $c = Coordinate::parse($f['coord']);
        $home = $u->systemHeader($seed, $c->galaxy, (int) $c->sector, (int) $c->system);
        $grid = $u->grid();
        $best = null;
        for ($dy = -3; $dy <= 3; $dy++) {
            for ($dx = -3; $dx <= 3; $dx++) {
                $sx = (int) $c->sector % $grid + $dx;
                $sy = intdiv((int) $c->sector, $grid) + $dy;
                if ($sx < 0 || $sy < 0 || $sx >= $grid || $sy >= $grid) {
                    continue;
                }
                foreach ($u->sectorSystems($seed, $c->galaxy, $sy * $grid + $sx) as $s) {
                    if ($this->app->db->fetchValue('SELECT 1 FROM discovered_objects WHERE empire_id = ? AND coord = ?', [$f['empire_id'], $s['coord']])) {
                        continue;
                    }
                    $d = $u->distanceLy($home['position'], $s['position']);
                    if ($best === null || $d < $best[0]) {
                        $best = [$d, $s['coord']];
                    }
                }
            }
        }
        if ($best === null) {
            self::fail('Kein unentdecktes System in der Nähe gefunden');
        }
        return $best[1];
    }

    /** Ein besiedelbarer, freier Planet in einem entdeckten System (für Kolonisierung). */
    private function colonyTarget(array $f, int $skip = 0): string
    {
        $seed = (int) $f['world']['seed'];
        $species = $this->app->content->speciesDef('terran');
        $min = (int) $this->app->content->balance('fleets')['colonize_min_habitability'];
        foreach ($this->app->db->fetchAll("SELECT coord FROM discovered_objects WHERE empire_id = ? AND object_type = 'system' ORDER BY coord", [$f['empire_id']]) as $r) {
            $s = Coordinate::parse((string) $r['coord']);
            foreach ($this->app->universe->system($seed, $s->galaxy, (int) $s->sector, (int) $s->system)['bodies'] as $b) {
                if ($b['coord'] === $f['coord'] || !$b['colonizable'] || $b['type'] === 'asteroid_belt') {
                    continue;
                }
                if (Habitability::evaluate($species, $b)['score'] >= $min && $skip-- <= 0) {
                    return (string) $b['coord'];
                }
            }
        }
        self::fail('Kein Kolonisierungsziel in entdeckten Systemen');
    }

    /** Zweite eigene Kolonie (für Transport und Stationierung). */
    private function secondColony(array $f): array
    {
        $coord = $this->colonyTarget($f);
        $c = Coordinate::parse($coord);
        $wid = (int) $f['world']['id'];
        $bodyId = $this->app->worlds->ensureBody($wid, $c, $this->app->universe->body((int) $f['world']['seed'], $c));
        $id = $this->app->ownership->establish($wid, $f['empire_id'], $bodyId, 'Zweitwelt', self::T0);
        return ['colony_id' => $id, 'coord' => $coord];
    }

    // ------------------------------------------------------------------ Verwaltung

    public function testFleetTakesShipsFromHangarAndDissolvesBack(): void
    {
        $f = $this->world();
        $this->hangar($f['colony_id'], 'probe', 3);
        $this->hangar($f['colony_id'], 'small_transport', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Vorhut', ['probe' => 2, 'small_transport' => 1], self::T0);
        self::assertSame(['probe' => 1], $this->hangarOf($f['colony_id']));
        self::assertSame(['probe' => 2, 'small_transport' => 1], $this->app->fleets->units($id));

        try {
            $this->app->fleets->create($f['colony_id'], 'Zuviel', ['probe' => 2], self::T0);
            self::fail('Mehr Schiffe als im Hangar');
        } catch (GameException $e) {
            self::assertSame('NOT_ENOUGH_SHIPS', $e->errorCode);
        }
        self::assertSame(['probe' => 1], $this->hangarOf($f['colony_id']), 'Fehlversuch ändert nichts');
        foreach ([[], ['probe' => 0], ['probe' => -1], ['nope' => 1], ['probe' => '1']] as $bad) {
            try {
                $this->app->fleets->create($f['colony_id'], 'Leer', $bad, self::T0);
                self::fail('Ungültige Auswahl');
            } catch (GameException $e) {
                self::assertContains($e->errorCode, ['NO_SHIPS', 'INVALID_QUANTITY', 'UNKNOWN_SHIP']);
            }
        }
        try {
            $this->app->fleets->create($f['colony_id'], '<b>', ['probe' => 1], self::T0);
            self::fail('Ungültiger Name');
        } catch (GameException $e) {
            self::assertSame('VALIDATION', $e->errorCode);
        }

        $this->app->fleets->dissolve($id, self::T0);
        self::assertSame(['probe' => 3, 'small_transport' => 1], $this->hangarOf($f['colony_id']));
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM fleets'));
    }

    public function testSplitMergeAndRename(): void
    {
        $f = $this->world();
        $this->hangar($f['colony_id'], 'probe', 4);
        $a = $this->app->fleets->create($f['colony_id'], 'Alpha', ['probe' => 4], self::T0);
        $b = $this->app->fleets->split($a, ['probe' => 1], 'Beta', self::T0);
        self::assertSame(['probe' => 3], $this->app->fleets->units($a));
        self::assertSame(['probe' => 1], $this->app->fleets->units($b));
        try {
            $this->app->fleets->split($a, ['probe' => 3], 'Gamma', self::T0);
            self::fail('Eine Flotte darf nicht leer zurückbleiben');
        } catch (GameException $e) {
            self::assertSame('NOT_ENOUGH_SHIPS', $e->errorCode);
        }
        $this->app->fleets->rename($b, 'Späher');
        self::assertSame('Späher', $this->app->fleets->fleet($b)['name']);
        $this->app->fleets->merge($a, $b, self::T0);
        self::assertSame(['probe' => 4], $this->app->fleets->units($a));
        self::assertNull($this->app->db->fetchOne('SELECT 1 FROM fleets WHERE id = ?', [$b]));

        // Einen Schiffstyp vollständig abteilen, während ein anderer bleibt
        $this->hangar($f['colony_id'], 'scout', 1);
        $mixed = $this->app->fleets->create($f['colony_id'], 'Gemischt', ['scout' => 1], self::T0);
        $this->app->fleets->merge($mixed, $a, self::T0);
        $c = $this->app->fleets->split($mixed, ['probe' => 4], 'Sonden', self::T0);
        self::assertSame(['scout' => 1], $this->app->fleets->units($mixed));
        self::assertSame(['probe' => 4], $this->app->fleets->units($c));
    }

    // ------------------------------------------------------------------ Planung

    public function testPlanShowsEverythingAndSlowestShipSetsSpeed(): void
    {
        $f = $this->world();
        $this->hangar($f['colony_id'], 'probe', 1);
        $this->hangar($f['colony_id'], 'small_transport', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Gemischt', ['probe' => 1, 'small_transport' => 1], self::T0);
        $target = $this->unknownSystem($f);
        $plan = $this->app->fleets->plan($id, 'explore', $target, [], self::T0);
        foreach (['origin', 'target', 'distance_ly', 'flight_ms', 'arrive_at', 'fuel', 'composition', 'capacity', 'cargo', 'risks', 'return_at'] as $k) {
            self::assertArrayHasKey($k, $plan);
        }
        $probe = $this->app->content->ship('probe')['stats'];
        $freighter = $this->app->content->ship('small_transport')['stats'];
        self::assertSame((float) $freighter['speed'], $plan['speed'], 'Der langsamste Schiffstyp bestimmt das Tempo');
        self::assertSame((float) min($probe['range'], $freighter['range']), $plan['range']);

        $seed = (int) $f['world']['seed'];
        $a = Coordinate::parse($f['coord']);
        $b = Coordinate::parse($target);
        $ly = $this->app->universe->distanceLy(
            $this->app->universe->systemHeader($seed, 1, (int) $a->sector, (int) $a->system)['position'],
            $this->app->universe->systemHeader($seed, 1, (int) $b->sector, (int) $b->system)['position'],
        );
        self::assertEqualsWithDelta($ly, $plan['distance_ly'], 0.01);
        $au = (float) $this->app->universe->body($seed, $a)['orbit_au'];
        $expectedMs = (int) round(($ly / $freighter['speed'] + $au / 6.0) * 3_600_000);
        self::assertEqualsWithDelta($expectedMs, $plan['flight_ms'], 2);
        self::assertSame($plan['arrive_at'] + $plan['flight_ms'], $plan['return_at']);
        $fuel = (int) ceil(($probe['fuel'] + $freighter['fuel']) * $plan['distance_ly'] * 2 * Units::SCALE);
        self::assertEqualsWithDelta(Units::toUnits($fuel), $plan['fuel']['deuterium'], 0.001);
        self::assertSame('warning', $plan['risks'][0]['level'], 'Unerforschtes Ziel wird als Risiko genannt');
        self::assertTrue($plan['can_launch']);

        try {
            $this->app->fleets->plan($id, 'explore', 'G-002/SEC-0001/SYS-0001', [], self::T0);
            self::fail('Andere Galaxie');
        } catch (GameException $e) {
            self::assertSame('OUT_OF_RANGE', $e->errorCode);
        }
        try {
            $this->app->fleets->plan($id, 'teleport', $target, [], self::T0);
            self::fail('Unbekannte Mission');
        } catch (GameException $e) {
            self::assertSame('UNKNOWN_MISSION', $e->errorCode);
        }
    }

    // ------------------------------------------------------------------ Missionen

    public function testMissingFuelBlocksLaunchWithoutSideEffects(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $this->hangar($f['colony_id'], 'probe', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Leer', ['probe' => 1], self::T0);
        $target = $this->unknownSystem($f);
        $this->app->colonies->settle($f['colony_id'], self::T0);
        $deut = $this->stock($f['colony_id'], 'deuterium');
        if ($deut > 0) {
            $this->app->ledger->debit($wid, 'colony', $f['colony_id'], ['deuterium' => $deut], 'test', null, null, self::T0);
        }
        $plan = $this->app->fleets->plan($id, 'explore', $target, [], self::T0);
        self::assertFalse($plan['can_launch']);
        self::assertArrayHasKey('deuterium', $plan['missing']);
        try {
            $this->app->fleets->launch($id, 'explore', $target, [], self::T0);
            self::fail('Ohne Treibstoff kein Start');
        } catch (GameException $e) {
            self::assertSame('INSUFFICIENT_RESOURCES', $e->errorCode);
        }
        self::assertSame('docked', $this->app->fleets->fleet($id)['status'], 'Transaktion vollständig zurückgerollt');
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM fleet_missions WHERE fleet_id = ?', [$id]));
    }

    public function testExploreDiscoversSystemPaysFuelAndReturns(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $this->hangar($f['colony_id'], 'probe', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Sonde 1', ['probe' => 1], self::T0);
        $target = $this->unknownSystem($f);
        $deut = $this->stock($f['colony_id'], 'deuterium');
        $m = $this->app->fleets->launch($id, 'explore', $target, [], self::T0);
        $fuel = (int) round($m['fuel']['deuterium'] * Units::SCALE);
        self::assertGreaterThan(0, $fuel);
        self::assertSame($deut - $fuel, $this->stock($f['colony_id'], 'deuterium'), 'Treibstoff wird beim Start gebucht');
        self::assertSame('in_flight', $this->app->fleets->fleet($id)['status']);

        // Unterwegs gesperrt: keine zweite Mission, kein Aufteilen, kein Auflösen
        foreach ([
            fn () => $this->app->fleets->launch($id, 'explore', $target, [], self::T0),
            fn () => $this->app->fleets->split($id, ['probe' => 1], 'Xy', self::T0),
            fn () => $this->app->fleets->dissolve($id, self::T0),
        ] as $call) {
            try {
                $call();
                self::fail('Flotte im Flug ist gesperrt');
            } catch (GameException $e) {
                self::assertSame('FLEET_BUSY', $e->errorCode);
            }
        }

        $this->process($wid, $m['arrive_at']);
        self::assertTrue((bool) $this->app->db->fetchValue("SELECT 1 FROM discovered_objects WHERE empire_id = ? AND coord = ? AND detail_level = 3", [$f['empire_id'], $target]));
        $mission = $this->app->db->fetchOne('SELECT * FROM fleet_missions WHERE id = ?', [$m['mission_id']]);
        self::assertSame('returning', $mission['state']);
        self::assertSame($m['return_at'], (int) $mission['return_at']);

        $this->process($wid, $m['return_at']);
        $fleet = $this->app->fleets->fleet($id);
        self::assertSame('docked', $fleet['status']);
        self::assertSame($f['coord'], $fleet['location_coord']);
        self::assertSame($f['colony_id'], (int) $fleet['colony_id']);
        self::assertSame('completed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
        self::assertSame(2, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM notifications WHERE category = 'fleet'"));
    }

    public function testOfflineCatchUpRunsArrivalAndReturnInOrder(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $this->hangar($f['colony_id'], 'probe', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Sonde', ['probe' => 1], self::T0);
        $m = $this->app->fleets->launch($id, 'explore', $this->unknownSystem($f), [], self::T0);
        $this->process($wid, $m['return_at'] + 3_600_000);  // weit nach der Rückkehr, ein Aufruf
        self::assertSame('docked', $this->app->fleets->fleet($id)['status']);
        self::assertSame('completed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
        // Idempotenz: nochmaliges Verarbeiten ändert nichts
        $this->app->processor->processDue($wid);
        self::assertSame(1, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM fleet_missions'));
    }

    public function testTransportDeliversCargoAndChecksCapacity(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $second = $this->secondColony($f);
        $this->hangar($f['colony_id'], 'small_transport', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Frachter', ['small_transport' => 1], self::T0);
        $cap = (float) $this->app->content->ship('small_transport')['stats']['cargo'];

        foreach ([
            [['metal' => $cap + 1], 'CARGO_EXCEEDS_CAPACITY'],
            [['research_points' => 10], 'INVALID_CARGO'],
            [['credits' => 10], 'INVALID_CARGO'],
            [['metal' => -5], 'INVALID_CARGO'],
            [[], 'NOTHING_TO_TRANSPORT'],
        ] as [$cargo, $code]) {
            try {
                $this->app->fleets->plan($id, 'transport', $second['coord'], $cargo, self::T0);
                self::fail("Erwartet $code");
            } catch (GameException $e) {
                self::assertSame($code, $e->errorCode);
            }
        }
        try {
            $this->app->fleets->plan($id, 'transport', $this->colonyTarget($f, 1), ['metal' => 10], self::T0);
            self::fail('Transport nur zu eigenen Kolonien');
        } catch (GameException $e) {
            self::assertSame('INVALID_TARGET', $e->errorCode);
        }

        $metal = $this->stock($f['colony_id'], 'metal');
        $m = $this->app->fleets->launch($id, 'transport', $second['coord'], ['metal' => 1000, 'crystals' => 500], self::T0);
        self::assertSame($metal - 1_000_000, $this->stock($f['colony_id'], 'metal'));
        self::assertSame(['crystals' => 500_000, 'metal' => 1_000_000], $this->sorted($this->app->fleets->cargo($id)));

        $this->process($wid, $m['arrive_at']);
        $this->app->colonies->settle($second['colony_id'], $m['arrive_at']);
        self::assertGreaterThanOrEqual(1_000_000, $this->stock($second['colony_id'], 'metal'));
        self::assertSame([], $this->app->fleets->cargo($id), 'Fracht vollständig entladen');
        $this->process($wid, (int) $this->app->db->fetchValue('SELECT return_at FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
        self::assertSame($f['colony_id'], (int) $this->app->fleets->fleet($id)['colony_id']);
    }

    public function testStationMovesFleetToOtherColony(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $second = $this->secondColony($f);
        $this->hangar($f['colony_id'], 'scout', 2);
        $id = $this->app->fleets->create($f['colony_id'], 'Wache', ['scout' => 2], self::T0);
        $m = $this->app->fleets->launch($id, 'station', $second['coord'], [], self::T0);
        self::assertNull($m['return_at']);
        $this->process($wid, $m['arrive_at']);
        $fleet = $this->app->fleets->fleet($id);
        self::assertSame('docked', $fleet['status']);
        self::assertSame($second['colony_id'], (int) $fleet['colony_id']);
        self::assertSame('completed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
        // Auflösen an der neuen Kolonie: Schiffe landen in deren Hangar
        $this->app->fleets->dissolve($id, $m['arrive_at']);
        self::assertSame(['scout' => 2], $this->hangarOf($second['colony_id']));
    }

    public function testRecallTurnsFleetAround(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $this->hangar($f['colony_id'], 'probe', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Sonde', ['probe' => 1], self::T0);
        $target = $this->unknownSystem($f);
        $m = $this->app->fleets->launch($id, 'explore', $target, [], self::T0);
        $half = self::T0 + intdiv($m['arrive_at'] - self::T0, 2);
        $this->process($wid, $half);
        $r = $this->app->fleets->recall($id, $half);
        self::assertSame($half + ($half - self::T0), $r['return_at']);
        $this->process($wid, $m['arrive_at']);
        self::assertFalse((bool) $this->app->db->fetchValue('SELECT 1 FROM discovered_objects WHERE empire_id = ? AND coord = ?', [$f['empire_id'], $target]), 'Zurückgerufen: nichts erkundet');
        $this->process($wid, $r['return_at']);
        self::assertSame('docked', $this->app->fleets->fleet($id)['status']);
        try {
            $this->app->fleets->recall($id, $r['return_at']);
            self::fail('Nichts mehr zurückzurufen');
        } catch (GameException $e) {
            self::assertSame('NOT_RECALLABLE', $e->errorCode);
        }
    }

    public function testColonizeFoundsColonyAndConsumesColonyShip(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $target = $this->colonyTarget($f);
        $this->hangar($f['colony_id'], 'colony_ship', 1);
        $this->hangar($f['colony_id'], 'small_transport', 1);
        $plain = $this->app->fleets->create($f['colony_id'], 'Ohne', ['small_transport' => 1], self::T0);
        try {
            $this->app->fleets->plan($plain, 'colonize', $target, [], self::T0);
            self::fail('Ohne Kolonieschiff keine Kolonie');
        } catch (GameException $e) {
            self::assertSame('NO_COLONY_SHIP', $e->errorCode);
        }
        $this->app->fleets->dissolve($plain, self::T0);
        $id = $this->app->fleets->create($f['colony_id'], 'Siedler', ['colony_ship' => 1, 'small_transport' => 1], self::T0);
        try {
            $this->app->fleets->plan($id, 'colonize', $this->unknownSystem($f) . '/P-01', [], self::T0);
            self::fail('Nur in erkundeten Systemen');
        } catch (GameException $e) {
            self::assertContains($e->errorCode, ['UNKNOWN_TARGET', 'INVALID_TARGET']);
        }
        $m = $this->app->fleets->launch($id, 'colonize', $target, ['metal' => 800], self::T0, 'Neue Hoffnung');
        $this->process($wid, $m['arrive_at']);

        $colony = $this->app->db->fetchOne('SELECT c.* FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE b.coord = ?', [$target]);
        self::assertNotNull($colony);
        self::assertSame('Neue Hoffnung', $colony['name']);
        self::assertSame(0, (int) $colony['is_homeworld']);
        self::assertSame($f['empire_id'], (int) $colony['empire_id']);
        self::assertSame(1, (int) $this->app->db->fetchValue("SELECT level FROM building_instances WHERE colony_id = ? AND building_id = 'colony_hq'", [(int) $colony['id']]));
        self::assertGreaterThanOrEqual(800_000, $this->stock((int) $colony['id'], 'metal'), 'Fracht wird Grundstock der Kolonie');
        self::assertSame(['small_transport' => 1], $this->app->fleets->units($id), 'Kolonieschiff verbraucht');
        self::assertSame((int) $colony['id'], (int) $this->app->fleets->fleet($id)['colony_id']);
        self::assertSame('completed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
        self::assertTrue((bool) $this->app->db->fetchValue("SELECT 1 FROM notifications WHERE category = 'colony' AND title LIKE '%Neue Hoffnung%'"));

        // Reines Kolonieschiff: Die Flotte geht auf, das Missionsprotokoll bleibt (Migration 0005)
        $this->hangar($f['colony_id'], 'colony_ship', 1);
        $solo = $this->app->fleets->create($f['colony_id'], 'Einzel', ['colony_ship' => 1], self::T0);
        $second = $this->colonyTarget($f, 1);
        $m2 = $this->app->fleets->launch($solo, 'colonize', $second, [], self::T0);
        $this->process($wid, $m2['arrive_at']);
        self::assertNull($this->app->db->fetchOne('SELECT id FROM fleets WHERE id = ?', [$solo]), 'leere Flotte wird gelöscht');
        $log = $this->app->fleets->overview($f['empire_id'])['recent_missions'];
        $entry = array_values(array_filter($log, static fn (array $x) => $x['id'] === $m2['mission_id']))[0] ?? null;
        self::assertNotNull($entry, 'Mission bleibt im Protokoll');
        self::assertNull($entry['fleet_id']);
        self::assertTrue($entry['result']['colonized']);
        // Auflösen löscht das Protokoll ebenfalls nicht
        $this->app->fleets->dissolve($id, $m2['arrive_at']);
        self::assertSame('completed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
    }

    public function testColonizeFailsWhenTargetTakenMeanwhile(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $target = $this->colonyTarget($f);
        $this->hangar($f['colony_id'], 'colony_ship', 1);
        $id = $this->app->fleets->create($f['colony_id'], 'Siedler', ['colony_ship' => 1], self::T0);
        $m = $this->app->fleets->launch($id, 'colonize', $target, [], self::T0);
        $this->addRivalWithColony($wid, $target);
        $this->process($wid, $m['arrive_at']);
        self::assertSame('returning', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
        $ret = (int) $this->app->db->fetchValue('SELECT return_at FROM fleet_missions WHERE id = ?', [$m['mission_id']]);
        $this->process($wid, $ret);
        self::assertSame('failed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
        self::assertSame(['colony_ship' => 1], $this->app->fleets->units($id), 'Kolonieschiff bleibt erhalten');
        self::assertSame('Rivale', $this->app->db->fetchValue('SELECT e.name FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id JOIN empires e ON e.id = c.empire_id WHERE b.coord = ?', [$target]));
    }

    public function testExportImportKeepsFleetsAndMissions(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $this->hangar($f['colony_id'], 'probe', 2);
        $this->hangar($f['colony_id'], 'small_transport', 1);
        $docked = $this->app->fleets->create($f['colony_id'], 'Heimwache', ['small_transport' => 1], self::T0);
        $this->app->ledger->debit($wid, 'colony', $f['colony_id'], ['metal' => 2_000], 'test', null, null, self::T0);
        $this->app->ledger->credit($wid, 'fleet', $docked, ['metal' => 2_000], 'test', null, null, self::T0);
        $flying = $this->app->fleets->create($f['colony_id'], 'Kundschafter', ['probe' => 2], self::T0);
        $m = $this->app->fleets->launch($flying, 'explore', $this->unknownSystem($f), [], self::T0);

        $data = json_decode(json_encode($this->app->saves->export($wid), JSON_THROW_ON_ERROR), true);
        self::assertCount(2, $data['fleets']);
        $newWorld = $this->app->saves->import($this->userId(), $data);
        $fleets = $this->app->db->fetchAll('SELECT * FROM fleets WHERE world_id = ? ORDER BY id', [$newWorld]);
        self::assertCount(2, $fleets);
        self::assertSame('docked', $fleets[0]['status']);
        self::assertNotNull($fleets[0]['colony_id']);
        self::assertSame(['metal' => 2_000], $this->app->fleets->cargo((int) $fleets[0]['id']));
        self::assertSame('in_flight', $fleets[1]['status']);
        $mission = $this->app->db->fetchOne('SELECT * FROM fleet_missions WHERE fleet_id = ?', [(int) $fleets[1]['id']]);
        self::assertSame('outbound', $mission['state']);
        self::assertSame($m['arrive_at'] - self::T0, (int) $mission['arrive_at'] - (int) $mission['depart_at']);
        self::assertSame(FleetService::EVENT_ARRIVE, $this->app->db->fetchValue('SELECT event_type FROM scheduled_events WHERE id = ?', [(int) $mission['event_id']]));

        $bad = $data;
        $bad['fleets'][0]['units'] = ['probe' => -1];
        try {
            $this->app->saves->import($this->userId(), $bad);
            self::fail('Ungültige Flotte');
        } catch (GameException $e) {
            self::assertSame('INVALID_SAVE', $e->errorCode);
        }
    }

    /**
     * @param array<string, int> $a
     * @return array<string, int>
     */
    private function sorted(array $a): array
    {
        ksort($a);
        return $a;
    }
}
