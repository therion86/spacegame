<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\GameEngine\Content;
use PHPUnit\Framework\TestCase;

/** Alle datengetriebenen Schlüssel aus config/ müssen in der deutschen Übersetzung vorhanden sein. */
final class I18nCoverageTest extends TestCase
{
    private static function block(string $de, string $name): string
    {
        $start = strpos($de, "  $name: {");
        self::assertNotFalse($start, "Block $name fehlt in de.js");
        $depth = 0;
        for ($i = $start; $i < strlen($de); $i++) {
            if ($de[$i] === '{') {
                $depth++;
            } elseif ($de[$i] === '}' && --$depth === 0) {
                return substr($de, $start, $i - $start);
            }
        }
        self::fail("Block $name nicht geschlossen");
    }

    public function testConfigKeysAreTranslated(): void
    {
        $root = dirname(__DIR__, 2);
        $c = new Content($root . '/config');
        $de = (string) file_get_contents($root . '/public/js/i18n/de.js');
        $modifiers = [];
        foreach ($c->species() as $s) {
            $modifiers = array_merge($modifiers, array_keys($s['modifiers']));
        }
        foreach ($c->technologies() as $tech) {
            $modifiers = array_merge($modifiers, array_keys($tech['effects']['modifiers'] ?? []));
        }
        foreach ($c->buildings() as $b) {
            if (isset($b['modifier'])) {
                $modifiers[] = $b['modifier'];
            }
        }
        $checks = [
            'galaxyTypes' => array_keys($c->universeConfig()['galaxy_types']),
            'starClasses' => array_keys($c->universeConfig()['star_classes']),
            'categories' => array_values(array_unique(array_column($c->buildings(), 'category'))),
            'modifiers' => array_values(array_unique($modifiers)),
            'researchAreas' => array_values(array_unique(array_column($c->technologies(), 'area'))),
            'shipClasses' => array_values(array_unique(array_column($c->ships(), 'class'))),
            'shipRoles' => array_values(array_unique(array_column($c->ships(), 'role'))),
            'missions' => \Aeternis\Fleets\FleetService::MISSIONS,
            'stationCategories' => \Aeternis\Stations\StationCatalog::CATEGORIES,
            'weaponTypes' => array_values(array_filter(array_unique(array_map(static fn ($s) => $s['stats']['weapon_type'], $c->ships())))),
            'planetTypes' => ['terran', 'desert', 'ice', 'ocean', 'volcanic', 'toxic', 'crystal', 'barren', 'gas_giant', 'ice_giant', 'super_earth', 'dwarf', 'asteroid_belt'],
        ];
        $missing = [];
        foreach ($checks as $block => $keys) {
            $text = self::block($de, $block);
            foreach ($keys as $k) {
                if (!preg_match('/\b' . preg_quote((string) $k, '/') . '\s*:/', $text)) {
                    $missing[] = "$block.$k";
                }
            }
        }
        self::assertSame([], $missing);
    }
}
