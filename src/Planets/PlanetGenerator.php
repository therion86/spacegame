<?php

declare(strict_types=1);

namespace Aeternis\Planets;

use Aeternis\Universe\Rng;

/**
 * Erzeugt die Planet-DNA eines Himmelskörpers.
 *
 * Physikalische Grundlage (vereinfacht, docs/UNIVERSE_GENERATION.md):
 *  - Gleichgewichtstemperatur  T = 278 K · L^¼ / √a · (1 − Albedo)^¼
 *  - Treibhauseffekt abhängig von Atmosphärendichte
 *  - Frostlinie ≈ 2,7 AE · √L  → jenseits überwiegend Gas- und Eisriesen
 *  - Gravitation g = M / R² (Erdeinheiten), Masse = Dichte · R³
 * Spielerische Abweichungen: Kristallwelten, erhöhte Häufigkeit bewohnbarer Welten.
 */
final class PlanetGenerator
{
    public const TYPES = [
        'terran', 'desert', 'ice', 'ocean', 'volcanic', 'toxic', 'crystal', 'barren',
        'gas_giant', 'ice_giant', 'super_earth', 'dwarf',
    ];

    /**
     * @param array<string, mixed> $star
     * @return array<string, mixed>
     */
    public function generate(string $key, string $coord, array $star, float $orbitAu, float $hz, float $frost, ?string $forceType = null, bool $isMoon = false): array
    {
        $rng = Rng::fromKey($key);
        $lum = max(0.0, (float) $star['luminosity']);

        if ($forceType === 'asteroid_belt') {
            return $this->asteroidBelt($rng, $key, $coord, $orbitAu, $star);
        }

        // ---------------- Größe & Typ
        $beyondFrost = $orbitAu > $frost;
        $sizeRoll = $rng->float();
        $giant = !$isMoon && $beyondFrost && $rng->chance(0.68);
        if ($giant) {
            $type = ($orbitAu > $frost * 2.4 && $rng->chance(0.55)) ? 'ice_giant' : 'gas_giant';
        } else {
            $type = null;
        }

        $sizeClass = $isMoon ? ($sizeRoll < 0.7 ? 'dwarf' : 'normal') : ($sizeRoll < 0.14 ? 'dwarf' : ($sizeRoll < 0.80 ? 'normal' : 'super'));
        $radius = match (true) {
            $type === 'gas_giant' => $rng->range(7.0, 13.5),
            $type === 'ice_giant' => $rng->range(3.4, 5.2),
            $sizeClass === 'dwarf' => $rng->range($isMoon ? 0.12 : 0.18, 0.45),
            $sizeClass === 'super' => $rng->range(1.35, 2.1),
            default => $rng->range(0.55, 1.3),
        };
        $density = match ($type) {
            'gas_giant' => $rng->range(0.18, 0.32),
            'ice_giant' => $rng->range(0.25, 0.35),
            default => $rng->range(0.7, 1.12),
        };
        $mass = $density * $radius ** 3;
        $gravity = $mass / ($radius ** 2);

        // ---------------- Atmosphäre
        $atmDensity = match (true) {
            $type !== null => $rng->range(50, 400), // Gasriesen: tief, nur symbolisch
            $sizeClass === 'dwarf' => $rng->chance(0.2) ? $rng->range(0.0, 0.15) : 0.0,
            default => max(0.0, $rng->gauss(0.9 + ($gravity - 1) * 0.6, 0.65)),
        };
        $albedo = $rng->range(0.15, 0.45);
        $teq = $lum > 0 ? 278.0 * $lum ** 0.25 / sqrt($orbitAu) * (1 - $albedo) ** 0.25 : $rng->range(30, 80);
        if ($star['class'] === 'black_hole') {
            $teq = $rng->range(40, 140) + 900 * exp(-$orbitAu * 3); // Akkretionsscheibe heizt nahe Körper
        }
        $greenhouse = $type === null ? min(450, 33 * $atmDensity ** 1.35) : 0.0;
        $temperature = $teq + $greenhouse;

        if ($type === null) {
            $type = $this->rockyType($rng, $temperature, $atmDensity, $sizeClass, $beyondFrost);
        }
        // Venusartiger Treibhaus-Kollaps
        if ($type === 'toxic') {
            $atmDensity = max($atmDensity, $rng->range(1.6, 6.0));
            $temperature = $teq + min(480, 33 * $atmDensity ** 1.35);
        }
        if ($type === 'barren' || $type === 'dwarf') {
            $atmDensity = min($atmDensity, $rng->range(0.0, 0.08));
            $temperature = $teq + 33 * $atmDensity ** 1.35;
        }

        $isGiant = $type === 'gas_giant' || $type === 'ice_giant';

        // ---------------- Hydrosphäre, Geologie, Wolken
        $water = match ($type) {
            'ocean' => $rng->range(0.86, 0.98),
            'terran' => $rng->range(0.42, 0.78),
            'super_earth' => $rng->range(0.25, 0.80),
            'ice' => $rng->range(0.02, 0.25),
            'desert' => $rng->range(0.0, 0.07),
            'crystal' => $rng->range(0.0, 0.25),
            default => 0.0,
        };
        $geology = match ($type) {
            'volcanic' => $rng->range(0.75, 1.0),
            'super_earth' => $rng->range(0.35, 0.85),
            'terran', 'ocean', 'toxic' => $rng->range(0.2, 0.7),
            'desert', 'crystal' => $rng->range(0.1, 0.5),
            'ice' => $rng->range(0.0, 0.4),
            'barren', 'dwarf' => $rng->range(0.0, 0.25),
            default => $rng->range(0.0, 0.3),
        };
        // Wolkenbedeckung: wasser- und atmosphärenreiche Welten sind bewölkt, aber nie vollständig (außer Gasriesen/Toxisch)
        $clouds = $isGiant ? 1.0 : max(0.0, min(0.78, $atmDensity * 0.22 + $water * 0.3 + $rng->range(-0.15, 0.15)));
        if ($type === 'toxic') {
            $clouds = $rng->range(0.75, 1.0);
        }
        $iceCaps = match (true) {
            $isGiant => 0.0,
            $type === 'ice' => $rng->range(0.55, 0.95),
            $temperature < 240 => $rng->range(0.3, 0.6),
            $temperature < 290 && $water > 0.1 => $rng->range(0.05, 0.22),
            default => 0.0,
        };

        $radiation = max(0.0, min(1.0, (float) $star['radiation'] * (1.0 / max(0.25, $orbitAu / max(0.2, $hz))) * 0.6 / (1 + $atmDensity * 0.8)));

        // ---------------- Orbit
        $rotation = $isGiant ? $rng->range(9, 19) : $rng->range(14, 70);
        $tilt = $rng->chance(0.04) ? $rng->range(70, 100) : $rng->range(0, 35);
        $periodDays = 365.25 * sqrt($orbitAu ** 3 / max(0.08, (float) $star['mass']));

        // ---------------- Rohstoffe (Reichhaltigkeit 0..2)
        $deposits = $this->deposits($rng, $type, $atmDensity, $water, $geology);

        // ---------------- Fläche
        $fields = $isGiant ? 0 : (int) max(25, min(320, round(165 * $radius ** 1.15 + $rng->range(-18, 18))));

        // ---------------- Monde & Ringe
        $moonCount = $isMoon ? 0 : match (true) {
            $type === 'gas_giant' => $rng->int(2, 7),
            $type === 'ice_giant' => $rng->int(1, 5),
            $sizeClass === 'super' => $rng->int(0, 3),
            $sizeClass === 'dwarf' => $rng->chance(0.15) ? 1 : 0,
            default => $rng->int(0, 2),
        };
        $ring = null;
        if (!$isMoon && ($isGiant ? $rng->chance(0.45) : $rng->chance(0.04))) {
            $inner = $rng->range(1.25, 1.6);
            $ring = [
                'inner' => round($inner, 3),
                'outer' => round($inner + $rng->range(0.4, 1.1), 3),
                'color' => self::hsl($rng->range(0.06, 0.14), $rng->range(0.1, 0.35), $rng->range(0.55, 0.8)),
                'opacity' => round($rng->range(0.35, 0.8), 3),
                'tilt' => round($rng->range(-0.35, 0.35), 3),
                'bands' => $rng->int(3, 9),
            ];
        }

        $visual = $this->visual($rng, $type, $water, $temperature, $atmDensity, $clouds, $iceCaps, $geology, $star);

        $body = [
            'coord' => $coord,
            'kind' => $isMoon ? 'moon' : 'planet',
            'type' => $type,
            'seed' => Rng::seedFromKey($key . '|dna'),
            'size_class' => $isGiant ? 'giant' : $sizeClass,
            'radius' => round($radius, 4),               // Erdradien
            'radius_km' => (int) round($radius * 6371),
            'mass' => round($mass, 4),                   // Erdmassen
            'gravity' => round($gravity, 3),             // g
            'rotation_hours' => round($rotation, 2),
            'axial_tilt' => round($tilt, 1),
            'orbit_au' => round($orbitAu, 4),
            'orbit_days' => round($periodDays, 1),
            'temperature' => (int) round($temperature),  // Kelvin, Mittelwert
            'atmosphere' => [
                'density' => round($isGiant ? 1000 : $atmDensity, 3),
                'composition' => $this->atmComposition($rng, $type, $atmDensity),
            ],
            'water' => round($water, 3),
            'clouds' => round($clouds, 3),
            'ice_caps' => round($iceCaps, 3),
            'geology' => round($geology, 3),
            'radiation' => round($radiation, 3),
            'deposits' => $deposits,
            'fields' => $fields,
            'solar_factor' => round(max(0.15, min(2.5, $lum / max(0.01, $orbitAu ** 2))), 3),
            'colonizable' => !$isGiant,
            'ring' => $ring,
            'visual' => $visual,
            'moons' => [],
        ];

        for ($m = 1; $m <= $moonCount; $m++) {
            $body['moons'][] = $this->generate(
                $key . '|M' . $m,
                $coord . sprintf('/M-%02d', $m),
                $star,
                $orbitAu,
                $hz,
                $frost,
                null,
                true,
            );
        }
        return $body;
    }

    private function rockyType(Rng $rng, float $t, float $atm, string $sizeClass, bool $beyondFrost): string
    {
        if ($rng->chance(0.03)) {
            return 'crystal';
        }
        if ($sizeClass === 'dwarf') {
            return $t > 500 ? 'barren' : ($t < 200 && $rng->chance(0.6) ? 'ice' : 'dwarf');
        }
        if ($beyondFrost || $t < 190) {
            return $rng->chance(0.7) ? 'ice' : 'barren';
        }
        if ($atm < 0.08) {
            return $t > 650 ? ($rng->chance(0.5) ? 'volcanic' : 'barren') : 'barren';
        }
        if ($t > 650) {
            return $rng->chance(0.7) ? 'volcanic' : 'toxic';
        }
        if ($t > 420) {
            return $atm > 1.4 || $rng->chance(0.45) ? 'toxic' : 'volcanic';
        }
        if ($t > 330) {
            return $rng->chance(0.72) ? 'desert' : 'toxic';
        }
        if ($t >= 255) {
            if ($sizeClass === 'super' && $rng->chance(0.6)) {
                return 'super_earth';
            }
            return (string) $rng->weighted(['terran' => 46, 'ocean' => 24, 'desert' => 22, 'toxic' => 8]);
        }
        return (string) $rng->weighted(['ice' => 55, 'desert' => 25, 'barren' => 15, 'ocean' => 5]);
    }

    /** @return array<string, float> */
    private function deposits(Rng $rng, string $type, float $atm, float $water, float $geology): array
    {
        $profile = match ($type) {
            'terran'      => ['metal' => 1.0, 'crystals' => 0.9, 'water' => 1.2, 'noble_gases' => 0.5, 'rare_earths' => 0.5, 'biomass' => 1.4],
            'ocean'       => ['metal' => 0.6, 'crystals' => 0.6, 'water' => 1.8, 'noble_gases' => 0.5, 'rare_earths' => 0.3, 'biomass' => 1.6],
            'desert'      => ['metal' => 1.2, 'crystals' => 1.3, 'water' => 0.3, 'noble_gases' => 0.4, 'rare_earths' => 0.7, 'biomass' => 0.2],
            'ice'         => ['metal' => 0.7, 'crystals' => 0.8, 'water' => 1.7, 'noble_gases' => 0.4, 'rare_earths' => 0.4, 'biomass' => 0.05],
            'volcanic'    => ['metal' => 1.6, 'crystals' => 0.8, 'water' => 0.1, 'noble_gases' => 0.8, 'rare_earths' => 1.3, 'biomass' => 0.0],
            'toxic'       => ['metal' => 1.0, 'crystals' => 1.0, 'water' => 0.3, 'noble_gases' => 1.6, 'rare_earths' => 0.9, 'biomass' => 0.1],
            'crystal'     => ['metal' => 0.7, 'crystals' => 2.0, 'water' => 0.4, 'noble_gases' => 0.3, 'rare_earths' => 1.5, 'biomass' => 0.0],
            'barren'      => ['metal' => 1.4, 'crystals' => 1.0, 'water' => 0.15, 'noble_gases' => 0.0, 'rare_earths' => 0.9, 'biomass' => 0.0],
            'super_earth' => ['metal' => 1.3, 'crystals' => 1.1, 'water' => 1.1, 'noble_gases' => 0.7, 'rare_earths' => 0.8, 'biomass' => 1.1],
            'dwarf'       => ['metal' => 1.1, 'crystals' => 0.9, 'water' => 0.4, 'noble_gases' => 0.0, 'rare_earths' => 0.6, 'biomass' => 0.0],
            'gas_giant'   => ['metal' => 0.0, 'crystals' => 0.0, 'water' => 0.2, 'noble_gases' => 2.0, 'rare_earths' => 0.0, 'biomass' => 0.0],
            'ice_giant'   => ['metal' => 0.0, 'crystals' => 0.0, 'water' => 0.8, 'noble_gases' => 1.6, 'rare_earths' => 0.0, 'biomass' => 0.0],
            default       => ['metal' => 1.0, 'crystals' => 1.0, 'water' => 0.5, 'noble_gases' => 0.3, 'rare_earths' => 0.5, 'biomass' => 0.0],
        };
        if ($atm < 0.05 && !in_array($type, ['gas_giant', 'ice_giant'], true)) {
            $profile['noble_gases'] = 0.0;
        }
        $out = [];
        foreach ($profile as $res => $base) {
            $v = $base * $rng->range(0.65, 1.35);
            if ($base > 0 && $rng->chance(0.06)) {
                $v *= $rng->range(1.3, 1.7); // seltene reiche Lagerstätte
            }
            if ($res === 'rare_earths') {
                $v *= 0.6 + $geology * 0.6;
            }
            $out[$res] = round(max(0.0, min(2.0, $v)), 3);
        }
        return $out;
    }

    /** @return array<string, float> */
    private function atmComposition(Rng $rng, string $type, float $density): array
    {
        if ($density < 0.01) {
            return [];
        }
        $mix = match ($type) {
            'terran', 'ocean', 'super_earth' => ['N2' => $rng->range(60, 80), 'O2' => $rng->range(12, 28), 'Ar' => $rng->range(0.5, 2), 'CO2' => $rng->range(0.03, 2)],
            'toxic' => ['CO2' => $rng->range(70, 96), 'SO2' => $rng->range(1, 15), 'N2' => $rng->range(2, 10)],
            'gas_giant' => ['H2' => $rng->range(80, 90), 'He' => $rng->range(9, 18), 'CH4' => $rng->range(0.2, 2)],
            'ice_giant' => ['H2' => $rng->range(70, 82), 'He' => $rng->range(15, 22), 'CH4' => $rng->range(1.5, 4)],
            'volcanic' => ['CO2' => $rng->range(40, 70), 'SO2' => $rng->range(10, 35), 'H2O' => $rng->range(5, 20)],
            default => ['N2' => $rng->range(40, 90), 'CO2' => $rng->range(5, 50), 'Ar' => $rng->range(1, 8)],
        };
        $sum = array_sum($mix);
        return array_map(static fn ($v) => round($v / $sum * 100, 1), $mix);
    }

    /**
     * Darstellungsparameter für den Shader-Renderer.
     * @param array<string, mixed> $star
     * @return array<string, mixed>
     */
    private function visual(Rng $rng, string $type, float $water, float $temp, float $atm, float $clouds, float $ice, float $geology, array $star): array
    {
        $h = static fn (float $base, float $var) => fmod($base + $rng->range(-$var, $var) + 1.0, 1.0);
        $v = [
            'noise_offset' => [round($rng->range(-100, 100), 3), round($rng->range(-100, 100), 3), round($rng->range(-100, 100), 3)],
            'continent_scale' => round($rng->range(0.8, 2.2), 3),
            'roughness' => round($rng->range(0.42, 0.62), 3),
            'mountain' => round($rng->range(0.2, 0.9), 3),
            'sea_level' => round($this->seaLevel($water), 4),
            'ice_caps' => round($ice, 3),
            'cloud_coverage' => round($clouds, 3),
            'cloud_scale' => round($rng->range(1.5, 4.0), 3),
            'atmosphere_strength' => round(min(1.0, sqrt(max(0.0, $atm)) * 0.7), 3),
            'lava' => 0.0,
            'emissive_glow' => 0.0,
            'bands' => 0,
            'turbulence' => 0.0,
            'storm' => null,
        ];
        switch ($type) {
            case 'terran':
            case 'super_earth':
                $v['colors'] = [
                    'deep' => self::hsl($h(0.60, 0.03), 0.65, 0.16), 'shallow' => self::hsl($h(0.53, 0.04), 0.55, 0.36),
                    'low' => self::hsl($h(0.27, 0.06), 0.45, 0.28), 'mid' => self::hsl($h(0.17, 0.05), 0.35, 0.34),
                    'high' => self::hsl($h(0.08, 0.03), 0.25, 0.38), 'peak' => '#e9edf1',
                ];
                $v['atmosphere_color'] = self::hsl($h(0.58, 0.03), 0.7, 0.62);
                $v['cloud_color'] = '#ffffff';
                break;
            case 'ocean':
                $v['colors'] = [
                    'deep' => self::hsl($h(0.61, 0.03), 0.7, 0.13), 'shallow' => self::hsl($h(0.52, 0.04), 0.6, 0.38),
                    'low' => self::hsl($h(0.22, 0.08), 0.4, 0.33), 'mid' => self::hsl($h(0.14, 0.05), 0.3, 0.42),
                    'high' => self::hsl($h(0.1, 0.04), 0.2, 0.5), 'peak' => '#f3f6f8',
                ];
                $v['atmosphere_color'] = self::hsl($h(0.56, 0.03), 0.75, 0.6);
                $v['cloud_color'] = '#ffffff';
                break;
            case 'desert':
                $v['colors'] = [
                    'deep' => self::hsl($h(0.07, 0.02), 0.45, 0.22), 'shallow' => self::hsl($h(0.5, 0.05), 0.35, 0.36),
                    'low' => self::hsl($h(0.08, 0.03), 0.55, 0.48), 'mid' => self::hsl($h(0.06, 0.03), 0.5, 0.40),
                    'high' => self::hsl($h(0.04, 0.03), 0.42, 0.30), 'peak' => self::hsl($h(0.08, 0.02), 0.3, 0.65),
                ];
                $v['atmosphere_color'] = self::hsl($h(0.08, 0.03), 0.55, 0.65);
                $v['cloud_color'] = '#f4e9da';
                break;
            case 'ice':
                $v['colors'] = [
                    'deep' => self::hsl($h(0.58, 0.03), 0.5, 0.25), 'shallow' => self::hsl($h(0.55, 0.03), 0.35, 0.55),
                    'low' => self::hsl($h(0.56, 0.04), 0.18, 0.78), 'mid' => self::hsl($h(0.57, 0.04), 0.14, 0.86),
                    'high' => self::hsl($h(0.6, 0.04), 0.1, 0.70), 'peak' => '#ffffff',
                ];
                $v['atmosphere_color'] = self::hsl($h(0.56, 0.04), 0.5, 0.75);
                $v['cloud_color'] = '#eef6ff';
                break;
            case 'volcanic':
                $v['colors'] = [
                    'deep' => self::hsl($h(0.02, 0.02), 0.6, 0.10), 'shallow' => self::hsl($h(0.03, 0.02), 0.5, 0.15),
                    'low' => self::hsl($h(0.02, 0.03), 0.15, 0.12), 'mid' => self::hsl($h(0.03, 0.03), 0.10, 0.18),
                    'high' => self::hsl($h(0.04, 0.03), 0.08, 0.26), 'peak' => self::hsl($h(0.05, 0.02), 0.1, 0.35),
                ];
                $v['lava'] = round($rng->range(0.35, 0.8) * max(0.5, $geology), 3);
                $v['lava_color'] = self::hsl($h(0.04, 0.02), 1.0, 0.55);
                $v['emissive_glow'] = round($rng->range(0.6, 1.0), 3);
                $v['sea_level'] = round($this->seaLevel($rng->range(0.15, 0.35)), 4);
                $v['atmosphere_color'] = self::hsl($h(0.04, 0.03), 0.6, 0.45);
                $v['cloud_color'] = '#6b5a52';
                break;
            case 'toxic':
                $v['colors'] = [
                    'deep' => self::hsl($h(0.18, 0.05), 0.5, 0.18), 'shallow' => self::hsl($h(0.2, 0.05), 0.45, 0.3),
                    'low' => self::hsl($h(0.15, 0.05), 0.45, 0.35), 'mid' => self::hsl($h(0.12, 0.05), 0.4, 0.42),
                    'high' => self::hsl($h(0.1, 0.05), 0.35, 0.5), 'peak' => self::hsl($h(0.13, 0.03), 0.3, 0.65),
                ];
                $v['atmosphere_color'] = self::hsl($h(0.17, 0.05), 0.75, 0.55);
                $v['cloud_color'] = self::hsl($h(0.14, 0.04), 0.55, 0.7);
                $v['sea_level'] = round($this->seaLevel($rng->range(0.0, 0.3)), 4);
                break;
            case 'crystal':
                $hue = $rng->range(0.0, 1.0);
                $v['colors'] = [
                    'deep' => self::hsl($hue, 0.5, 0.15), 'shallow' => self::hsl(fmod($hue + 0.05, 1), 0.6, 0.35),
                    'low' => self::hsl(fmod($hue + 0.02, 1), 0.35, 0.3), 'mid' => self::hsl(fmod($hue + 0.08, 1), 0.55, 0.5),
                    'high' => self::hsl(fmod($hue + 0.12, 1), 0.7, 0.65), 'peak' => self::hsl(fmod($hue + 0.15, 1), 0.5, 0.88),
                ];
                $v['emissive_glow'] = round($rng->range(0.3, 0.7), 3);
                $v['lava_color'] = self::hsl(fmod($hue + 0.1, 1), 0.9, 0.6);
                $v['lava'] = round($rng->range(0.1, 0.3), 3);
                $v['atmosphere_color'] = self::hsl(fmod($hue + 0.05, 1), 0.6, 0.65);
                $v['cloud_color'] = '#f0f0ff';
                break;
            case 'gas_giant':
                $base = $rng->chance(0.5) ? $rng->range(0.04, 0.11) : $rng->range(0.5, 0.65);
                $v['colors'] = [
                    'band1' => self::hsl($base, $rng->range(0.3, 0.6), $rng->range(0.55, 0.72)),
                    'band2' => self::hsl(fmod($base + $rng->range(-0.03, 0.03) + 1, 1), $rng->range(0.35, 0.65), $rng->range(0.35, 0.5)),
                    'band3' => self::hsl(fmod($base + $rng->range(-0.05, 0.05) + 1, 1), $rng->range(0.1, 0.3), $rng->range(0.75, 0.88)),
                    'band4' => self::hsl(fmod($base + 0.02, 1), $rng->range(0.4, 0.7), $rng->range(0.25, 0.4)),
                ];
                $v['bands'] = $rng->int(8, 22);
                $v['turbulence'] = round($rng->range(0.3, 1.0), 3);
                $v['storm'] = $rng->chance(0.55) ? ['lat' => round($rng->range(-0.5, 0.5), 3), 'lon' => round($rng->range(0, 6.28), 3), 'size' => round($rng->range(0.06, 0.16), 3)] : null;
                $v['atmosphere_color'] = self::hsl($base, 0.4, 0.7);
                $v['cloud_coverage'] = 0.0;
                break;
            case 'ice_giant':
                $base = $rng->range(0.5, 0.6);
                $v['colors'] = [
                    'band1' => self::hsl($base, $rng->range(0.4, 0.65), $rng->range(0.55, 0.65)),
                    'band2' => self::hsl($base + 0.02, $rng->range(0.45, 0.7), $rng->range(0.45, 0.55)),
                    'band3' => self::hsl($base - 0.02, $rng->range(0.2, 0.4), $rng->range(0.7, 0.8)),
                    'band4' => self::hsl($base + 0.04, $rng->range(0.5, 0.7), $rng->range(0.35, 0.45)),
                ];
                $v['bands'] = $rng->int(4, 10);
                $v['turbulence'] = round($rng->range(0.1, 0.4), 3);
                $v['storm'] = $rng->chance(0.3) ? ['lat' => round($rng->range(-0.5, 0.5), 3), 'lon' => round($rng->range(0, 6.28), 3), 'size' => round($rng->range(0.05, 0.1), 3)] : null;
                $v['atmosphere_color'] = self::hsl($base, 0.6, 0.72);
                $v['cloud_coverage'] = 0.0;
                break;
            default: // barren, dwarf
                $hue = $rng->range(0.04, 0.12);
                $v['colors'] = [
                    'deep' => self::hsl($hue, 0.08, 0.16), 'shallow' => self::hsl($hue, 0.08, 0.22),
                    'low' => self::hsl($hue, 0.10, 0.30), 'mid' => self::hsl($hue, 0.08, 0.40),
                    'high' => self::hsl($hue, 0.06, 0.50), 'peak' => self::hsl($hue, 0.05, 0.62),
                ];
                $v['craters'] = round($rng->range(0.4, 1.0), 3);
                $v['atmosphere_color'] = self::hsl($hue, 0.2, 0.6);
                $v['cloud_color'] = '#cccccc';
                $v['sea_level'] = -1.0;
        }
        if ($star['class'] === 'M') {
            $v['star_tint'] = '#ffcfa8';
        } elseif (in_array($star['class'], ['O', 'B', 'A'], true)) {
            $v['star_tint'] = '#dfe9ff';
        } else {
            $v['star_tint'] = '#fff6ea';
        }
        $v['star_color'] = $star['color'];
        return $v;
    }

    /** Schwellwert im Rauschfeld [-1,1], unter dem Wasser liegt, sodass Anteil ≈ water. */
    private function seaLevel(float $water): float
    {
        if ($water <= 0.001) {
            return -1.0;
        }
        // fbm-Werte sind näherungsweise normalverteilt (σ ≈ 0,32); inverse Normalverteilung grob angenähert.
        $p = max(0.001, min(0.999, $water));
        $x = 2 * $p - 1;
        $erfInv = 0.8862 * $x + 0.2320 * $x ** 3 + 0.1275 * $x ** 5 + 0.0866 * $x ** 7;
        return 0.32 * sqrt(2) * $erfInv;
    }

    /**
     * @param array<string, mixed> $star
     * @return array<string, mixed>
     */
    private function asteroidBelt(Rng $rng, string $key, string $coord, float $orbitAu, array $star): array
    {
        return [
            'coord' => $coord,
            'kind' => 'belt',
            'type' => 'asteroid_belt',
            'seed' => Rng::seedFromKey($key . '|dna'),
            'size_class' => 'belt',
            'orbit_au' => round($orbitAu, 4),
            'orbit_days' => round(365.25 * sqrt($orbitAu ** 3 / max(0.08, (float) $star['mass'])), 1),
            'density' => round($rng->range(0.2, 1.0), 3),
            'deposits' => [
                'metal' => round($rng->range(0.9, 2.0), 3), 'crystals' => round($rng->range(0.5, 1.6), 3),
                'water' => round($rng->range(0.0, 0.8), 3), 'rare_earths' => round($rng->range(0.3, 1.4), 3),
                'noble_gases' => 0.0, 'biomass' => 0.0,
            ],
            'colonizable' => false,
            'fields' => 0,
            'temperature' => (int) round(278 * max(0.0005, (float) $star['luminosity']) ** 0.25 / sqrt($orbitAu)),
            'moons' => [],
            'ring' => null,
            'visual' => ['color' => self::hsl($rng->range(0.05, 0.1), 0.12, 0.45)],
        ];
    }

    public static function hsl(float $h, float $s, float $l): string
    {
        $h = fmod($h + 1.0, 1.0);
        $s = max(0.0, min(1.0, $s));
        $l = max(0.0, min(1.0, $l));
        $q = $l < 0.5 ? $l * (1 + $s) : $l + $s - $l * $s;
        $p = 2 * $l - $q;
        $conv = static function (float $t) use ($p, $q): float {
            $t = fmod($t + 1.0, 1.0);
            return match (true) {
                $t < 1 / 6 => $p + ($q - $p) * 6 * $t,
                $t < 1 / 2 => $q,
                $t < 2 / 3 => $p + ($q - $p) * (2 / 3 - $t) * 6,
                default => $p,
            };
        };
        return sprintf('#%02x%02x%02x', (int) round($conv($h + 1 / 3) * 255), (int) round($conv($h) * 255), (int) round($conv($h - 1 / 3) * 255));
    }
}
