<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\GameEngine\Content;
use Aeternis\Species\Architecture;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ArchitectureTest extends TestCase
{
    /** @return array<string, mixed> */
    private static function valid(): array
    {
        return ['form' => 'block', 'vehicle' => 'rover', 'smoke' => null, 'transit' => 'rail', 'transit_from' => 3] + array_fill_keys(Architecture::COLORS, '#102030');
    }

    public function testEverySpeciesHasItsOwnArchitecture(): void
    {
        $species = (new Content(dirname(__DIR__, 2) . '/config'))->species();
        self::assertNotEmpty($species);
        $forms = array_map(static fn (array $s): string => $s['architecture']['form'], $species);
        self::assertCount(count($species), array_unique($forms));
    }

    /** @return array<string, array{array<string, mixed>}> */
    public static function invalid(): array
    {
        $noSmoke = self::valid();
        unset($noSmoke['smoke']);
        return [
            'leer' => [[]],
            'Bauform' => [['form' => 'igloo'] + self::valid()],
            'Fahrzeug' => [['vehicle' => 'pferd'] + self::valid()],
            'Verkehrssystem' => [['transit' => 'beamen'] + self::valid()],
            'Stufe' => [['transit_from' => 9] + self::valid()],
            'Farbe' => [['wall' => 'red'] + self::valid()],
            'CSS-Einschleusung' => [['light' => "#102030;x"] + self::valid()],
            'Rauch fehlt' => [$noSmoke],
            'Rauchfarbe' => [['smoke' => 'grau'] + self::valid()],
        ];
    }

    /** @param array<string, mixed> $a */
    #[DataProvider('invalid')]
    public function testInvalidArchitectureIsRejected(array $a): void
    {
        $this->expectException(\RuntimeException::class);
        Architecture::validate('x', $a);
    }

    public function testValidArchitectureIsAccepted(): void
    {
        Architecture::validate('x', self::valid());
        Architecture::validate('x', ['smoke' => '#aabbcc'] + self::valid());
        $this->expectNotToPerformAssertions();
    }
}
