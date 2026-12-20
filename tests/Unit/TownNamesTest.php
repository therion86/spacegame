<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\GameEngine\Content;
use Aeternis\Species\TownNames;
use PHPUnit\Framework\TestCase;

final class TownNamesTest extends TestCase
{
    public function testNamesAreStableDistinctAndValidForEverySpecies(): void
    {
        foreach ((new Content(dirname(__DIR__, 2) . '/config'))->species() as $id => $sp) {
            $seen = [];
            foreach (range(1, 200) as $seed) {
                $names = TownNames::generate($seed, $sp['town_names']);
                self::assertSame($names, TownNames::generate($seed, $sp['town_names']));
                self::assertCount(TownNames::MAX, array_unique($names), $id);
                foreach ($names as $n) {
                    self::assertMatchesRegularExpression("/^[\p{L}' -]{2,40}$/u", $n);
                }
                $seen[implode('|', $names)] = true;
            }
            self::assertGreaterThan(190, count($seen), "$id: Planeten gleichen sich");
        }
    }

    public function testInvalidSyllablesAreRejected(): void
    {
        $ok = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
        foreach ([[], ['start' => $ok], ['start' => $ok, 'end' => ['a']], ['start' => $ok, 'end' => ['a', 'a', 'a', 'a', 'a', 'a', 'a', 'a']], ['start' => $ok, 'end' => ['<b>'] + $ok]] as $parts) {
            try {
                TownNames::validate('x', $parts);
                self::fail('angenommen: ' . json_encode($parts));
            } catch (\RuntimeException $e) {
                self::assertStringContainsString('Spezies x', $e->getMessage());
            }
        }
    }
}
