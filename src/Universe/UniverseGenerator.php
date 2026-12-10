<?php

declare(strict_types=1);

namespace Aeternis\Universe;

use Aeternis\Planets\PlanetGenerator;

/**
 * Prozeduraler, deterministischer, koordinatenbasierter Universumsgenerator.
 *
 * Hierarchie: Universum → Galaxie → Sektor → Sonnensystem → Himmelskörper.
 * Jede Ebene wird ausschließlich aus (Weltseed, Generator-Version, Koordinate)
 * berechnet. Es werden keine Datenbankzeilen erzeugt (Lazy Generation).
 */
final class UniverseGenerator
{
    public const LY_PER_SECTOR = 40.0;

    /** @var array<string, mixed> */
    private array $memo = [];

    /** @param array<string, mixed> $config config/balance/universe.php */
    public function __construct(
        private readonly array $config,
        private readonly PlanetGenerator $planets,
    ) {
    }

    /** @return array<string, float|int> */
    private function weights(string $key): array
    {
        $out = [];
        foreach ((array) $this->config[$key] as $k => $w) {
            $out[(string) $k] = is_int($w) ? $w : (float) $w;
        }
        return $out;
    }

    public function version(): int
    {
        return (int) $this->config['generator_version'];
    }

    public function grid(): int
    {
        return (int) $this->config['sector_grid'];
    }

    public function galaxyCount(): int
    {
        return (int) $this->config['galaxies'];
    }

    private function key(int $seed, string ...$parts): string
    {
        return $seed . '|v' . $this->version() . '|' . implode('|', $parts);
    }

    // ------------------------------------------------------------------ Galaxien

    /** @return array<string, mixed> */
    public function galaxy(int $seed, int $g): array
    {
        if ($g < 1 || $g > $this->galaxyCount()) {
            throw new \OutOfRangeException('Unbekannte Galaxie');
        }
        $mk = "gal|$seed|$g";
        if (isset($this->memo[$mk])) {
            return $this->memo[$mk];
        }
        $rng = Rng::fromKey($this->key($seed, sprintf('G-%03d', $g)));
        $type = (string) $rng->weighted($this->weights('galaxy_types'));
        $blobs = [];
        if ($type === 'irregular') {
            $n = $rng->int(4, 7);
            for ($i = 0; $i < $n; $i++) {
                $blobs[] = [$rng->range(-0.6, 0.6), $rng->range(-0.6, 0.6), $rng->range(0.12, 0.32), $rng->range(0.5, 1.0)];
            }
        }
        $g_ = [
            'index' => $g,
            'coord' => sprintf('G-%03d', $g),
            'name' => NameGenerator::galaxy($rng),
            'type' => $type,
            'arms' => $rng->int(2, 4),
            'pitch' => $rng->range(0.22, 0.42),
            'rotation' => $rng->range(0, 2 * M_PI),
            'bar_length' => $rng->range(0.18, 0.32),
            'ellipticity' => $rng->range(0.45, 0.95),
            'core_size' => $rng->range(0.10, 0.18),
            'arm_width' => $rng->range(0.28, 0.42),
            'blobs' => $blobs,
            'tint' => [$rng->range(0.55, 0.75), $rng->range(0.15, 0.45)], // Farbton, Sättigung (nur Darstellung)
            'position' => $this->galaxyPosition($seed, $g),
        ];
        return $this->memo[$mk] = $g_;
    }

    /**
     * Position der Galaxie in der Universumsansicht (Megaparsec, nur Darstellung/Entfernung).
     * @return array{x:float,y:float}
     */
    private function galaxyPosition(int $seed, int $g): array
    {
        $rng = Rng::fromKey($this->key($seed, 'galpos', (string) $g));
        $angle = $g * 2.39996 + $rng->range(-0.3, 0.3); // goldener Winkel → gleichmäßige Verteilung
        $r = 1.2 * sqrt($g) + $rng->range(-0.2, 0.2);
        return ['x' => round(cos($angle) * $r, 3), 'y' => round(sin($angle) * $r, 3)];
    }

    /** @return list<array<string, mixed>> */
    public function galaxies(int $seed): array
    {
        $out = [];
        for ($g = 1; $g <= $this->galaxyCount(); $g++) {
            $gal = $this->galaxy($seed, $g);
            $out[] = $gal + ['estimated_systems' => $this->estimateSystems($seed, $g)];
        }
        return $out;
    }

    private function estimateSystems(int $seed, int $g): int
    {
        $sum = 0;
        $grid = $this->grid();
        // Stichprobe jeder 4. Zeile/Spalte, hochgerechnet – günstig und deterministisch.
        for ($y = 0; $y < $grid; $y += 4) {
            for ($x = 0; $x < $grid; $x += 4) {
                $sum += $this->systemCount($seed, $g, $y * $grid + $x);
            }
        }
        return $sum * 16;
    }

    /** Dichte 0..1 eines Sektors aus der Galaxienform (ohne Zufallsrauschen). */
    public function sectorDensity(int $seed, int $g, int $sector): float
    {
        $gal = $this->galaxy($seed, $g);
        $grid = $this->grid();
        $sx = $sector % $grid;
        $sy = intdiv($sector, $grid);
        $half = ($grid - 1) / 2;
        $x = ($sx - $half) / ($half * 0.92);
        $y = ($sy - $half) / ($half * 0.92);
        $r = sqrt($x * $x + $y * $y);
        if ($r > 1.08) {
            return 0.0;
        }
        $theta = atan2($y, $x);
        $core = exp(-($r * $r) / ($gal['core_size'] ** 2));
        $d = 0.0;
        switch ($gal['type']) {
            case 'spiral':
            case 'barred_spiral':
                $arms = $gal['arms'];
                $rr = $r;
                if ($gal['type'] === 'barred_spiral') {
                    // Balken entlang der Rotationsachse
                    $c = cos($gal['rotation']);
                    $s = sin($gal['rotation']);
                    $along = $x * $c + $y * $s;
                    $perp = -$x * $s + $y * $c;
                    $bar = (abs($along) < $gal['bar_length'] && abs($perp) < 0.07) ? 0.85 * (1 - abs($along) / $gal['bar_length'] * 0.4) : 0.0;
                    $d = max($d, $bar);
                    $rr = max(0.0, $r - $gal['bar_length'] * 0.6);
                }
                $phase = $theta - $gal['rotation'] - log($rr + 0.08) / tan($gal['pitch']);
                $period = 2 * M_PI / $arms;
                $m = fmod($phase, $period);
                if ($m < 0) {
                    $m += $period;
                }
                $dist = min($m, $period - $m) / $period; // 0 = mitten im Arm
                $arm = exp(-($dist * $dist) / (0.5 * $gal['arm_width'] ** 2 * 0.25)) * exp(-$r * 1.1);
                $disk = 0.12 * exp(-$r * 2.2);
                $d = max($d, $core + $arm * 0.95 + $disk);
                break;
            case 'elliptical':
                $c = cos($gal['rotation']);
                $s = sin($gal['rotation']);
                $u = $x * $c + $y * $s;
                $v = (-$x * $s + $y * $c) / $gal['ellipticity'];
                $d = exp(-($u * $u + $v * $v) * 3.2) + 0.6 * $core;
                break;
            default: // irregular
                foreach ($gal['blobs'] as [$bx, $by, $br, $bw]) {
                    $dx = $x - $bx;
                    $dy = $y - $by;
                    $d += $bw * exp(-($dx * $dx + $dy * $dy) / ($br * $br));
                }
                $d += 0.3 * $core;
        }
        $fade = $r > 0.95 ? max(0.0, 1 - ($r - 0.95) / 0.13) : 1.0;
        return max(0.0, min(1.0, $d * $fade));
    }

    public function systemCount(int $seed, int $g, int $sector): int
    {
        $density = $this->sectorDensity($seed, $g, $sector);
        if ($density < 0.015) {
            return 0;
        }
        $rng = Rng::fromKey($this->key($seed, sprintf('G-%03d', $g), sprintf('SEC-%04d', $sector), 'count'));
        $max = (int) $this->config['max_systems_per_sector'];
        $n = (int) round($density * $max * $rng->range(0.55, 1.25) + $rng->range(-0.6, 0.6));
        return max(0, min($max, $n));
    }

    /**
     * Dichtekarte für die Galaxieansicht (Anzahl Systeme je Sektor).
     * @return list<int>
     */
    public function sectorCounts(int $seed, int $g): array
    {
        $grid = $this->grid();
        $out = [];
        for ($i = 0; $i < $grid * $grid; $i++) {
            $out[] = $this->systemCount($seed, $g, $i);
        }
        return $out;
    }

    // ------------------------------------------------------------------ Sektoren & Sterne

    /** @return list<array<string, mixed>> */
    public function sectorSystems(int $seed, int $g, int $sector): array
    {
        $count = $this->systemCount($seed, $g, $sector);
        $out = [];
        for ($i = 1; $i <= $count; $i++) {
            $out[] = $this->systemHeader($seed, $g, $sector, $i);
        }
        return $out;
    }

    /**
     * Kopfdaten eines Sonnensystems (Stern, Position, Planetenanzahl).
     * @return array<string, mixed>
     */
    public function systemHeader(int $seed, int $g, int $sector, int $system): array
    {
        $mk = "sys|$seed|$g|$sector|$system";
        if (isset($this->memo[$mk])) {
            return $this->memo[$mk];
        }
        if ($system < 1 || $system > $this->systemCount($seed, $g, $sector)) {
            throw new \OutOfRangeException('Sonnensystem existiert nicht');
        }
        $coord = (string) new Coordinate($g, $sector, $system);
        $rng = Rng::fromKey($this->key($seed, $coord));
        $grid = $this->grid();
        $lx = $rng->range(0.06, 0.94);
        $ly = $rng->range(0.06, 0.94);
        $star = $this->star($rng);
        $binary = !in_array($star['class'], ['black_hole', 'neutron'], true) && $rng->chance((float) $this->config['binary_chance']);
        $companion = $binary ? $this->star($rng, true) : null;
        $maxPlanets = (int) $this->config['max_planets_per_system'];
        $planetCount = match ($star['class']) {
            'black_hole' => $rng->int(0, 2),
            'neutron' => $rng->int(0, 3),
            'O', 'B' => $rng->int(1, 5),
            'white_dwarf' => $rng->int(0, 4),
            default => $rng->int(3, $maxPlanets),
        };
        $nebula = $this->sectorDensity($seed, $g, $sector) > 0.35 && $rng->chance(0.18);
        $header = [
            'coord' => $coord,
            'galaxy' => $g,
            'sector' => $sector,
            'system' => $system,
            'name' => NameGenerator::star($rng),
            'position' => [
                'x' => round(($sector % $grid) + $lx, 4),
                'y' => round(intdiv($sector, $grid) + $ly, 4),
            ],
            'star' => $star,
            'companion' => $companion,
            'planet_count' => $planetCount,
            'nebula' => $nebula,
            'anomaly' => $rng->chance((float) $this->config['anomaly_chance']),
            'seed' => Rng::seedFromKey($this->key($seed, $coord, 'seed')),
        ];
        return $this->memo[$mk] = $header;
    }

    /** @return array<string, mixed> */
    private function star(Rng $rng, bool $companion = false): array
    {
        $classes = $this->weights('star_classes');
        if ($companion) {
            unset($classes['black_hole'], $classes['neutron'], $classes['O']);
        }
        $class = (string) $rng->weighted($classes);
        [$tMin, $tMax, $lMin, $lMax, $mMin, $mMax] = match ($class) {
            'O' => [30000, 42000, 30000, 200000, 16, 50],
            'B' => [10000, 30000, 25, 30000, 2.1, 16],
            'A' => [7500, 10000, 5, 25, 1.4, 2.1],
            'F' => [6000, 7500, 1.5, 5, 1.04, 1.4],
            'G' => [5200, 6000, 0.6, 1.5, 0.8, 1.04],
            'K' => [3700, 5200, 0.08, 0.6, 0.45, 0.8],
            'M' => [2400, 3700, 0.002, 0.08, 0.08, 0.45],
            'white_dwarf' => [8000, 40000, 0.0005, 0.02, 0.5, 1.3],
            'neutron' => [600000, 1000000, 0.0001, 0.001, 1.3, 2.1],
            'black_hole' => [0, 0, 0, 0, 5, 30],
            default => throw new \UnexpectedValueException("Unbekannte Sternklasse $class"),
        };
        $f = $rng->float();
        $temp = (int) round($tMin + ($tMax - $tMin) * $f);
        // Leuchtkraft logarithmisch interpoliert, korreliert mit Temperatur
        $lum = $lMax > 0 ? exp(log($lMin) + (log($lMax) - log($lMin)) * min(1, max(0, $f + $rng->range(-0.1, 0.1)))) : 0.0;
        $mass = $mMin + ($mMax - $mMin) * $f;
        $radiation = match ($class) {
            'O' => 1.0, 'B' => 0.75, 'A' => 0.4, 'F' => 0.2, 'G' => 0.1, 'K' => 0.12, 'M' => 0.3,
            'white_dwarf' => 0.5, 'neutron' => 1.0, 'black_hole' => 0.9,
        };
        return [
            'class' => $class,
            'subclass' => $class === 'black_hole' || $class === 'neutron' || $class === 'white_dwarf' ? null : (int) floor((1 - $f) * 9.99),
            'temperature' => $temp,
            'luminosity' => round($lum, 6),
            'mass' => round($mass, 3),
            'radiation' => $radiation,
            'color' => self::starColor($temp, $class),
        ];
    }

    /** Näherung der Schwarzkörperfarbe. */
    public static function starColor(int $temp, string $class): string
    {
        if ($class === 'black_hole') {
            return '#ffb347';
        }
        if ($class === 'neutron') {
            return '#c9e4ff';
        }
        $t = max(1000, min(40000, $temp)) / 100;
        $r = $t <= 66 ? 255 : 329.698727446 * (($t - 60) ** -0.1332047592);
        $g = $t <= 66 ? 99.4708025861 * log($t) - 161.1195681661 : 288.1221695283 * (($t - 60) ** -0.0755148492);
        $b = $t >= 66 ? 255 : ($t <= 19 ? 0 : 138.5177312231 * log($t - 10) - 305.0447927307);
        $c = static fn (float $v): int => (int) max(0, min(255, round($v)));
        return sprintf('#%02x%02x%02x', $c($r), $c($g), $c($b));
    }

    // ------------------------------------------------------------------ Systeme & Himmelskörper

    /**
     * Vollständiges System inkl. aller Himmelskörper (Planet-DNA).
     * @return array<string, mixed>
     */
    public function system(int $seed, int $g, int $sector, int $system): array
    {
        $mk = "full|$seed|$g|$sector|$system";
        if (isset($this->memo[$mk])) {
            return $this->memo[$mk];
        }
        $header = $this->systemHeader($seed, $g, $sector, $system);
        $rng = Rng::fromKey($this->key($seed, $header['coord'], 'orbits'));
        $star = $header['star'];
        $lum = max(0.0005, (float) $star['luminosity']);
        $hz = sqrt($lum);
        $frost = 2.7 * sqrt($lum);
        $bodies = [];
        $a = $hz * $rng->range(0.22, 0.45);
        if (in_array($star['class'], ['black_hole', 'neutron'], true)) {
            $a = $rng->range(0.3, 1.5);
        }
        for ($p = 1; $p <= $header['planet_count']; $p++) {
            $coord = (string) new Coordinate($g, $sector, $system, $p);
            $isBelt = $p > 1 && $rng->chance(0.08);
            $bodies[] = $this->planets->generate(
                $this->key($seed, $coord),
                $coord,
                $star,
                $a,
                $hz,
                $frost,
                $isBelt ? 'asteroid_belt' : null,
            );
            $a *= $rng->range(1.38, 1.95);
        }
        $full = $header + ['bodies' => $bodies, 'habitable_zone_au' => round($hz, 4), 'frost_line_au' => round($frost, 4)];
        return $this->memo[$mk] = $full;
    }

    /** @return array<string, mixed> */
    public function body(int $seed, Coordinate $c): array
    {
        if ($c->sector === null || $c->system === null || $c->planet === null) {
            throw new \InvalidArgumentException('Koordinate bezeichnet keinen Himmelskörper');
        }
        $sys = $this->system($seed, $c->galaxy, $c->sector, $c->system);
        $planet = $sys['bodies'][$c->planet - 1] ?? null;
        if ($planet === null) {
            throw new \OutOfRangeException('Himmelskörper existiert nicht');
        }
        if ($c->moon !== null) {
            $moon = $planet['moons'][$c->moon - 1] ?? null;
            if ($moon === null) {
                throw new \OutOfRangeException('Mond existiert nicht');
            }
            return $moon;
        }
        return $planet;
    }

    /**
     * Systeme in benachbarten Sektoren mit Entfernung in Lichtjahren.
     * @return list<array{coord:string,name:string,distance_ly:float,star_class:string}>
     */
    public function neighbours(int $seed, int $g, int $sector, int $system, int $limit = 6): array
    {
        $self = $this->systemHeader($seed, $g, $sector, $system);
        $grid = $this->grid();
        $sx = $sector % $grid;
        $sy = intdiv($sector, $grid);
        $list = [];
        for ($dy = -1; $dy <= 1; $dy++) {
            for ($dx = -1; $dx <= 1; $dx++) {
                $nx = $sx + $dx;
                $ny = $sy + $dy;
                if ($nx < 0 || $ny < 0 || $nx >= $grid || $ny >= $grid) {
                    continue;
                }
                foreach ($this->sectorSystems($seed, $g, $ny * $grid + $nx) as $other) {
                    if ($other['coord'] === $self['coord']) {
                        continue;
                    }
                    $list[] = [
                        'coord' => $other['coord'],
                        'name' => $other['name'],
                        'distance_ly' => round($this->distanceLy($self['position'], $other['position']), 1),
                        'star_class' => $other['star']['class'],
                    ];
                }
            }
        }
        usort($list, static fn ($a, $b) => $a['distance_ly'] <=> $b['distance_ly']);
        return array_slice($list, 0, $limit);
    }

    /**
     * @param array{x:float,y:float} $a
     * @param array{x:float,y:float} $b
     */
    public function distanceLy(array $a, array $b): float
    {
        return hypot($a['x'] - $b['x'], $a['y'] - $b['y']) * self::LY_PER_SECTOR;
    }
}
