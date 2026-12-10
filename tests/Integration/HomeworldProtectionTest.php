<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Domain\GameException;
use Aeternis\Tests\Support\GameTestCase;

/**
 * Prüft jeden Besitz- und Entfernungspfad eines Heimatplaneten:
 * Anwendungsschicht (HomeworldGuard/ColonyOwnershipService) UND Datenbank-Trigger.
 */
final class HomeworldProtectionTest extends GameTestCase
{
    private function assertProtected(callable $fn, string $label): void
    {
        try {
            $fn();
            self::fail("Heimatplanetenschutz umgangen: $label");
        } catch (GameException $e) {
            self::assertSame('HOMEWORLD_PROTECTED', $e->errorCode, $label);
        } catch (\PDOException $e) {
            self::assertStringContainsString('HOMEWORLD_PROTECTED', $e->getMessage(), $label);
        }
    }

    public function testFoundingMarksHomeworldEverywhere(): void
    {
        $f = $this->foundedWorld();
        $colony = $this->app->db->fetchOne('SELECT * FROM colonies WHERE id = ?', [$f['colony_id']]);
        self::assertSame(1, (int) $colony['is_homeworld']);
        $empire = $this->app->db->fetchOne('SELECT * FROM empires WHERE id = ?', [$f['empire_id']]);
        self::assertSame((int) $colony['body_id'], (int) $empire['homeworld_body_id']);
        self::assertSame('active', $f['world']['status']);
    }

    public function testServiceTransferIsBlockedForAllReasons(): void
    {
        $f = $this->foundedWorld();
        $rival = $this->addRivalWithColony((int) $f['world']['id'], $this->findHomeworldCoord((int) $f['world']['seed'], 'terran', 1));
        foreach (['conquest', 'treaty', 'sale', 'sabotage', 'superweapon', 'ai_action', 'import', 'admin'] as $reason) {
            $this->assertProtected(fn () => $this->app->ownership->transfer($f['colony_id'], $rival['empire_id'], $reason), "transfer:$reason");
        }
        $this->assertProtected(fn () => $this->app->ownership->abandon($f['colony_id']), 'abandon');
        $this->assertProtected(fn () => $this->app->ownership->destroy($f['colony_id'], 'superweapon'), 'destroy');
        self::assertSame($f['empire_id'], (int) $this->app->db->fetchValue('SELECT empire_id FROM colonies WHERE id = ?', [$f['colony_id']]));
    }

    public function testNormalColonyCanBeTransferredAndAbandoned(): void
    {
        $f = $this->foundedWorld();
        $rival = $this->addRivalWithColony((int) $f['world']['id'], $this->findHomeworldCoord((int) $f['world']['seed'], 'terran', 1));
        $this->app->ownership->transfer($rival['colony_id'], $f['empire_id'], 'conquest');
        self::assertSame($f['empire_id'], (int) $this->app->db->fetchValue('SELECT empire_id FROM colonies WHERE id = ?', [$rival['colony_id']]));
        $this->app->ownership->abandon($rival['colony_id']);
        self::assertNull($this->app->db->fetchOne('SELECT 1 FROM colonies WHERE id = ?', [$rival['colony_id']]));
    }

    public function testDirectSqlBypassIsBlockedByTriggers(): void
    {
        $f = $this->foundedWorld();
        $db = $this->app->db;
        $rival = $this->addRivalWithColony((int) $f['world']['id'], $this->findHomeworldCoord((int) $f['world']['seed'], 'terran', 1));
        $cid = $f['colony_id'];
        $bodyId = (int) $db->fetchValue('SELECT body_id FROM colonies WHERE id = ?', [$cid]);

        $this->assertProtected(fn () => $db->execute('UPDATE colonies SET empire_id = ? WHERE id = ?', [$rival['empire_id'], $cid]), 'sql owner');
        $this->assertProtected(fn () => $db->execute('UPDATE colonies SET is_homeworld = 0 WHERE id = ?', [$cid]), 'sql unflag');
        $this->assertProtected(fn () => $db->execute('UPDATE colonies SET body_id = ? WHERE id = ?', [$rival['body_id'], $cid]), 'sql move');
        $this->assertProtected(fn () => $db->execute('DELETE FROM colonies WHERE id = ?', [$cid]), 'sql delete colony');
        $this->assertProtected(fn () => $db->execute('DELETE FROM celestial_bodies WHERE id = ?', [$bodyId]), 'sql delete body');
        $this->assertProtected(fn () => $db->execute('UPDATE empires SET homeworld_body_id = ? WHERE id = ?', [$rival['body_id'], $f['empire_id']]), 'sql empire hw');
        $this->assertProtected(fn () => $db->execute('UPDATE empires SET homeworld_body_id = NULL WHERE id = ?', [$f['empire_id']]), 'sql empire hw null');
        $this->assertProtected(fn () => $db->execute('DELETE FROM empires WHERE id = ?', [$f['empire_id']]), 'sql delete empire');
        // Zweiter Heimatplanet für dasselbe Imperium: eindeutiger Index
        try {
            $db->execute('UPDATE colonies SET empire_id = ?, is_homeworld = 1 WHERE id = ?', [$f['empire_id'], $rival['colony_id']]);
            self::fail('Zweiter Heimatplanet erlaubt');
        } catch (\PDOException $e) {
            self::assertStringContainsString('UNIQUE', $e->getMessage());
        }
        self::assertSame(1, (int) $db->fetchValue('SELECT is_homeworld FROM colonies WHERE id = ?', [$cid]));
    }

    public function testHomeworldCannotBeFoundedTwice(): void
    {
        $f = $this->foundedWorld();
        try {
            $this->app->worlds->foundHomeworld((int) $f['world']['id'], $this->userId(), $this->findHomeworldCoord((int) $f['world']['seed'], 'terran', 1), 'Zweite');
            self::fail('Zweite Gründung erlaubt');
        } catch (GameException $e) {
            self::assertSame('ALREADY_FOUNDED', $e->errorCode);
        }
    }

    public function testUnsuitablePlanetIsRejected(): void
    {
        $world = $this->createWorld();
        $seed = (int) $world['seed'];
        // Gasriese suchen
        $u = $this->app->universe;
        $gas = null;
        for ($sector = 2000; $sector < 2100 && $gas === null; $sector++) {
            for ($s = 1; $s <= $u->systemCount($seed, 1, $sector) && $gas === null; $s++) {
                foreach ($u->system($seed, 1, $sector, $s)['bodies'] as $b) {
                    if ($b['type'] === 'gas_giant') {
                        $gas = $b['coord'];
                        break;
                    }
                }
            }
        }
        self::assertNotNull($gas);
        try {
            $this->app->worlds->foundHomeworld((int) $world['id'], $this->userId(), $gas, 'Gaskolonie');
            self::fail('Gasriese als Heimatwelt erlaubt');
        } catch (GameException $e) {
            self::assertSame('UNSUITABLE_PLANET', $e->errorCode);
        }
    }

    public function testOnlyWholeWorldDeletionRemovesHomeworld(): void
    {
        $f = $this->foundedWorld();
        $wid = (int) $f['world']['id'];
        $this->assertProtected(fn () => $this->app->db->execute('DELETE FROM worlds WHERE id = ?', [$wid]), 'world delete without purge');
        self::assertNotNull($this->app->db->fetchOne('SELECT 1 FROM colonies WHERE id = ?', [$f['colony_id']]));
        $this->app->worlds->delete($wid, $this->userId());
        self::assertNull($this->app->db->fetchOne('SELECT 1 FROM worlds WHERE id = ?', [$wid]));
        self::assertNull($this->app->db->fetchOne('SELECT 1 FROM colonies WHERE id = ?', [$f['colony_id']]));
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM world_purges'));
    }

    public function testImportCannotStripHomeworld(): void
    {
        $f = $this->foundedWorld();
        $export = $this->app->saves->export((int) $f['world']['id']);
        $newId = $this->app->saves->import($this->userId(), $export);
        self::assertSame(1, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM colonies WHERE world_id = ? AND is_homeworld = 1', [$newId]));

        $tampered = $export;
        $tampered['colonies'][0]['is_homeworld'] = false;
        try {
            $this->app->saves->import($this->userId(), $tampered);
            self::fail('Manipulierter Import ohne Heimatplanet akzeptiert');
        } catch (GameException $e) {
            self::assertSame('INVALID_SAVE', $e->errorCode);
        }
        $count = (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM worlds');
        self::assertSame(2, $count, 'Fehlgeschlagener Import darf nichts hinterlassen');
    }
}
