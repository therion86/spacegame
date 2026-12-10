<?php

declare(strict_types=1);

namespace Aeternis\Species;

/**
 * Bewohnbarkeit 0–100 eines Himmelskörpers für eine Spezies.
 *   Basis aus species.habitability[typ]
 *   − 1,2 Punkte je Kelvin außerhalb des Temperaturbereichs (max. −60)
 *   − 45 Punkte je g außerhalb des Gravitationsbereichs (max. −60)
 *   − Strahlung × 35 (synthetische Spezies: × 10)
 */
final class Habitability
{
    /**
     * @param array<string, mixed> $species
     * @param array<string, mixed> $body
     * @return array{score:int, factors:array<string, int>}
     */
    public static function evaluate(array $species, array $body): array
    {
        if (!($body['colonizable'] ?? false)) {
            return ['score' => 0, 'factors' => ['type' => 0]];
        }
        $base = (int) ($species['habitability'][$body['type']] ?? 0);
        [$tMin, $tMax] = $species['temperature_range'];
        $t = (int) $body['temperature'];
        $tempPenalty = (int) round(min(60, max(0, $tMin - $t, $t - $tMax) * 1.2));
        [$gMin, $gMax] = $species['gravity_range'];
        $g = (float) $body['gravity'];
        $gravPenalty = (int) round(min(60, max(0.0, $gMin - $g, $g - $gMax) * 45));
        $radFactor = ($species['synthetic'] ?? false) ? 10 : 35;
        $radPenalty = (int) round((float) ($body['radiation'] ?? 0) * $radFactor);
        $score = max(0, min(100, $base - $tempPenalty - $gravPenalty - $radPenalty));
        return [
            'score' => $score,
            'factors' => [
                'type' => $base,
                'temperature' => -$tempPenalty,
                'gravity' => -$gravPenalty,
                'radiation' => -$radPenalty,
            ],
        ];
    }
}
