<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\Domain\GameException;
use Aeternis\Domain\Homeworld\HomeworldGuard;
use Aeternis\GameEngine\Content;
use Aeternis\Species\Habitability;
use PHPUnit\Framework\TestCase;

final class HomeworldGuardTest extends TestCase
{
    private HomeworldGuard $guard;
    private Content $content;

    protected function setUp(): void
    {
        $this->content = new Content(dirname(__DIR__, 2) . '/config');
        $this->guard = new HomeworldGuard($this->content);
    }

    public function testEveryOwnershipReasonIsBlockedForHomeworlds(): void
    {
        foreach (HomeworldGuard::REASONS as $reason) {
            try {
                $this->guard->assertOwnershipChangeAllowed(['is_homeworld' => 1], $reason);
                self::fail("Übertragung erlaubt: $reason");
            } catch (GameException $e) {
                self::assertSame('HOMEWORLD_PROTECTED', $e->errorCode);
                self::assertSame(403, $e->httpStatus);
            }
            try {
                $this->guard->assertRemovalAllowed(['is_homeworld' => 1], $reason);
                self::fail("Entfernung erlaubt: $reason");
            } catch (GameException $e) {
                self::assertSame('HOMEWORLD_PROTECTED', $e->errorCode);
            }
        }
    }

    public function testNormalColoniesMayChangeOwner(): void
    {
        $this->guard->assertOwnershipChangeAllowed(['is_homeworld' => 0], 'conquest');
        $this->guard->assertRemovalAllowed(['is_homeworld' => 0], 'abandon');
        self::addToAssertionCount(2);
    }

    public function testUnknownReasonIsRejected(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->guard->assertOwnershipChangeAllowed(['is_homeworld' => 0], 'magic');
    }

    public function testLootLeavesProtectedReserve(): void
    {
        $stock = 100_000_000; // 100k Einheiten
        $loot = $this->guard->lootable($stock, true);
        self::assertGreaterThan(0, $loot);
        self::assertLessThanOrEqual((int) ($stock * 0.65 * 0.25), $loot);
        self::assertSame(0, $this->guard->lootable(1_500_000, true), 'Unter der Mindestreserve ist nichts plünderbar');
        self::assertGreaterThan($loot, $this->guard->lootable($stock, false));
    }

    public function testRaidCooldown(): void
    {
        $t = 1_000_000_000;
        $c = ['is_homeworld' => 1, 'last_raided_at' => $t];
        self::assertFalse($this->guard->canBeRaided($c, $t + 3_600_000));
        self::assertTrue($this->guard->canBeRaided($c, $t + 12 * 3_600_000));
        self::assertTrue($this->guard->canBeRaided(['is_homeworld' => 0, 'last_raided_at' => $t], $t + 1));
    }

    public function testInfrastructureNeverBelowMinimum(): void
    {
        $levels = ['colony_hq' => 3, 'metal_mine' => 5, 'research_lab' => 2];
        $after = $this->guard->applyInfrastructureDamage($levels, ['colony_hq' => 10, 'metal_mine' => 10, 'research_lab' => 10], true);
        self::assertSame(1, $after['colony_hq']);
        self::assertSame(1, $after['metal_mine']);
        self::assertSame(0, $after['research_lab']);
        $normal = $this->guard->applyInfrastructureDamage($levels, ['colony_hq' => 10], false);
        self::assertSame(0, $normal['colony_hq']);
    }

    public function testDisruptionIsCapped(): void
    {
        self::assertSame(6 * 3_600_000, $this->guard->clampDisruptionMs(48 * 3_600_000, true));
        self::assertSame(48 * 3_600_000, $this->guard->clampDisruptionMs(48 * 3_600_000, false));
    }

    public function testHabitabilityRespectsSpeciesPreferences(): void
    {
        $body = ['type' => 'terran', 'temperature' => 288, 'gravity' => 1.0, 'radiation' => 0.1, 'colonizable' => true];
        $terran = Habitability::evaluate($this->content->speciesDef('terran'), $body);
        self::assertGreaterThanOrEqual(80, $terran['score']);
        $hot = Habitability::evaluate($this->content->speciesDef('terran'), ['temperature' => 500] + $body);
        self::assertLessThan($terran['score'], $hot['score']);
    }
}
