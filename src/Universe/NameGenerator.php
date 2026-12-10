<?php

declare(strict_types=1);

namespace Aeternis\Universe;

/** Erzeugt aussprechbare, eigenständige Namen für Sterne und Galaxien. */
final class NameGenerator
{
    private const ONSET = ['', 'b', 'c', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z', 'th', 'kr', 'dr', 'tr', 'vel', 'sh', 'qu', 'x', 'ar', 'el', 'or'];
    private const VOWEL = ['a', 'e', 'i', 'o', 'u', 'ae', 'io', 'ea', 'y', 'au'];
    private const CODA = ['', '', '', 'n', 'r', 's', 'th', 'x', 'l', 'm', 'nd', 'rn', 'sh'];
    private const GALAXY_SUFFIX = ['Nebelspirale', 'Wolke', 'Wirbel', 'Kranz', 'Schleier', 'Strom', 'Krone', 'Weite'];
    private const GREEK = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Sigma', 'Tau', 'Omega'];

    public static function word(Rng $rng, int $minSyl = 2, int $maxSyl = 3): string
    {
        $n = $rng->int($minSyl, $maxSyl);
        $w = '';
        for ($i = 0; $i < $n; $i++) {
            $w .= $rng->pick(self::ONSET) . $rng->pick(self::VOWEL);
            if ($i === $n - 1) {
                $w .= $rng->pick(self::CODA);
            }
        }
        return mb_convert_case($w, MB_CASE_TITLE, 'UTF-8');
    }

    public static function star(Rng $rng): string
    {
        $base = self::word($rng);
        return match ($rng->int(0, 9)) {
            0, 1 => $rng->pick(self::GREEK) . ' ' . $base,
            2 => $base . ' ' . $rng->int(2, 99),
            default => $base,
        };
    }

    public static function galaxy(Rng $rng): string
    {
        return self::word($rng, 2, 3) . '-' . $rng->pick(self::GALAXY_SUFFIX);
    }
}
