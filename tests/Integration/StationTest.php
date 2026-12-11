<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Domain\GameException;
use Aeternis\Economy\Units;
use Aeternis\Tests\Support\GameTestCase;
use Aeternis\Universe\Coordinate;

final class StationTest extends GameTestCase
{
    private const HOUR = 3_600_000;

    /** @return array<string, mixed> gegründete Welt mit Ressourcen und Raumstationstechnik */
    private function world(int $stationTech = 1): array
    {
        $f = $this->foundedWorld();
        $this->app->ledger->credit((int) $f['world']['id'], 'colony', $f['colony_id'], [
            'metal' => 100_000_000, 'crystals' => 100_000_000, 'deuterium' => 10_000_000, 'alloys' => 10_000_000, 'microchips' => 1_000_000,
        ], 'test', null, null, self::T0);
        if ($stationTech > 0) {
            $this->tech($f, 'station_engineering', $stationTech);
        }
        return $f;
    }

    private function tech(array $f, string $id, int $level): void
    {
        $this->app->db->execute(
            'INSERT INTO empire_technologies (empire_id, technology_id, level, researched_at) VALUES (?, ?, ?, 0)
             ON CONFLICT (empire_id, technology_id) DO UPDATE SET level = excluded.level',
            [$f['empire_id'], $id, $level],
        );
    }

    private function process(int $worldId, int $atMs): void
    {
        $this->clock->advance($atMs - $this->clock->realNowMs());
        $this->app->processor->processDue($worldId);
    }

    /** Körper eines der Typen in einem (dafür entdeckten) System nahe der Heimat. */
    private function bodyOfType(array $f, array $types): string
    {
        $u = $this->app->universe;
        $seed = (int) $f['world']['seed'];
        $c = Coordinate::parse($f['coord']);
        $systems = array_merge([(string) $c->systemCoord()], array_column($u->neighbours($seed, $c->galaxy, (int) $c->sector, (int) $c->system, 40), 'coord'));
        foreach ($systems as $sys) {
            $s = Coordinate::parse($sys);
            foreach ($u->system($seed, $s->galaxy, (int) $s->sector, (int) $s->system)['bodies'] as $b) {
                if ($b['coord'] !== $f['coord'] && in_array($b['type'], $types, true)) {
                    $this->app->worlds->discover((int) $f['world']['id'], $f['empire_id'], $sys, 3, self::T0);
                    return (string) $b['coord'];
                }
            }
        }
        self::fail('Kein passender Himmelskörper gefunden');
    }

    /** Gründet direkt eine Station und schließt den Kernbau ab. */
    private function station(array $f, ?string $coord = null): int
    {
        $wid = (int) $f['world']['id'];
        $id = $this->app->stations->found($wid, $f['empire_id'], Coordinate::parse($coord ?? $f['coord']), 'Testbasis', self::T0);
        $this->process($wid, self::T0 + self::HOUR);
        return $id;
    }

    private function fund(array $f, int $stationId): void
    {
        $this->app->ledger->credit((int) $f['world']['id'], 'station', $stationId, ['metal' => 10_000_000, 'crystals' => 10_000_000, 'alloys' => 1_000_000, 'deuterium' => 1_000_000], 'test', null, null, self::T0);
    }

    /**
     * Baut ein Modul am ersten passenden freien Punkt (optional eines bestimmten Elternmoduls).
     * @return array<string, mixed>
     */
    private function attach(int $stationId, string $module, int $nowMs, ?int $parent = null, mixed $payer = null): array
    {
        $view = $this->app->stations->view($stationId, $nowMs);
        foreach ($view['free_points'] as $p) {
            if ($parent !== null && $p['module_id'] !== $parent) {
                continue;
            }
            foreach (range(0, 3) as $roll) {
                try {
                    return $this->app->stations->buildModule($stationId, ['module_id' => $module, 'parent_id' => $p['module_id'], 'point_id' => $p['point_id'], 'roll' => $roll, 'payer' => $payer], $nowMs);
                } catch (GameException $e) {
                    if (!in_array($e->errorCode, ['COLLISION'], true)) {
                        throw $e;
                    }
                }
            }
        }
        self::fail("Kein Platz für $module");
    }

    private function finishQueue(int $worldId, int $stationId): int
    {
        $last = (int) $this->app->db->fetchValue("SELECT MAX(finish_at) FROM station_orders WHERE station_id = ? AND status = 'pending'", [$stationId]);
        $this->process($worldId, $last);
        return $last;
    }

    // ------------------------------------------------------------------ Tests

    public function testConstructMissionFoundsStationAndCoreBecomesOperational(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $this->app->db->execute("INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, 'construction_ship', 1)", [$f['colony_id']]);
        $fleet = $this->app->fleets->create($f['colony_id'], 'Bautrupp', ['construction_ship' => 1], self::T0);
        $before = $this->app->ledger->stocks('colony', $f['colony_id']);
        $plan = $this->app->fleets->plan($fleet, 'construct', $f['coord'], ['metal' => 500], self::T0, 'Wacht');
        self::assertSame('Wacht', $plan['target']['name']);
        self::assertEquals(3000, $plan['target']['kit']['metal']);
        $m = $this->app->fleets->launch($fleet, 'construct', $f['coord'], ['metal' => 500], self::T0, 'Wacht');
        $after = $this->app->ledger->stocks('colony', $f['colony_id']);
        self::assertGreaterThanOrEqual(3500 * Units::SCALE, $before['metal'] - $after['metal'], 'Bausatz und Fracht kommen aus der Kolonie');

        $this->process($wid, $m['arrive_at']);
        $station = $this->app->db->fetchOne('SELECT * FROM stations WHERE world_id = ?', [$wid]);
        self::assertNotNull($station);
        self::assertSame('Wacht', $station['name']);
        self::assertNull($this->app->db->fetchOne('SELECT id FROM fleets WHERE id = ?', [$fleet]), 'Konstruktionsschiff wurde zum Kern');
        $sid = (int) $station['id'];
        self::assertSame(500 * Units::SCALE, $this->app->ledger->stocks('station', $sid)['metal'], 'Fracht im Stationslager');
        $view = $this->app->stations->view($sid, $m['arrive_at']);
        self::assertSame('building', $view['modules'][0]['status']);
        self::assertCount(1, $view['queue']);

        $this->finishQueue($wid, $sid);
        $view = $this->app->stations->view($sid, $this->clock->realNowMs());
        self::assertSame('online', $view['modules'][0]['status']);
        self::assertSame(['used' => 0, 'max' => 4], $view['stats']['slots']);
        self::assertEquals(12, $view['stats']['energy']['supply']);
        self::assertCount(6, $view['free_points']);
        self::assertTrue((bool) $this->app->db->fetchValue("SELECT 1 FROM notifications WHERE category = 'station' AND title LIKE '%Wacht in Betrieb%'"));
        self::assertSame('completed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$m['mission_id']]));
    }

    public function testConstructRequiresShipTechnologyAndFreeSite(): void
    {
        $f = $this->world(0);
        $this->app->db->execute("INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, 'construction_ship', 1), (?, 'probe', 1)", [$f['colony_id'], $f['colony_id']]);
        $probe = $this->app->fleets->create($f['colony_id'], 'Sonde', ['probe' => 1], self::T0);
        $builder = $this->app->fleets->create($f['colony_id'], 'Bau', ['construction_ship' => 1], self::T0);
        $cases = [
            [$probe, 'NO_CONSTRUCTION_SHIP'],
            [$builder, 'REQUIREMENTS_NOT_MET'],
        ];
        foreach ($cases as [$fid, $code]) {
            try {
                $this->app->fleets->plan($fid, 'construct', $f['coord'], [], self::T0);
                self::fail("$code erwartet");
            } catch (GameException $e) {
                self::assertSame($code, $e->errorCode);
            }
        }
        $this->tech($f, 'station_engineering', 1);
        $this->station($f);
        try {
            $this->app->fleets->plan($builder, 'construct', $f['coord'], [], self::T0);
            self::fail('Nur eine Station je Himmelskörper');
        } catch (GameException $e) {
            self::assertSame('STATION_EXISTS', $e->errorCode);
        }
    }

    public function testFailedOrRecalledConstructionReturnsKit(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $this->app->db->execute("INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, 'construction_ship', 2)", [$f['colony_id']]);
        $target = $this->bodyOfType($f, ['gas_giant', 'ice_giant', 'barren', 'desert', 'toxic', 'volcanic', 'ice', 'dwarf', 'asteroid_belt']);
        $a = $this->app->fleets->create($f['colony_id'], 'Bau A', ['construction_ship' => 1], self::T0);
        $b = $this->app->fleets->create($f['colony_id'], 'Bau B', ['construction_ship' => 1], self::T0);
        $metal0 = $this->app->colonies->settle($f['colony_id'], self::T0)['metal'];
        $ma = $this->app->fleets->launch($a, 'construct', $target, [], self::T0);
        $mb = $this->app->fleets->launch($b, 'construct', $f['coord'], [], self::T0);
        // Ziel von A wird vorher belegt → Bau scheitert, Bausatz kehrt zurück
        $this->app->stations->found($wid, $f['empire_id'], Coordinate::parse($target), 'Zuvorgekommen', self::T0);
        $this->app->fleets->recall($b, self::T0 + 10_000);
        $this->process($wid, max($ma['arrive_at'], self::T0 + 20_000));
        $ret = (int) $this->app->db->fetchValue('SELECT MAX(return_at) FROM fleet_missions WHERE id IN (?, ?)', [$ma['mission_id'], $mb['mission_id']]);
        $this->process($wid, $ret);
        self::assertSame('failed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$ma['mission_id']]));
        self::assertSame('completed', $this->app->db->fetchValue('SELECT state FROM fleet_missions WHERE id = ?', [$mb['mission_id']]));
        self::assertSame(['construction_ship' => 1], $this->app->fleets->units($a));
        self::assertSame(['construction_ship' => 1], $this->app->fleets->units($b));
        $metal1 = $this->app->colonies->settle($f['colony_id'], $ret)['metal'];
        self::assertGreaterThanOrEqual($metal0, $metal1, 'beide Bausätze sind zurück im Lager (abzüglich nichts, Produktion läuft weiter)');
    }

    public function testPlacementRulesAreEnforcedServerSide(): void
    {
        $f = $this->world();
        $sid = $this->station($f);
        $this->fund($f, $sid);
        $now = $this->clock->realNowMs();
        $core = $this->app->stations->view($sid, $now)['modules'][0]['id'];
        $expect = function (string $code, array $in) use ($sid, $now): void {
            try {
                $this->app->stations->planModule($sid, $in + ['roll' => 0], $now);
                self::fail("$code erwartet");
            } catch (GameException $e) {
                self::assertSame($code, $e->errorCode, json_encode($in));
            }
        };
        $expect('UNKNOWN_MODULE', ['module_id' => 'nope', 'parent_id' => $core, 'point_id' => 'px']);
        $expect('CORE_UNIQUE', ['module_id' => 'core_outpost', 'parent_id' => $core, 'point_id' => 'px']);
        $expect('INVALID_PARENT', ['module_id' => 'corridor', 'parent_id' => 999999, 'point_id' => 'px']);
        $expect('UNKNOWN_POINT', ['module_id' => 'corridor', 'parent_id' => $core, 'point_id' => 'zz']);
        $expect('REQUIREMENTS_NOT_MET', ['module_id' => 'junction', 'parent_id' => $core, 'point_id' => 'px']);   // Stufe 2
        $expect('REQUIREMENTS_NOT_MET', ['module_id' => 'gas_collector', 'parent_id' => $core, 'point_id' => 'px']); // Orbit
        $this->app->stations->buildModule($sid, ['module_id' => 'corridor', 'parent_id' => $core, 'point_id' => 'px', 'roll' => 0], $now);
        $expect('POINT_OCCUPIED', ['module_id' => 'corridor', 'parent_id' => $core, 'point_id' => 'px']);

        // Kollision: Irgendeine Lage eines großen Paneels durchdringt den Korridor oder den Kern – wird nie gespeichert
        $count = (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM station_module_instances WHERE station_id = ?', [$sid]);
        $collisions = 0;
        $this->tech($f, 'station_engineering', 2);
        $this->app->db->execute('UPDATE stations SET tier = 2 WHERE id = ?', [$sid]);
        foreach ($this->app->stations->view($sid, $now)['free_points'] as $p) {
            foreach (range(0, 3) as $roll) {
                try {
                    $this->app->stations->planModule($sid, ['module_id' => 'solar_large', 'parent_id' => $p['module_id'], 'point_id' => $p['point_id'], 'roll' => $roll], $now);
                } catch (GameException $e) {
                    self::assertSame('COLLISION', $e->errorCode);
                    self::assertNotEmpty($e->details['modules']);
                    $collisions++;
                }
            }
        }
        self::assertGreaterThan(0, $collisions);
        self::assertSame($count, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM station_module_instances WHERE station_id = ?', [$sid]));
        $this->app->db->execute('UPDATE stations SET tier = 1 WHERE id = ?', [$sid]);

        // Modulplätze: Stufe 1 hat 4 Plätze (Module im Bau zählen mit)
        $this->finishQueue((int) $f['world']['id'], $sid);
        $now = $this->clock->realNowMs();
        foreach (['solar_small', 'docking_arm', 'storage_container'] as $mod) {
            $this->attach($sid, $mod, $now);
        }
        try {
            $this->attach($sid, 'sensor_array', $now);
            self::fail('Modulplätze überschritten');
        } catch (GameException $e) {
            self::assertContains($e->errorCode, ['SLOTS_EXCEEDED', 'QUEUE_FULL']);
        }
    }

    public function testPayerIsStationOrColonyInSameSystem(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $remote = $this->bodyOfType($f, ['gas_giant', 'ice_giant', 'barren', 'dwarf', 'asteroid_belt', 'ice', 'volcanic', 'desert', 'toxic']);
        $sid = $this->station($f);
        $now = $this->clock->realNowMs();
        $core = $this->app->stations->view($sid, $now)['modules'][0]['id'];
        $in = ['module_id' => 'corridor', 'parent_id' => $core, 'point_id' => 'px', 'roll' => 0];
        $plan = $this->app->stations->planModule($sid, $in, $now);
        self::assertFalse($plan['can_build'], 'leeres Stationslager');
        self::assertArrayHasKey('metal', $plan['missing']);
        $colonyMetal = $this->app->colonies->settle($f['colony_id'], $now)['metal'];
        $order = $this->app->stations->buildModule($sid, $in + ['payer' => ['colony_id' => $f['colony_id']]], $now);
        self::assertSame('colony', $order['payer']['type']);
        self::assertSame($colonyMetal - 300 * Units::SCALE, $this->app->ledger->stocks('colony', $f['colony_id'])['metal']);

        // Eine Station in einem anderen System darf die Heimatkolonie nicht belasten
        if (Coordinate::parse($remote)->systemCoord() != Coordinate::parse($f['coord'])->systemCoord()) {
            $other = $this->station($f, $remote);
            $oc = $this->app->stations->view($other, $this->clock->realNowMs())['modules'][0]['id'];
            try {
                $this->app->stations->planModule($other, ['module_id' => 'corridor', 'parent_id' => $oc, 'point_id' => 'px', 'roll' => 0, 'payer' => ['colony_id' => $f['colony_id']]], $this->clock->realNowMs());
                self::fail('Fremdes System als Zahler');
            } catch (GameException $e) {
                self::assertSame('INVALID_PAYER', $e->errorCode);
            }
        }
        unset($wid);
    }

    public function testEnergyPriorityAndExtractorProduction(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $sid = $this->station($f, $this->bodyOfType($f, ['asteroid_belt', 'barren', 'dwarf', 'volcanic', 'ice']));
        $this->fund($f, $sid);
        $now = $this->clock->realNowMs();
        $extractor = $this->attach($sid, 'ore_extractor', $now)['module_instance_id'];
        $turret = $this->attach($sid, 'laser_turret', $now)['module_instance_id'];
        $now = $this->finishQueue($wid, $sid);
        $v = $this->app->stations->view($sid, $now);
        $status = array_column($v['modules'], 'status', 'id');
        // Kern 12, Turm 8 (Verteidigung zuerst), Abbau 10 (Industrie) → Abbau ohne Energie
        self::assertSame('online', $status[$turret]);
        self::assertSame('offline', $status[$extractor]);
        self::assertEquals(-6, $v['stats']['energy']['balance']);
        self::assertSame([], $v['stats']['production']);

        // Spieler schaltet den Turm ab → Abbau läuft
        $this->app->stations->toggle($sid, $turret, false, $now);
        $v = $this->app->stations->view($sid, $now);
        $status = array_column($v['modules'], 'status', 'id');
        self::assertSame('disabled', $status[$turret]);
        self::assertSame('online', $status[$extractor]);
        self::assertEquals(['metal' => 40], $v['stats']['production']);

        $metal = $this->app->stations->settle($sid, $now)['metal'];
        $this->app->stations->settle($sid, $now + self::HOUR);
        self::assertSame($metal, $this->app->ledger->stocks('station', $sid)['metal'], 'Lager über der Grenze: keine Förderung (getrennt geprüft)');

        // Solarpaneele: alles in Betrieb
        $this->app->stations->toggle($sid, $turret, true, $now + self::HOUR);
        $this->attach($sid, 'solar_small', $now + self::HOUR);
        $end = $this->finishQueue($wid, $sid);
        $v = $this->app->stations->view($sid, $end);
        self::assertSame(['online'], array_values(array_unique(array_column($v['modules'], 'status'))));
        self::assertEquals(60, $v['stats']['defense']);
    }

    public function testExtractorFillsEmptyStorageUpToCapacity(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $sid = $this->station($f, $this->bodyOfType($f, ['asteroid_belt', 'barren', 'dwarf', 'volcanic', 'ice']));
        $now = $this->clock->realNowMs();
        $this->app->ledger->credit($wid, 'station', $sid, ['metal' => 900_000, 'crystals' => 300_000], 'test', null, null, $now);
        $this->attach($sid, 'ore_extractor', $now);
        $done = $this->finishQueue($wid, $sid);
        self::assertSame(0, $this->app->ledger->stocks('station', $sid)['metal'] ?? 0);
        $this->app->stations->settle($sid, $done + self::HOUR);
        self::assertSame(40 * Units::SCALE, $this->app->ledger->stocks('station', $sid)['metal']);
        $this->app->stations->settle($sid, $done + 1000 * self::HOUR);
        self::assertSame(3000 * Units::SCALE, $this->app->ledger->stocks('station', $sid)['metal'], 'Lagergrenze des Kerns');
    }

    public function testQueueCancelRefundDemolishAndConnectivity(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $sid = $this->station($f);
        $this->fund($f, $sid);
        $now = $this->clock->realNowMs();
        $stock = fn (): int => $this->app->stations->projection($sid, $this->clock->realNowMs())['metal'];
        $m0 = $stock();
        $corridor = $this->attach($sid, 'corridor', $now);
        $panel = $this->attach($sid, 'solar_small', $now, $corridor['module_instance_id']);
        self::assertSame($m0 - 500 * Units::SCALE, $stock());
        // Nur der letzte Auftrag ist stornierbar; unbegonnen voll erstattet, Instanz verschwindet
        try {
            $this->app->stations->cancel($sid, $corridor['order_id'], $now);
            self::fail('nur letzter Auftrag');
        } catch (GameException $e) {
            self::assertSame('CANCEL_ORDER', $e->errorCode);
        }
        $r = $this->app->stations->cancel($sid, $panel['order_id'], $now);
        self::assertFalse($r['in_progress']);
        self::assertSame($m0 - 300 * Units::SCALE, $stock());
        self::assertNull($this->app->db->fetchOne('SELECT id FROM station_module_instances WHERE id = ?', [$panel['module_instance_id']]));

        $panel = $this->attach($sid, 'solar_small', $now, $corridor['module_instance_id']);
        $end = $this->finishQueue($wid, $sid);
        try {
            $this->app->stations->demolish($sid, $corridor['module_instance_id'], $end);
            self::fail('Station muss zusammenhängen');
        } catch (GameException $e) {
            self::assertSame('HAS_CHILDREN', $e->errorCode);
        }
        $before = $this->app->stations->settle($sid, $end)['metal'];
        $r = $this->app->stations->demolish($sid, $panel['module_instance_id'], $end);
        self::assertEquals(100, $r['refund']['metal']);
        self::assertSame($before + 100 * Units::SCALE, $this->app->ledger->stocks('station', $sid)['metal']);
        $this->app->stations->demolish($sid, $corridor['module_instance_id'], $end);
        $core = $this->app->stations->view($sid, $end)['modules'][0]['id'];
        try {
            $this->app->stations->demolish($sid, $core, $end);
            self::fail('Kern bleibt');
        } catch (GameException $e) {
            self::assertSame('CORE_REQUIRED', $e->errorCode);
        }
        self::assertCount(6, $this->app->stations->view($sid, $end)['free_points'], 'nach dem Abbau sind alle Anschlüsse frei');
    }

    public function testUpgradeModuleAndStationTier(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $sid = $this->station($f);
        $this->fund($f, $sid);
        $now = $this->clock->realNowMs();
        $panel = $this->attach($sid, 'solar_small', $now)['module_instance_id'];
        $now = $this->finishQueue($wid, $sid);
        $up = $this->app->stations->upgradeModule($sid, $panel, null, $now);
        self::assertSame(2, $up['level']);
        self::assertEquals(320, $up['cost']['metal']);
        try {
            $this->app->stations->upgradeModule($sid, $panel, null, $now);
            self::fail('ein Auftrag je Modul');
        } catch (GameException $e) {
            self::assertSame('MODULE_BUSY', $e->errorCode);
        }
        $now = $this->finishQueue($wid, $sid);
        $v = $this->app->stations->view($sid, $now);
        self::assertEquals(12 + 37.5, $v['stats']['energy']['supply'], 'Stufe 2: +50 %');

        self::assertNotEmpty($v['next_tier']['unmet'], 'Stufe 2 braucht Raumstationstechnik 2');
        try {
            $this->app->stations->upgradeTier($sid, null, $now);
            self::fail('Forschung fehlt');
        } catch (GameException $e) {
            self::assertSame('REQUIREMENTS_NOT_MET', $e->errorCode);
        }
        $this->tech($f, 'station_engineering', 2);
        $this->app->stations->upgradeTier($sid, null, $now);
        $now = $this->finishQueue($wid, $sid);
        $v = $this->app->stations->view($sid, $now);
        self::assertSame(2, $v['tier']);
        self::assertSame(8, $v['stats']['slots']['max']);
        self::assertSame('Kleine Raumstation', $v['tier_name']);
    }

    public function testSensorArrayDiscoversNeighbours(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $sid = $this->station($f);
        $this->fund($f, $sid);
        $known = (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM discovered_objects WHERE empire_id = ? AND object_type = 'system'", [$f['empire_id']]);
        $this->attach($sid, 'sensor_array', $this->clock->realNowMs());
        $this->finishQueue($wid, $sid);
        $after = (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM discovered_objects WHERE empire_id = ? AND object_type = 'system'", [$f['empire_id']]);
        self::assertGreaterThanOrEqual($known, $after);
        self::assertSame(2, $this->app->stations->view($sid, $this->clock->realNowMs())['stats']['sensor']);
    }

    public function testConfigHashChangesWithVisibleConfiguration(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $sid = $this->station($f);
        $this->fund($f, $sid);
        $h0 = $this->app->db->fetchValue('SELECT config_hash FROM stations WHERE id = ?', [$sid]);
        $this->attach($sid, 'corridor', $this->clock->realNowMs());
        $h1 = $this->app->db->fetchValue('SELECT config_hash FROM stations WHERE id = ?', [$sid]);
        $this->finishQueue($wid, $sid);
        $h2 = $this->app->db->fetchValue('SELECT config_hash FROM stations WHERE id = ?', [$sid]);
        self::assertNotSame($h0, $h1);
        self::assertNotSame($h1, $h2, 'fertiggestellt sieht anders aus als im Bau');
        self::assertSame(16, strlen((string) $h2));
    }

    public function testExportImportKeepsStationsAndRejectsTampering(): void
    {
        $f = $this->world();
        $wid = (int) $f['world']['id'];
        $sid = $this->station($f);
        $this->fund($f, $sid);
        $corridor = $this->attach($sid, 'corridor', $this->clock->realNowMs());
        $this->finishQueue($wid, $sid);
        $this->attach($sid, 'solar_small', $this->clock->realNowMs(), (int) $corridor['module_instance_id'], $f['colony_id']);
        $hash = (string) $this->app->db->fetchValue('SELECT config_hash FROM stations WHERE id = ?', [$sid]);
        $positions = $this->app->db->fetchAll('SELECT module_definition_id, position_x, position_y, position_z, rotation_x, rotation_y, rotation_z FROM station_module_instances WHERE station_id = ? ORDER BY id', [$sid]);

        $data = json_decode(json_encode($this->app->saves->export($wid), JSON_THROW_ON_ERROR), true);
        self::assertCount(1, $data['stations']);
        self::assertCount(3, $data['stations'][0]['modules']);
        self::assertSame($f['coord'], $data['stations'][0]['orders'][0]['payer']);

        $newWorld = $this->app->saves->import($this->userId(), $data);
        $new = $this->app->db->fetchOne('SELECT * FROM stations WHERE world_id = ?', [$newWorld]);
        self::assertNotNull($new);
        self::assertSame($hash, $new['config_hash'], 'Lagen und Zustände werden identisch wiederhergestellt');
        self::assertSame($positions, $this->app->db->fetchAll('SELECT module_definition_id, position_x, position_y, position_z, rotation_x, rotation_y, rotation_z FROM station_module_instances WHERE station_id = ? ORDER BY id', [(int) $new['id']]));
        $order = $this->app->db->fetchOne("SELECT * FROM station_orders WHERE station_id = ? AND status = 'pending'", [(int) $new['id']]);
        self::assertSame('colony', $order['payer_type']);
        self::assertNotNull($order['event_id']);
        $this->process($newWorld, (int) $order['finish_at']);
        self::assertSame(0, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM station_module_instances WHERE station_id = ? AND construction_status <> 'complete'", [(int) $new['id']]));

        $expectInvalid = function (array $bad, string $label, string $reason = 'Station'): void {
            try {
                $this->app->saves->import($this->userId(), $bad);
                self::fail("$label wurde importiert");
            } catch (GameException $e) {
                self::assertSame('INVALID_SAVE', $e->errorCode, $label);
                self::assertStringContainsString($reason, $e->getMessage(), $label);
            }
        };
        $bad = $data;
        $bad['stations'][0]['modules'][2]['parent'] = 0;
        $bad['stations'][0]['modules'][2]['point'] = $data['stations'][0]['modules'][1]['point'];
        $expectInvalid($bad, 'doppelt belegter Anschlusspunkt');
        $bad = $data;
        $bad['stations'][0]['modules'][1]['definition'] = 'core_outpost';
        $expectInvalid($bad, 'zweiter Kern');
        $bad = $data;
        $bad['stations'][0]['modules'][1]['level'] = 99;
        $expectInvalid($bad, 'Stufe über Maximum');
        $bad = $data;
        $bad['stations'][0]['modules'][2]['parent'] = 2;
        $expectInvalid($bad, 'Zyklus im Modulbaum');
        $bad = $data;
        $bad['stations'][1] = $data['stations'][0];
        $expectInvalid($bad, 'zwei Stationen am selben Körper');
        $foreign = $data;
        $foreign['empires'][] = array_merge($data['empires'][0], ['ref' => 999_999, 'is_player' => false, 'is_ai' => true, 'name' => 'Rivale', 'homeworld' => null]);
        $foreign['stations'][0]['empire_ref'] = 999_999;
        $expectInvalid($foreign, 'Station über fremder Kolonie');
    }
}
