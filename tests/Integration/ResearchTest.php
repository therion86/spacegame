<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Domain\GameException;
use Aeternis\Economy\Units;
use Aeternis\Research\ResearchService;
use Aeternis\Tests\Support\GameTestCase;
use Aeternis\Universe\Coordinate;

final class ResearchTest extends GameTestCase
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

    /** Zweite Kolonie desselben Imperiums (für imperiumsweite Forschungspunkte). */
    private function secondColony(array $f): int
    {
        $world = $f['world'];
        $c = Coordinate::parse($this->findHomeworldCoord((int) $world['seed'], 'terran', 1));
        $bodyId = $this->app->worlds->ensureBody((int) $world['id'], $c, $this->app->universe->body((int) $world['seed'], $c));
        return $this->app->db->insert('colonies', [
            'world_id' => (int) $world['id'], 'body_id' => $bodyId, 'empire_id' => $f['empire_id'], 'name' => 'Zweitwelt',
            'is_homeworld' => 0, 'founded_at' => self::T0, 'last_settled_at' => self::T0, 'development_stage' => 1,
        ]);
    }

    private function stock(int $colonyId, string $res): int
    {
        return $this->app->ledger->stocks('colony', $colonyId)[$res] ?? 0;
    }

    public function testRequiresResearchLab(): void
    {
        $f = $this->foundedWorld();
        try {
            $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'basic_science', self::T0);
            self::fail('Ohne Forschungslabor darf nicht geforscht werden');
        } catch (GameException $e) {
            self::assertSame('REQUIREMENTS_NOT_MET', $e->errorCode);
        }
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM research_orders'));
    }

    public function testResearchPointsComeFromWholeEmpireAndBonusApplies(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $b = $this->secondColony($f);
        $this->setBuilding($f['colony_id'], 'research_lab', 1);
        $this->app->ledger->credit($wid, 'colony', $f['colony_id'], ['research_points' => 20_000], 'test', null, null, self::T0);
        $this->app->ledger->credit($wid, 'colony', $b, ['research_points' => 100_000], 'test', null, null, self::T0);
        $crystalsBefore = $this->stock($f['colony_id'], 'crystals');
        $rateBefore = $this->app->colonies->projection($f['colony_id'], self::T0)['net']['research_points'];

        $order = $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'basic_science', self::T0);
        $cost = $this->app->research->cost('basic_science', 1);
        // Forschungspunkte zuerst aus der Kolonie mit dem größten Vorrat, Material aus der Auftraggeberin
        self::assertSame(100_000 - $cost['research_points'], $this->stock($b, 'research_points'));
        self::assertSame(20_000, $this->stock($f['colony_id'], 'research_points'));
        self::assertSame($crystalsBefore - $cost['crystals'], $this->stock($f['colony_id'], 'crystals'));

        // Dauer berücksichtigt die Laborstufen des Imperiums
        self::assertSame($this->app->research->durationMs('basic_science', 1, 1, 1), $order['finish_at'] - $order['start_at']);

        $this->clock->advance($order['finish_at'] - self::T0 + 1);
        $r = $this->app->processor->processDue($wid);
        self::assertSame(1, $r['processed']);
        self::assertSame(['basic_science' => 1], $this->app->colonies->technologyLevels($f['empire_id']));
        // Erst mit dem alten Bonus bis zum Abschluss abgerechnet – für alle Kolonien
        foreach ([$f['colony_id'], $b] as $cid) {
            self::assertSame($order['finish_at'], (int) $this->app->db->fetchValue('SELECT last_settled_at FROM colonies WHERE id = ?', [$cid]));
        }
        // +5 % Forschungsleistung
        $rateAfter = $this->app->colonies->projection($f['colony_id'], $order['finish_at'])['net']['research_points'];
        self::assertGreaterThan($rateBefore, $rateAfter);
        self::assertSame(1, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM notifications WHERE category = 'research'"));

        // Idempotent: erneute Verarbeitung ändert nichts
        $eventId = (int) $this->app->db->fetchValue('SELECT event_id FROM research_orders WHERE id = ?', [$order['id']]);
        self::assertFalse($this->app->processor->processOne($eventId));
        self::assertSame(1, $this->app->colonies->technologyLevels($f['empire_id'])['basic_science']);
    }

    public function testInsufficientResearchPointsLeaveNoTrace(): void
    {
        $f = $this->foundedWorld();
        $this->setBuilding($f['colony_id'], 'research_lab', 1);
        $before = $this->app->ledger->stocks('colony', $f['colony_id']);
        try {
            $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'basic_science', self::T0);
            self::fail('Ohne Forschungspunkte darf nichts eingereiht werden');
        } catch (GameException $e) {
            self::assertSame('INSUFFICIENT_RESOURCES', $e->errorCode);
            self::assertArrayHasKey('research_points', $e->details['missing']);
        }
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM research_orders'));
        self::assertSame(0, (int) $this->app->db->fetchValue("SELECT COUNT(*) FROM scheduled_events WHERE event_type = 'research.complete'"));
        self::assertSame($before['crystals'], $this->stock($f['colony_id'], 'crystals'));
    }

    public function testQueueIsSequentialAndCancelRefundsToOrigin(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $b = $this->secondColony($f);
        $this->setBuilding($f['colony_id'], 'research_lab', 2);
        $this->app->ledger->credit($wid, 'colony', $f['colony_id'], ['crystals' => 5_000_000, 'research_points' => 50_000], 'test', null, null, self::T0);
        $this->app->ledger->credit($wid, 'colony', $b, ['research_points' => 500_000], 'test', null, null, self::T0);

        $first = $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'basic_science', self::T0);
        // Stufe 2 darf direkt dahinter eingereiht werden, materials_science nutzt die geplante Stufe 1
        $second = $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'basic_science', self::T0);
        self::assertSame(2, $second['target_level']);
        self::assertSame($first['finish_at'], $second['start_at']);
        $this->app->ledger->credit($wid, 'colony', $f['colony_id'], ['metal' => 1_000_000], 'test', null, null, self::T0);
        $third = $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'materials_science', self::T0);
        self::assertSame($second['finish_at'], $third['start_at']);

        // Warteschlange voll (3)
        try {
            $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'energy_engineering', self::T0);
            self::fail('Warteschlange müsste voll sein');
        } catch (GameException $e) {
            self::assertSame('QUEUE_FULL', $e->errorCode);
        }

        // Nur das letzte Projekt ist abbrechbar
        try {
            $this->app->research->cancel($f['empire_id'], $first['id'], self::T0);
            self::fail('Nur der letzte Auftrag darf storniert werden');
        } catch (GameException $e) {
            self::assertSame('CANCEL_ORDER', $e->errorCode);
        }
        $rpB = $this->stock($b, 'research_points');
        $metalA = $this->stock($f['colony_id'], 'metal');
        $res = $this->app->research->cancel($f['empire_id'], $third['id'], self::T0);
        self::assertFalse($res['in_progress']);
        $cost = $this->app->research->cost('materials_science', 1);
        // 100 % zurück, und zwar dorthin, woher es kam
        self::assertSame($rpB + $cost['research_points'], $this->stock($b, 'research_points'));
        self::assertSame($metalA + $cost['metal'], $this->stock($f['colony_id'], 'metal'));
        self::assertSame('cancelled', $this->app->db->fetchValue('SELECT status FROM scheduled_events WHERE id = (SELECT event_id FROM research_orders WHERE id = ?)', [$third['id']]));
    }

    public function testFusionPowerUnlocksFusionPlant(): void
    {
        $f = $this->foundedWorld();
        $this->setBuilding($f['colony_id'], 'deuterium_synthesizer', 5);
        $unmet = fn () => array_column(array_values(array_filter(
            $this->app->buildQueue->catalogue($f['colony_id'], self::T0),
            static fn ($b) => $b['id'] === 'fusion_plant',
        ))[0]['unmet'], 'code');
        self::assertContains('REQUIRES_TECHNOLOGY', $unmet());
        $this->setTech($f['empire_id'], 'fusion_power', 1);
        self::assertNotContains('REQUIRES_TECHNOLOGY', $unmet());
    }

    public function testFlightControlGatesSpaceflightAndOrbitalInfrastructureIsVisible(): void
    {
        $f = $this->foundedWorld();
        $this->setTech($f['empire_id'], 'basic_science', 2);
        $this->setTech($f['empire_id'], 'materials_science', 1);
        $unmet = fn (string $id) => array_column(array_column($this->app->research->overview($f['empire_id'], 1, self::T0)['technologies'], null, 'id')[$id]['unmet'], 'message');
        self::assertSame(['Flugkontrolle Stufe 1 erforderlich'], $unmet('space_engineering'));
        self::assertSame(['Flugkontrolle Stufe 1 erforderlich'], $unmet('satellite_technology'));

        $view = fn () => $this->app->colonies->view($f['colony_id'], self::T0)['orbital'];
        self::assertSame(['satellites' => 0, 'air_traffic' => 0], $view());
        $this->setTech($f['empire_id'], 'flight_control', 3);
        $this->setTech($f['empire_id'], 'satellite_technology', 7);
        self::assertSame([], $unmet('space_engineering'));
        self::assertSame(['satellites' => 7, 'air_traffic' => 3], $view());

        // Satellitentechnik: +1 % Forschung, Bautempo und Landwirtschaft je Stufe; Flugkontrolle +2 % Industrie
        $mods = $this->app->colonies->technologyModifiers(['satellite_technology' => 7, 'flight_control' => 3]);
        self::assertEqualsWithDelta(0.07, $mods['research_output'], 1e-9);
        self::assertEqualsWithDelta(0.07, $mods['build_speed'], 1e-9);
        self::assertEqualsWithDelta(0.07, $mods['agriculture_output'], 1e-9);
        self::assertEqualsWithDelta(0.06, $mods['industry_output'], 1e-9);
        self::assertSame(20, $this->app->content->technology('satellite_technology')['max_level']);
        self::assertSame(5, $this->app->content->technology('flight_control')['max_level']);
    }

    public function testBuildSpeedAndStorageBonuses(): void
    {
        $f = $this->foundedWorld();
        $row = $this->app->colonies->row($f['colony_id']);
        $duration = fn () => array_values(array_filter($this->app->buildQueue->catalogue($f['colony_id'], self::T0), static fn ($b) => $b['id'] === 'metal_mine'))[0]['duration_ms'];
        $cap = fn () => $this->app->production->storageCaps($this->app->colonies->context($row))['metal'];
        $d0 = $duration();
        $c0 = $cap();
        $this->setTech($f['empire_id'], 'computing', 5);   // +20 % Bautempo
        $this->setTech($f['empire_id'], 'logistics', 4);   // +20 % Lager
        self::assertLessThan($d0, $duration());
        self::assertSame((int) round($c0 * 1.2 / 1000), (int) round($cap() / 1000));
    }

    public function testOverviewReportsPoolQueueAndRequirements(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $b = $this->secondColony($f);
        $this->app->ledger->credit($wid, 'colony', $f['colony_id'], ['research_points' => 7_000], 'test', null, null, self::T0);
        $this->app->ledger->credit($wid, 'colony', $b, ['research_points' => 3_000], 'test', null, null, self::T0);
        $o = $this->app->research->overview($f['empire_id'], 1, self::T0);
        self::assertSame(10.0, (float) $o['research_points']['amount']);
        $byId = array_column($o['technologies'], null, 'id');
        self::assertFalse($byId['basic_science']['available']);
        self::assertSame('REQUIRES_BUILDING', $byId['basic_science']['unmet'][0]['code']);
        self::assertSame([['type' => 'building', 'id' => 'fusion_plant', 'name' => 'Fusionskraftwerk']], $byId['fusion_power']['unlocks']);
        self::assertSame(count($this->app->content->technologies()), count($o['technologies']));
    }

    public function testExportImportKeepsResearch(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $this->setBuilding($f['colony_id'], 'research_lab', 1);
        $this->setTech($f['empire_id'], 'agriculture', 2);
        $this->app->ledger->credit($wid, 'colony', $f['colony_id'], ['research_points' => 100_000], 'test', null, null, self::T0);
        $order = $this->app->research->enqueue($f['empire_id'], $f['colony_id'], 'basic_science', self::T0);

        $data = $this->app->saves->export($wid);
        $newId = $this->app->saves->import($this->userId(), json_decode(json_encode($data, JSON_THROW_ON_ERROR), true));
        $empire = $this->app->worlds->playerEmpire($newId, $this->userId());
        self::assertSame(['agriculture' => 2], $this->app->colonies->technologyLevels((int) $empire['id']));
        $pending = $this->app->research->pending((int) $empire['id']);
        self::assertCount(1, $pending);
        self::assertSame('basic_science', $pending[0]['technology_id']);
        self::assertSame($order['finish_at'] - $order['start_at'], $pending[0]['finish_at'] - $pending[0]['start_at']);
        self::assertSame(1, (int) $this->app->db->fetchValue(
            "SELECT COUNT(*) FROM scheduled_events WHERE world_id = ? AND event_type = ? AND status = 'pending'",
            [$newId, ResearchService::EVENT],
        ));
        // Buchungen zeigen auf die importierte Kolonie
        $debits = json_decode((string) $this->app->db->fetchValue('SELECT debits_json FROM research_orders WHERE world_id = ?', [$newId]), true);
        $newColony = (int) $this->app->db->fetchValue('SELECT id FROM colonies WHERE world_id = ?', [$newId]);
        self::assertSame([(string) $newColony], array_map('strval', array_keys($debits)));
        self::assertSame(Units::toMilli(60), $debits[$newColony]['research_points']);
    }
}
