<?php

declare(strict_types=1);

namespace Aeternis\Economy;

/**
 * Ressourcen werden ganzzahlig in Milli-Einheiten gebucht (1 Einheit = 1000).
 * Keine Gleitkommazahlen in persistierten Beständen → keine Rundungsexploits.
 */
final class Units
{
    public const SCALE = 1000;
    public const MS_PER_HOUR = 3_600_000;

    public static function toMilli(float|int $units): int
    {
        return (int) round($units * self::SCALE);
    }

    public static function toUnits(int $milli): float
    {
        return $milli / self::SCALE;
    }

    /**
     * Menge, die bei einer Rate (Milli/h) in $ms Millisekunden anfällt.
     * Abrundung Richtung −∞: Gewinne werden ab-, Verbräuche aufgerundet.
     */
    public static function accrued(int $ratePerHour, int $ms): int
    {
        $num = $ratePerHour * $ms;
        $q = intdiv($num, self::MS_PER_HOUR);
        if ($num % self::MS_PER_HOUR !== 0 && $num < 0) {
            $q--;
        }
        return $q;
    }
}
