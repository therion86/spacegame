<?php

declare(strict_types=1);

namespace Aeternis\Research;

/**
 * Sichtbare Infrastruktur eines Imperiums aus seinen Technologiestufen (Schlüssel `visual`
 * in config/technologies). Der Planetenrenderer zeigt daraus Satelliten im Orbit und
 * Flugverkehr (docs/GRAPHICS.md). Rein darstellend, ohne Einfluss auf die Wirtschaft.
 */
final class VisibleInfrastructure
{
    /**
     * @param array<string, array<string, mixed>> $technologies Definitionen aus Content::technologies()
     * @param array<string, int> $levels erforschte Stufen {technology_id: Stufe}
     * @return array<string, int> {satellites: Stufe, air_traffic: Stufe}
     */
    public static function fromLevels(array $technologies, array $levels): array
    {
        $out = array_fill_keys(TechTree::VISUALS, 0);
        foreach ($levels as $tech => $level) {
            $visual = $technologies[$tech]['visual'] ?? null;
            if (is_string($visual) && isset($out[$visual])) {
                $out[$visual] += $level;
            }
        }
        return $out;
    }
}
