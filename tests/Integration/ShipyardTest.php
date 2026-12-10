<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Domain\GameException;
use Aeternis\Economy\Units;
use Aeternis\Ships\ShipyardService;
use Aeternis\Tests\Support\GameTestCase;
use Aeternis\Universe\Coordinate;

final class ShipyardTest extends GameTestCase
{
    private function setBuilding(int $colonyId, string $id, int $level): void
    {
        $this->app->db->execute(
            'INSERT INTO building_instances (colony_id, building_id, level, enabled) VALUES (?, ?, ?, 1)
             ON CONFLICT (colony_id, building_id) DO UPDATE SET level = excluded.level',
            [$colonyId, $id, $level],
        );
    }

    private function setTech(int $empireId, string $id, int $level): void
    {
        $this->app->db->execute(
            'INSERT INTO empire_technologies (empire_id, technology_id, level, researched_at) VALUES (?, ?, ?, ?)
             ON CONFLICT (empire_id, technology_id) DO UPDATE SET level = excluded.level',
            [$empireId, $id, $level, self::T0],
        );
    }

    private function stock(int $colonyId, string $res): int
    {
        return $this->app->ledger->stocks('colony', $colonyId)[$res] ?? 0;
    }

    /** Gegründete Welt mit Raumfahrttechnik, Orbitalwerft und reichlich Ressourcen. @return array<string, mixed> */
    private function yardWorld(int $yardLevel = 1, string $species = 'terran'): array
    {
        $f = $this->foundedWorld('test-seed', $species);
        $this->setTech($f['empire_id'], 'space_engineering', 1);
        $this->setBuilding($f['colony_id'], 'shipyard', $yardLevel);
        $this->app->ledger->credit((int) $f['world']['id'], 'colony', $f['colony_id'], [
            'metal' => 200_000_000, 'crystals' => 200_000_000, 'deuterium' => 50_000_000,
        ], 'test', null, null, self::T0);
        return $f;
    }

    private function process(int $worldId, int $atMs): void
    {
        $this->clock->advance($atMs - $this->clock->realNowMs());
        $this->app->processor->processDue($worldId);
    }

    public function testShipyardAndShipsNeedSpaceEngineering(): void
    {
        $f = $this->foundedWorld();
        $this->setBuilding($f['colony_id'], 'colony_hq', 3);
        try {
            $this->app->buildQueue->enqueue($f['colony_id'], 'shipyard', self::T0);
            self::fail('Die Orbitalwerft braucht Raumfahrttechnik');
        } catch (GameException $e) {
            self::assertSame('REQUIREMENTS_NOT_MET', $e->errorCode);
            self::assertStringContainsString('Raumfahrttechnik', $e->details['unmet'][0]['message']);
        }
        try {
            $this->app->shipyard->enqueue($f['colony_id'], 'probe', 1, self::T0);
            self::fail('Ohne Werft keine Schiffe');
        } catch (GameException $e) {
            self::assertSame('NO_SHIPYARD', $e->errorCode);
        }
        // Mit Werft, aber ohne Technologie (z. B. nach Import älterer Stände): weiterhin gesperrt
        $this->setBuilding($f['colony_id'], 'shipyard', 1);
        try {
            $this->app->shipyard->enqueue($f['colony_id'], 'probe', 1, self::T0);
            self::fail('Schiffe brauchen ihre Technologie');
        } catch (GameException $e) {
            self::assertSame('REQUIREMENTS_NOT_MET', $e->errorCode);
        }
        // Mit Technologie lässt sich die Werft errichten
        $this->setTech($f['empire_id'], 'space_engineering', 1);
        $this->app->db->execute("DELETE FROM building_instances WHERE colony_id = ? AND building_id = 'shipyard'", [$f['colony_id']]);
        $this->app->ledger->credit((int) $f['world']['id'], 'colony', $f['colony_id'], ['metal' => 10_000_000, 'crystals' => 10_000_000], 'test', null, null, self::T0);
        $order = $this->app->buildQueue->enqueue($f['colony_id'], 'shipyard', self::T0);
        self::assertSame(1, $order['target_level']);
    }

    public function testShipsAreDeliveredOneByOneIntoTheHangar(): void
    {
        $f = $this->yardWorld();
        $wid = (int) $f['world']['id'];
        $crystals = $this->stock($f['colony_id'], 'crystals');
        $order = $this->app->shipyard->enqueue($f['colony_id'], 'probe', 3, self::T0);
        $unit = $this->app->shipyard->unitCost('probe');
        self::assertSame($crystals - 3 * $unit['crystals'], $this->stock($f['colony_id'], 'crystals'));
        self::assertSame($this->app->shipyard->unitMs('probe', 1, 0.05, 1), $order['unit_ms'], 'Raumfahrttechnik 1: +5 % Schiffbautempo');
        self::assertSame(self::T0 + 3 * $order['unit_ms'], $order['finish_at']);

        // Nach anderthalb Bauzeiten ist genau ein Schiff fertig
        $this->process($wid, self::T0 + (int) (1.5 * $order['unit_ms']));
        self::assertSame(['probe' => 1], $this->app->shipyard->hangar($f['colony_id']));
        self::assertSame(1, $this->app->shipyard->pending($f['colony_id'])[0]['delivered']);
        self::assertSame(0, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM notifications WHERE category = 'shipbuilding'"));

        // Offline-Aufholen: alle restlichen Schiffe, ein Abschlussbericht
        $this->process($wid, $order['finish_at'] + 10_000);
        self::assertSame(['probe' => 3], $this->app->shipyard->hangar($f['colony_id']));
        self::assertSame([], $this->app->shipyard->pending($f['colony_id']));
        self::assertSame('completed', $this->app->db->fetchValue('SELECT status FROM ship_build_orders WHERE id = ?', [$order['id']]));
        self::assertSame(1, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM notifications WHERE category = 'shipbuilding'"));
        self::assertSame(3, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM processed_events pe JOIN scheduled_events se ON se.id = pe.event_id WHERE se.event_type = ?", [ShipyardService::EVENT]));

        // Idempotent: erneute Verarbeitung des letzten Ereignisses ändert nichts
        $eventId = (int) $this->app->db->fetchValue('SELECT event_id FROM ship_build_orders WHERE id = ?', [$order['id']]);
        self::assertFalse($this->app->processor->processOne($eventId));
        self::assertSame(['probe' => 3], $this->app->shipyard->hangar($f['colony_id']));
    }

    public function testCancelKeepsFinishedShipsAndRefundsTheRest(): void
    {
        $f = $this->yardWorld();
        $wid = (int) $f['world']['id'];
        $first = $this->app->shipyard->enqueue($f['colony_id'], 'probe', 2, self::T0);
        $order = $this->app->shipyard->enqueue($f['colony_id'], 'probe', 4, self::T0);
        self::assertSame($first['finish_at'], $order['start_at'], 'Aufträge laufen nacheinander');

        try {
            $this->app->shipyard->cancel($f['colony_id'], $first['id'], self::T0);
            self::fail('Nur der letzte Auftrag ist stornierbar');
        } catch (GameException $e) {
            self::assertSame('CANCEL_ORDER', $e->errorCode);
        }

        // Zeitpunkt: erstes Schiff des zweiten Auftrags fertig, zweites in Arbeit – Ereignis noch nicht verarbeitet
        $now = $order['start_at'] + (int) (1.5 * $order['unit_ms']);
        $this->clock->advance($now - self::T0);
        $crystals = $this->app->colonies->settle($f['colony_id'], $now)['crystals'];
        $unit = $this->app->shipyard->unitCost('probe');
        $res = $this->app->shipyard->cancel($f['colony_id'], $order['id'], $now);
        self::assertSame(1, $res['delivered']);
        self::assertSame(3, $res['cancelled']);
        self::assertTrue($res['in_progress']);
        // 2 unberührte Schiffe zu 100 %, das begonnene zu 75 %
        $expected = 2 * $unit['crystals'] + (int) floor($unit['crystals'] * 0.75);
        self::assertSame(Units::toUnits($expected), $res['refund']['crystals']);
        self::assertSame($crystals + $expected, $this->stock($f['colony_id'], 'crystals'));
        // Hangar: beide Sonden des ersten Auftrags (über Ereignisse) + eine des stornierten
        $this->app->processor->processDue($wid);
        self::assertSame(['probe' => 3], $this->app->shipyard->hangar($f['colony_id']));
        self::assertSame(0, (int) $this->app->db->fetchValue(
            "SELECT COUNT(*) FROM scheduled_events WHERE event_type = ? AND entity_id = ? AND status = 'pending'",
            [ShipyardService::EVENT, $order['id']],
        ));
    }

    public function testRequirementsLimitsAndValidation(): void
    {
        $f = $this->yardWorld();
        $o = $this->app->shipyard->overview($f['colony_id']);
        $byId = array_column($o['ships'], null, 'id');
        self::assertTrue($byId['probe']['available']);
        self::assertSame('REQUIRES_SHIPYARD', $byId['small_transport']['unmet'][0]['code']);
        $codes = array_column($byId['colony_ship']['unmet'], 'code');
        self::assertSame(['REQUIRES_SHIPYARD', 'REQUIRES_TECHNOLOGY', 'REQUIRES_TECHNOLOGY'], $codes);
        self::assertSame(1, $o['shipyard_level']);

        foreach ([0, 51] as $qty) {
            try {
                $this->app->shipyard->enqueue($f['colony_id'], 'probe', $qty, self::T0);
                self::fail("Anzahl $qty darf nicht angenommen werden");
            } catch (GameException $e) {
                self::assertSame('INVALID_QUANTITY', $e->errorCode);
            }
        }
        try {
            $this->app->shipyard->enqueue($f['colony_id'], 'death_star', 1, self::T0);
            self::fail('Unbekannter Typ');
        } catch (GameException $e) {
            self::assertSame('UNKNOWN_SHIP', $e->errorCode);
        }
        try {
            $this->app->shipyard->enqueue($f['colony_id'], 'small_transport', 1, self::T0);
            self::fail('Werftstufe 2 erforderlich');
        } catch (GameException $e) {
            self::assertSame('REQUIREMENTS_NOT_MET', $e->errorCode);
        }
        for ($i = 0; $i < 5; $i++) {
            $this->app->shipyard->enqueue($f['colony_id'], 'probe', 1, self::T0);
        }
        try {
            $this->app->shipyard->enqueue($f['colony_id'], 'probe', 1, self::T0);
            self::fail('Warteschlange voll');
        } catch (GameException $e) {
            self::assertSame('QUEUE_FULL', $e->errorCode);
        }
    }

    public function testInsufficientResourcesLeaveNoTrace(): void
    {
        $f = $this->foundedWorld();
        $this->setTech($f['empire_id'], 'space_engineering', 1);
        $this->setBuilding($f['colony_id'], 'shipyard', 1);
        $before = $this->app->ledger->stocks('colony', $f['colony_id']);
        try {
            $this->app->shipyard->enqueue($f['colony_id'], 'probe', 50, self::T0);
            self::fail('Nicht leistbar');
        } catch (GameException $e) {
            self::assertSame('INSUFFICIENT_RESOURCES', $e->errorCode);
        }
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM ship_build_orders'));
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM scheduled_events WHERE event_type = ?', [ShipyardService::EVENT]));
        self::assertSame($before['crystals'], $this->stock($f['colony_id'], 'crystals'));
    }

    public function testShipyardLevelTechnologyAndSpeciesModifiers(): void
    {
        $f = $this->yardWorld(3);
        $slow = $this->app->shipyard->unitMs('probe', 1, 0.0, 1);
        $o = $this->app->shipyard->overview($f['colony_id']);
        $probe = array_column($o['ships'], null, 'id')['probe'];
        // Werftstufe 3: +30 %; Raumfahrttechnik 1: +5 %
        self::assertSame((int) round($slow / 1.3 / 1.05), $probe['duration_ms']);
        self::assertEqualsWithDelta(0.05, $o['modifiers']['ship_build_speed'], 1e-9);
        self::assertSame(0.0, $o['modifiers']['ship_cost']);
        self::assertSame(240.0, (float) $probe['cost']['crystals']);

        // Elyndra: Schiffe kosten 30 % mehr
        $g = $this->yardWorld(1, 'elyndra');
        $e = array_column($this->app->shipyard->overview($g['colony_id'])['ships'], null, 'id')['probe'];
        self::assertSame(312.0, (float) $e['cost']['crystals']);
    }

    public function testResearchTreeListsShipUnlocks(): void
    {
        $f = $this->foundedWorld();
        $techs = array_column($this->app->research->overview($f['empire_id'], 1, self::T0)['technologies'], null, 'id');
        $names = static fn (string $id) => array_column($techs[$id]['unlocks'], 'name');
        self::assertSame(['Orbitalwerft', 'Erkundungssonde', 'Leichter Frachter', 'Aufklärer', 'Konstruktionsschiff'], $names('space_engineering'));
        self::assertSame(['Kolonieschiff'], $names('colonization'));
    }

    public function testExportImportKeepsHangarAndOrders(): void
    {
        $f = $this->yardWorld();
        $wid = (int) $f['world']['id'];
        $order = $this->app->shipyard->enqueue($f['colony_id'], 'probe', 3, self::T0);
        $this->process($wid, self::T0 + (int) (1.5 * $order['unit_ms']));

        $data = $this->app->saves->export($wid);
        $c = $data['colonies'][0];
        self::assertSame(['probe' => 1], $c['hangar']);
        self::assertSame(1, $c['ship_orders'][0]['delivered']);

        $newId = $this->app->saves->import($this->userId(), json_decode(json_encode($data, JSON_THROW_ON_ERROR), true));
        $newColony = (int) $this->app->db->fetchValue('SELECT id FROM colonies WHERE world_id = ?', [$newId]);
        self::assertSame(['probe' => 1], $this->app->shipyard->hangar($newColony));
        $pending = $this->app->shipyard->pending($newColony);
        self::assertSame([1, 3, $order['unit_ms']], [$pending[0]['delivered'], $pending[0]['quantity'], $pending[0]['unit_ms']]);
        // Das nächste Schiff ist exakt dort geplant, wo es beim Export stand (relativ zur Weltzeit)
        $shift = $this->clock->realNowMs() - $data['world_time_ms'];
        self::assertSame($order['start_at'] + 2 * $order['unit_ms'] + $shift, (int) $this->app->db->fetchValue(
            "SELECT run_at FROM scheduled_events WHERE world_id = ? AND event_type = ? AND status = 'pending'",
            [$newId, ShipyardService::EVENT],
        ));
        $this->process($newId, $pending[0]['finish_at'] + 1000);
        self::assertSame(['probe' => 3], $this->app->shipyard->hangar($newColony));

        // Manipulierte Stände werden abgewiesen
        $bad = $data;
        $bad['colonies'][0]['hangar'] = ['death_star' => 1];
        try {
            $this->app->saves->import($this->userId(), $bad);
            self::fail('Unbekannter Schiffstyp im Hangar');
        } catch (GameException $e) {
            self::assertSame('INVALID_SAVE', $e->errorCode);
        }
        $bad = $data;
        $bad['colonies'][0]['ship_orders'][0]['delivered'] = 3;
        try {
            $this->app->saves->import($this->userId(), $bad);
            self::fail('Ausgelieferte Schiffe ≥ Anzahl');
        } catch (GameException $e) {
            self::assertSame('INVALID_SAVE', $e->errorCode);
        }
    }

    public function testAbandonedColonyLosesHangarHomeworldStaysProtected(): void
    {
        $f = $this->yardWorld();
        $world = $f['world'];
        $c = Coordinate::parse($this->findHomeworldCoord((int) $world['seed'], 'terran', 1));
        $bodyId = $this->app->worlds->ensureBody((int) $world['id'], $c, $this->app->universe->body((int) $world['seed'], $c));
        $second = $this->app->db->insert('colonies', [
            'world_id' => (int) $world['id'], 'body_id' => $bodyId, 'empire_id' => $f['empire_id'], 'name' => 'Werftmond',
            'is_homeworld' => 0, 'founded_at' => self::T0, 'last_settled_at' => self::T0, 'development_stage' => 1,
        ]);
        $this->app->db->execute("INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, 'probe', 4), (?, 'probe', 2)", [$second, $f['colony_id']]);

        $this->app->ownership->abandon($second);
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM ship_inventories WHERE colony_id = ?', [$second]));
        try {
            $this->app->ownership->abandon($f['colony_id']);
            self::fail('Heimatplanet bleibt geschützt');
        } catch (GameException $e) {
            self::assertSame('HOMEWORLD_PROTECTED', $e->errorCode);
        }
        self::assertSame(['probe' => 2], $this->app->shipyard->hangar($f['colony_id']));
    }
}
