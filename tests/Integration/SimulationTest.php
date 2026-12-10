<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Domain\GameException;
use Aeternis\Tests\Support\GameTestCase;

/** Bauwarteschlange, Ereignisverarbeitung, Offline-Fortschritt, Idempotenz. */
final class SimulationTest extends GameTestCase
{
    private function stocks(int $colonyId): array
    {
        return $this->app->ledger->stocks('colony', $colonyId);
    }

    public function testEnqueueDebitsAndSchedulesEvent(): void
    {
        $f = $this->foundedWorld();
        $before = $this->stocks($f['colony_id']);
        $order = $this->app->buildQueue->enqueue($f['colony_id'], 'metal_mine', self::T0);
        $after = $this->stocks($f['colony_id']);
        $cost = $this->app->buildingRules->cost('metal_mine', $order['target_level']);
        foreach ($cost as $res => $amount) {
            self::assertSame($before[$res] - $amount, $after[$res], $res);
        }
        self::assertSame(1, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM scheduled_events WHERE status = 'pending'"));
        self::assertGreaterThan(self::T0, $order['finish_at']);
    }

    public function testInsufficientResourcesAreRejectedWithoutSideEffects(): void
    {
        $f = $this->foundedWorld();
        $this->app->db->execute("UPDATE resource_balances SET amount = 0 WHERE holder_type = 'colony' AND holder_id = ?", [$f['colony_id']]);
        try {
            $this->app->buildQueue->enqueue($f['colony_id'], 'metal_mine', self::T0);
            self::fail('Bau ohne Ressourcen erlaubt');
        } catch (GameException $e) {
            self::assertSame('INSUFFICIENT_RESOURCES', $e->errorCode);
        }
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM build_orders'));
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM scheduled_events'));
    }

    public function testQueueIsSequentialAndCancelRefundsLastOnly(): void
    {
        $f = $this->foundedWorld();
        $a = $this->app->buildQueue->enqueue($f['colony_id'], 'metal_mine', self::T0);
        $b = $this->app->buildQueue->enqueue($f['colony_id'], 'crystal_mine', self::T0);
        self::assertSame($a['finish_at'], $b['start_at']);
        try {
            $this->app->buildQueue->cancel($f['colony_id'], $a['id'], self::T0);
            self::fail('Mittlerer Auftrag stornierbar');
        } catch (GameException $e) {
            self::assertSame('CANCEL_ORDER', $e->errorCode);
        }
        $before = $this->stocks($f['colony_id']);
        $r = $this->app->buildQueue->cancel($f['colony_id'], $b['id'], self::T0);
        self::assertFalse($r['in_progress']);
        $after = $this->stocks($f['colony_id']);
        foreach ($this->app->buildingRules->cost('crystal_mine', $b['target_level']) as $res => $amount) {
            self::assertSame($before[$res] + $amount, $after[$res], "Volle Erstattung $res");
        }
        self::assertSame('cancelled', $this->app->db->fetchValue("SELECT status FROM scheduled_events WHERE entity_id = ?", [$b['id']]));
    }

    public function testQueueLimit(): void
    {
        $f = $this->foundedWorld();
        $this->app->ledger->credit((int) $f['world']['id'], 'colony', $f['colony_id'], ['metal' => 10_000_000, 'crystals' => 10_000_000, 'water' => 1_000_000], 'test', null, null, self::T0);
        for ($i = 0; $i < 5; $i++) {
            $this->app->buildQueue->enqueue($f['colony_id'], 'metal_mine', self::T0);
        }
        $this->expectException(GameException::class);
        $this->app->buildQueue->enqueue($f['colony_id'], 'metal_mine', self::T0);
    }

    public function testOfflineProgressCompletesBuildingsAndIsIdempotent(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $levelBefore = $this->app->colonies->levels($f['colony_id'])['metal_mine'] ?? 0;
        $order = $this->app->buildQueue->enqueue($f['colony_id'], 'metal_mine', self::T0);

        // Nichts fällig → nichts verarbeitet
        self::assertSame(0, $this->app->processor->processDue($wid)['processed']);

        // 10 Stunden „offline“
        $this->clock->advance(10 * 3_600_000);
        $r = $this->app->processor->processDue($wid);
        self::assertSame(1, $r['processed']);
        self::assertSame(0, $r['failed']);
        self::assertSame($levelBefore + 1, $this->app->colonies->levels($f['colony_id'])['metal_mine']);
        self::assertSame($order['finish_at'], (int) $this->app->db->fetchValue('SELECT last_settled_at FROM colonies WHERE id = ?', [$f['colony_id']]));

        // Doppelte Verarbeitung ist wirkungslos
        $eventId = (int) $this->app->db->fetchValue('SELECT id FROM scheduled_events LIMIT 1');
        self::assertFalse($this->app->processor->processOne($eventId));
        self::assertSame(1, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM processed_events'));
        self::assertSame($levelBefore + 1, $this->app->colonies->levels($f['colony_id'])['metal_mine']);
        self::assertSame(1, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM notifications WHERE category = 'construction'"));
    }

    public function testStageUpCreatesNotificationAndViewShowsDevelopment(): void
    {
        $f = $this->foundedWorld();
        $view = $this->app->colonies->view($f['colony_id'], self::T0);
        self::assertSame(1, $view['development']['stage']);
        self::assertEqualsWithDelta(1.5, $view['development']['value'], 1e-9); // 5 Startstufen von 10
        // Fünf weitere Ausbauten → 10 Gebäudestufen → Entwicklungsstufe 2
        $this->app->ledger->credit((int) $f['world']['id'], 'colony', $f['colony_id'], ['metal' => 50_000_000, 'crystals' => 50_000_000], 'test', null, null, self::T0);
        foreach (['metal_mine', 'crystal_mine', 'solar_plant', 'water_extractor', 'warehouse'] as $b) {
            $this->app->buildQueue->enqueue($f['colony_id'], $b, self::T0);
        }
        $this->clock->advance(24 * 3_600_000);
        self::assertSame(5, $this->app->processor->processDue((int) $f['world']['id'])['processed']);
        self::assertSame(2, (int) $this->app->db->fetchValue('SELECT development_stage FROM colonies WHERE id = ?', [$f['colony_id']]));
        self::assertSame(1, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM notifications WHERE category = 'colony'"));
        self::assertSame(2.0, $this->app->colonies->view($f['colony_id'], self::T0 + 24 * 3_600_000)['development']['value']);
    }

    public function testOfflineAndOnlineProduceSameResult(): void
    {
        // Gleiche Ausgangslage in zwei Welten; eine wird stündlich abgerechnet, die andere einmal nach 48 h.
        $a = $this->foundedWorld('same');
        $b = $this->foundedWorld('same');
        self::assertSame($this->stocks($a['colony_id']), $this->stocks($b['colony_id']));
        $this->app->buildQueue->enqueue($a['colony_id'], 'solar_plant', self::T0);
        $this->app->buildQueue->enqueue($b['colony_id'], 'solar_plant', self::T0);

        for ($h = 1; $h <= 48; $h++) {
            $this->clock->advance(3_600_000);
            $this->app->processor->processDue((int) $a['world']['id']);
            $this->app->colonies->settle($a['colony_id'], self::T0 + $h * 3_600_000);
        }
        $this->app->processor->processDue((int) $b['world']['id']);
        $this->app->colonies->settle($b['colony_id'], self::T0 + 48 * 3_600_000);

        $sa = $this->stocks($a['colony_id']);
        $sb = $this->stocks($b['colony_id']);
        foreach ($sa as $res => $amount) {
            self::assertEqualsWithDelta($amount, $sb[$res] ?? 0, 100, "$res online/offline");
        }
    }

    public function testViewProjectionDoesNotWrite(): void
    {
        $f = $this->foundedWorld();
        $settledBefore = $this->app->db->fetchValue('SELECT last_settled_at FROM colonies WHERE id = ?', [$f['colony_id']]);
        $stocksBefore = $this->stocks($f['colony_id']);
        $view = $this->app->colonies->view($f['colony_id'], self::T0 + 3_600_000);
        self::assertGreaterThan($stocksBefore['metal'] / 1000, $view['resources']['metal']['amount']);
        self::assertSame($settledBefore, $this->app->db->fetchValue('SELECT last_settled_at FROM colonies WHERE id = ?', [$f['colony_id']]));
        self::assertSame($stocksBefore, $this->stocks($f['colony_id']));
    }

    public function testFailingEventIsMarkedFailedAfterRetries(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $id = $this->app->events->schedule($wid, 'unknown.type', 'none', 0, self::T0, [], 100, 1, self::T0);
        for ($i = 0; $i < 3; $i++) {
            $this->app->processor->processDue($wid);
        }
        $ev = $this->app->db->fetchOne('SELECT * FROM scheduled_events WHERE id = ?', [$id]);
        self::assertSame('failed', $ev['status']);
        self::assertSame(3, (int) $ev['attempts']);
        self::assertNotEmpty($ev['last_error']);
    }

    public function testFollowUpEventsRunInSamePassAndInTimeOrder(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $log = new \ArrayObject();
        $events = $this->app->events;
        // Kette: jedes Glied plant das nächste 10 s später, bis drei Glieder gelaufen sind
        $this->app->processor->register('test.chain', new class ($events, $log) implements \Aeternis\Simulation\EventHandler {
            public function __construct(private \Aeternis\Simulation\EventQueue $q, private \ArrayObject $log) {}
            public function handle(array $event): array
            {
                $this->log->append('chain@' . $event['run_at']);
                if ((int) $event['payload']['n'] < 3) {
                    $this->q->schedule((int) $event['world_id'], 'test.chain', 'none', 0, (int) $event['run_at'] + 10_000, ['n' => (int) $event['payload']['n'] + 1], 100, 1, (int) $event['run_at']);
                }
                return [];
            }
        });
        $this->app->processor->register('test.mark', new class ($log) implements \Aeternis\Simulation\EventHandler {
            public function __construct(private \ArrayObject $log) {}
            public function handle(array $event): array
            {
                $this->log->append('mark@' . $event['run_at']);
                return [];
            }
        });
        $this->app->events->schedule($wid, 'test.chain', 'none', 0, self::T0 + 1_000, ['n' => 1], 100, 1, self::T0);
        $this->app->events->schedule($wid, 'test.mark', 'none', 0, self::T0 + 15_000, [], 100, 1, self::T0);
        $this->clock->advance(60_000);
        $r = $this->app->processor->processDue($wid);
        self::assertSame(4, $r['processed']);
        self::assertSame(0, $r['remaining']);
        $t = self::T0;
        self::assertSame(['chain@' . ($t + 1_000), 'chain@' . ($t + 11_000), 'mark@' . ($t + 15_000), 'chain@' . ($t + 21_000)], $log->getArrayCopy());
    }

    public function testWorkerLeaseIsExclusive(): void
    {
        $lease = $this->app->lease;
        self::assertTrue($lease->acquire('world-simulation', 'worker-a', 15_000));
        self::assertFalse($lease->acquire('world-simulation', 'worker-b', 15_000));
        self::assertTrue($lease->acquire('world-simulation', 'worker-a', 15_000), 'Erneuern');
        $this->clock->advance(16_000);
        self::assertTrue($lease->acquire('world-simulation', 'worker-b', 15_000), 'Übernahme nach Ablauf');
        $lease->release('world-simulation', 'worker-a'); // fremder Halter: wirkungslos
        self::assertSame('worker-b', $lease->status('world-simulation')['holder']);
    }

    public function testDevAdvanceRequiresDevMode(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $this->app->worlds->advanceTime($wid, 3_600_000);
        self::assertSame(3_600_000, (int) $this->app->db->fetchValue('SELECT time_offset_ms FROM worlds WHERE id = ?', [$wid]));
        $this->app->db->execute('UPDATE worlds SET dev_mode = 0 WHERE id = ?', [$wid]);
        $this->expectException(GameException::class);
        $this->app->worlds->advanceTime($wid, 3_600_000);
    }
}
