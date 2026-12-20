<?php

declare(strict_types=1);

namespace Aeternis\Species;

use Aeternis\Universe\Rng;

/**
 * Erzeugte Städtenamen: je Volk aus Anfangs- und Endsilben (`town_names` in config/species),
 * fest aus dem Seed des Planeten. Gleicher Planet und gleiches Volk → gleiche Namen.
 */
final class TownNames
{
    /** Höchstzahl der Städte eines Planeten (wie MAX_SETTLEMENTS in public/js/render/settlements.js). */
    public const MAX = 8;

    /**
     * @param array{start: list<string>, end: list<string>} $parts
     * @return list<string> Namen in Gründungsreihenfolge, der erste gehört der Hauptstadt
     */
    public static function generate(int $bodySeed, array $parts): array
    {
        $rng = Rng::fromKey("towns|$bodySeed");
        $out = [];
        while (count($out) < self::MAX) {
            $name = $rng->pick($parts['start']) . $rng->pick($parts['end']);
            if (!in_array($name, $out, true)) {
                $out[] = $name;
            }
        }
        return $out;
    }

    /** @param array<string, mixed> $parts */
    public static function validate(string $species, array $parts): void
    {
        foreach (['start', 'end'] as $key) {
            $list = $parts[$key] ?? null;
            if (!is_array($list) || count($list) !== count(array_unique($list)) || count($list) < self::MAX) {
                throw new \RuntimeException("Spezies $species: town_names.$key braucht mindestens " . self::MAX . ' verschiedene Silben');
            }
            foreach ($list as $s) {
                if (!is_string($s) || preg_match("/^[\p{L}' -]{1,14}$/u", $s) !== 1) {
                    throw new \RuntimeException("Spezies $species: ungültige Silbe in town_names.$key");
                }
            }
        }
    }
}
