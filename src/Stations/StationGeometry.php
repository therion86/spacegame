<?php

declare(strict_types=1);

namespace Aeternis\Stations;

/**
 * Anschlussgeometrie der Raumstationen (Spezifikation Abschnitt 20, docs/STATION_EDITOR.md).
 *
 * Alle Normalen liegen auf Achsen, Drehungen sind Vielfache von 90°. Rotationen sind daher
 * ganzzahlige vorzeichenbehaftete Permutationsmatrizen (24 Stück) – Platzierung, Kollision und
 * Euler-Winkel sind exakt und identisch zur Client-Implementierung (public/js/core/stationGeometry.js).
 *
 * Konventionen: Matrizen zeilenweise [[r00,r01,r02],[r10,…],…]; Euler-Winkel in Grad, Reihenfolge XYZ
 * wie Three.js (R = Rx · Ry · Rz).
 */
final class StationGeometry
{
    /** Toleranz: Module dürfen sich berühren, aber nicht durchdringen. */
    public const EPS = 0.01;

    /** @var list<list<list<int>>>|null */
    private static ?array $rotations = null;

    /** @return list<list<int>> */
    public static function identity(): array
    {
        return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    }

    /**
     * Alle 24 Drehungen, lexikografisch nach den Matrixeinträgen sortiert.
     * @return list<list<list<int>>>
     */
    public static function rotations(): array
    {
        if (self::$rotations !== null) {
            return self::$rotations;
        }
        $out = [];
        foreach ([[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as $perm) {
            foreach ([-1, 1] as $s0) {
                foreach ([-1, 1] as $s1) {
                    foreach ([-1, 1] as $s2) {
                        $m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
                        $m[0][$perm[0]] = $s0;
                        $m[1][$perm[1]] = $s1;
                        $m[2][$perm[2]] = $s2;
                        if (self::det($m) === 1) {
                            $out[] = $m;
                        }
                    }
                }
            }
        }
        usort($out, static fn (array $a, array $b): int => self::flat($a) <=> self::flat($b));
        return self::$rotations = $out;
    }

    /**
     * Lage eines neuen Moduls, dessen Punkt $childPoint an $parentPoint des Elternmoduls sitzt.
     * @param list<list<int>> $parentR
     * @param array{0:float,1:float,2:float} $parentT
     * @param array{pos:array<int,float|int>, normal:array<int,int>} $parentPoint
     * @param array{pos:array<int,float|int>, normal:array<int,int>} $childPoint
     * @return array{r:list<list<int>>, t:array{0:float,1:float,2:float}}
     */
    public static function place(array $parentR, array $parentT, array $parentPoint, array $childPoint, int $roll): array
    {
        $n = self::mulVecInt($parentR, $parentPoint['normal']);
        $target = [-$n[0], -$n[1], -$n[2]];
        $base = null;
        foreach (self::rotations() as $r) {
            if (self::mulVecInt($r, $childPoint['normal']) === $target) {
                $base = $r;
                break;
            }
        }
        if ($base === null) {
            throw new \LogicException('Keine passende Drehung gefunden.');
        }
        $step = self::axisQuarter($target);
        $r = $base;
        for ($i = 0; $i < (($roll % 4) + 4) % 4; $i++) {
            $r = self::mul($step, $r);
        }
        $pp = self::mulVec($parentR, $parentPoint['pos']);
        $cc = self::mulVec($r, $childPoint['pos']);
        $t = [
            self::round($parentT[0] + $pp[0] - $cc[0]),
            self::round($parentT[1] + $pp[1] - $cc[1]),
            self::round($parentT[2] + $pp[2] - $cc[2]),
        ];
        return ['r' => $r, 't' => $t];
    }

    /**
     * Achsenparallele Hülle eines Moduls in Stationskoordinaten.
     * @param list<list<int>> $r
     * @param array{0:float,1:float,2:float} $t
     * @param array<int, float|int> $dims
     * @return array{min:array{0:float,1:float,2:float}, max:array{0:float,1:float,2:float}}
     */
    public static function aabb(array $r, array $t, array $dims): array
    {
        $min = [0.0, 0.0, 0.0];
        $max = [0.0, 0.0, 0.0];
        for ($i = 0; $i < 3; $i++) {
            $h = 0.0;
            for ($j = 0; $j < 3; $j++) {
                $h += abs($r[$i][$j]) * (float) $dims[$j] / 2;
            }
            $min[$i] = self::round($t[$i] - $h);
            $max[$i] = self::round($t[$i] + $h);
        }
        return ['min' => $min, 'max' => $max];
    }

    /**
     * @param array{min:array<int,float>, max:array<int,float>} $a
     * @param array{min:array<int,float>, max:array<int,float>} $b
     */
    public static function overlaps(array $a, array $b): bool
    {
        for ($i = 0; $i < 3; $i++) {
            if ($a['min'][$i] >= $b['max'][$i] - self::EPS || $b['min'][$i] >= $a['max'][$i] - self::EPS) {
                return false;
            }
        }
        return true;
    }

    /**
     * Euler-Winkel (Grad, XYZ) einer Drehung wie Three.js `Euler.setFromRotationMatrix`.
     * @param list<list<int>> $r
     * @return array{0:int,1:int,2:int}
     */
    public static function toEuler(array $r): array
    {
        $m13 = max(-1, min(1, $r[0][2]));
        $y = asin($m13);
        if (abs($m13) < 0.9999999) {
            $x = atan2(-$r[1][2], $r[2][2]);
            $z = atan2(-$r[0][1], $r[0][0]);
        } else {
            $x = atan2($r[2][1], $r[1][1]);
            $z = 0.0;
        }
        return [self::deg($x), self::deg($y), self::deg($z)];
    }

    /**
     * @param array<int, int|float> $euler Grad, XYZ
     * @return list<list<int>>
     */
    public static function fromEuler(array $euler): array
    {
        [$x, $y, $z] = array_map(static fn ($v) => deg2rad((float) $v), $euler);
        $c = static fn (float $a): int => (int) round(cos($a));
        $s = static fn (float $a): int => (int) round(sin($a));
        $rx = [[1, 0, 0], [0, $c($x), -$s($x)], [0, $s($x), $c($x)]];
        $ry = [[$c($y), 0, $s($y)], [0, 1, 0], [-$s($y), 0, $c($y)]];
        $rz = [[$c($z), -$s($z), 0], [$s($z), $c($z), 0], [0, 0, 1]];
        return self::mul(self::mul($rx, $ry), $rz);
    }

    /**
     * Weltlage eines Anschlusspunkts.
     * @param list<list<int>> $r
     * @param array{0:float,1:float,2:float} $t
     * @param array{pos:array<int,float|int>, normal:array<int,int>} $point
     * @return array{pos:array{0:float,1:float,2:float}, normal:array{0:int,1:int,2:int}}
     */
    public static function pointWorld(array $r, array $t, array $point): array
    {
        $p = self::mulVec($r, $point['pos']);
        $n = self::mulVecInt($r, $point['normal']);
        return ['pos' => [self::round($p[0] + $t[0]), self::round($p[1] + $t[1]), self::round($p[2] + $t[2])], 'normal' => $n];
    }

    // ------------------------------------------------------------------ Hilfen

    /**
     * Vierteldrehung (+90°) um eine Achse (Rodrigues mit sin = 1, cos = 0: I + K + K²).
     * @param array{0:int,1:int,2:int} $a
     * @return list<list<int>>
     */
    private static function axisQuarter(array $a): array
    {
        $k = [[0, -$a[2], $a[1]], [$a[2], 0, -$a[0]], [-$a[1], $a[0], 0]];
        $k2 = self::mul($k, $k);
        $out = [];
        for ($i = 0; $i < 3; $i++) {
            for ($j = 0; $j < 3; $j++) {
                $out[$i][$j] = ($i === $j ? 1 : 0) + $k[$i][$j] + $k2[$i][$j];
            }
        }
        /** @var list<list<int>> $out */
        return $out;
    }

    /**
     * @param list<list<int>> $a
     * @param list<list<int>> $b
     * @return list<list<int>>
     */
    public static function mul(array $a, array $b): array
    {
        $out = [];
        for ($i = 0; $i < 3; $i++) {
            $row = [];
            for ($j = 0; $j < 3; $j++) {
                $row[] = $a[$i][0] * $b[0][$j] + $a[$i][1] * $b[1][$j] + $a[$i][2] * $b[2][$j];
            }
            $out[] = $row;
        }
        return $out;
    }

    /**
     * @param list<list<int>> $m
     * @param array<int, int|float> $v
     * @return array{0:float,1:float,2:float}
     */
    private static function mulVec(array $m, array $v): array
    {
        return [
            $m[0][0] * (float) $v[0] + $m[0][1] * (float) $v[1] + $m[0][2] * (float) $v[2],
            $m[1][0] * (float) $v[0] + $m[1][1] * (float) $v[1] + $m[1][2] * (float) $v[2],
            $m[2][0] * (float) $v[0] + $m[2][1] * (float) $v[1] + $m[2][2] * (float) $v[2],
        ];
    }

    /**
     * @param list<list<int>> $m
     * @param array<int, int|float> $v
     * @return array{0:int,1:int,2:int}
     */
    private static function mulVecInt(array $m, array $v): array
    {
        $f = self::mulVec($m, $v);
        return [(int) round($f[0]), (int) round($f[1]), (int) round($f[2])];
    }

    /** @param list<list<int>> $m */
    private static function det(array $m): int
    {
        return $m[0][0] * ($m[1][1] * $m[2][2] - $m[1][2] * $m[2][1])
            - $m[0][1] * ($m[1][0] * $m[2][2] - $m[1][2] * $m[2][0])
            + $m[0][2] * ($m[1][0] * $m[2][1] - $m[1][1] * $m[2][0]);
    }

    /**
     * @param list<list<int>> $m
     * @return list<int>
     */
    private static function flat(array $m): array
    {
        return array_merge($m[0], $m[1], $m[2]);
    }

    private static function deg(float $rad): int
    {
        $d = (int) round(rad2deg($rad));
        return $d === -180 ? 180 : ($d === 0 ? 0 : $d);
    }

    private static function round(float $v): float
    {
        $r = round($v, 4);
        return $r == 0.0 ? 0.0 : $r;
    }
}
