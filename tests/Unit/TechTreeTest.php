<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\GameEngine\Content;
use Aeternis\Research\TechTree;
use PHPUnit\Framework\TestCase;

final class TechTreeTest extends TestCase
{
    /** @return array<string, mixed> */
    private static function tech(int $tier, array $techs = [], array $buildings = [], int $max = 3, array $cost = ['research_points' => 10]): array
    {
        return [
            'name' => 'T', 'area' => 'basic_science', 'description' => 'd', 'cost' => $cost, 'cost_factor' => 1.5,
            'time' => 60, 'time_factor' => 1.5, 'max_level' => $max, 'tier' => $tier,
            'requires' => ['technologies' => $techs, 'buildings' => $buildings],
        ];
    }

    private const RES = ['research_points' => ['name' => 'RP'], 'metal' => ['name' => 'M']];

    /** @return array<string, array<string, mixed>> */
    private static function building(array $techs = [], int $max = 10): array
    {
        return ['lab' => ['max_level' => $max, 'requires' => ['buildings' => [], 'technologies' => $techs]]];
    }

    public function testShippedTreeIsValid(): void
    {
        $c = new Content(dirname(__DIR__, 2) . '/config');
        self::assertNotEmpty($c->technologies());
        // fusion_power schaltet das Fusionskraftwerk frei
        self::assertContains('fusion_power', $c->building('fusion_plant')['requires']['technologies']);
        // jede Spalte (tier) liegt rechts von den Voraussetzungen
        foreach ($c->technologies() as $t) {
            foreach (array_keys($t['requires']['technologies']) as $req) {
                self::assertLessThan($t['tier'], $c->technology($req)['tier']);
            }
        }
    }

    public function testUnknownVisualIsRejected(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessageMatches('/unbekannte Darstellung/');
        TechTree::validate(['a' => ['visual' => 'laser_show'] + self::tech(0, [], ['lab' => 1])], self::building(), self::RES);
    }

    public function testValidTreePasses(): void
    {
        TechTree::validate(['a' => self::tech(0, [], ['lab' => 1]), 'b' => self::tech(1, ['a' => 2])], self::building(), self::RES);
        $this->addToAssertionCount(1);
    }

    public function testCycleIsRejected(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessageMatches('/Zirkulär|späteren Spalte/');
        TechTree::validate(['a' => self::tech(1, ['b' => 1]), 'b' => self::tech(1, ['a' => 1])], self::building(), self::RES);
    }

    public function testUnreachableThroughBuildingIsRejected(): void
    {
        // Gebäude braucht Technologie, Technologie braucht dasselbe Gebäude → nie erreichbar
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('Unerreichbare');
        TechTree::validate(['a' => self::tech(0, [], ['lab' => 1])], self::building(['a']), self::RES);
    }

    public function testRequiredLevelAboveMaximumIsRejected(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('maximal möglich');
        TechTree::validate(['a' => self::tech(0, [], [], 1), 'b' => self::tech(1, ['a' => 2])], self::building(), self::RES);
    }

    public function testUnknownReferencesAreRejected(): void
    {
        foreach ([
            [['a' => self::tech(0, ['ghost' => 1])], self::building()],
            [['a' => self::tech(0, [], ['ghost' => 1])], self::building()],
            [['a' => self::tech(0, [], [], 3, ['unobtainium' => 5])], self::building()],
            [['a' => self::tech(0)], self::building(['ghost'])],
        ] as $i => [$techs, $buildings]) {
            try {
                TechTree::validate($techs, $buildings, self::RES);
                self::fail("Fall $i wurde nicht erkannt");
            } catch (\RuntimeException $e) {
                self::assertStringContainsString('unbekannt', $e->getMessage());
            }
        }
    }
}
