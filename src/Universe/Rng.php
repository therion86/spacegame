<?php

declare(strict_types=1);

namespace Aeternis\Universe;

/**
 * Deterministischer Pseudozufallsgenerator (xoshiro128**), plattformunabhängig.
 *
 * Der Zustand wird aus einem SHA-256-Hash eines Schlüssels abgeleitet
 * (z. B. "<weltseed>|G-001|SEC-0042"), sodass jede Koordinate unabhängig
 * und reproduzierbar generiert werden kann, ohne Nachbarn zu berechnen.
 * Alle Operationen bleiben im 32-Bit-Bereich; Multiplikationen sind klein
 * genug, um in 64-Bit-PHP-Ganzzahlen exakt zu bleiben.
 */
final class Rng
{
    private const MASK = 0xFFFFFFFF;

    /** @var array{0:int,1:int,2:int,3:int} */
    private array $s;

    private function __construct(int $a, int $b, int $c, int $d)
    {
        if (($a | $b | $c | $d) === 0) {
            $a = 0x9E3779B9;
        }
        $this->s = [$a, $b, $c, $d];
    }

    public static function fromKey(string $key): self
    {
        $h = hash('sha256', $key, true);
        $w = array_values(unpack('V4', substr($h, 0, 16)) ?: [1, 2, 3, 4]);
        return new self($w[0] & self::MASK, $w[1] & self::MASK, $w[2] & self::MASK, $w[3] & self::MASK);
    }

    /** Leitet einen stabilen 31-Bit-Seed aus einem Schlüssel ab (für Clients/Shader). */
    public static function seedFromKey(string $key): int
    {
        $h = hash('sha256', $key, true);
        return (unpack('V', substr($h, 0, 4))[1] ?? 1) & 0x7FFFFFFF;
    }

    private static function rotl(int $x, int $k): int
    {
        return (($x << $k) | ($x >> (32 - $k))) & self::MASK;
    }

    public function nextUint32(): int
    {
        [$s0, $s1, $s2, $s3] = $this->s;
        $result = (self::rotl(($s1 * 5) & self::MASK, 7) * 9) & self::MASK;
        $t = ($s1 << 9) & self::MASK;
        $s2 ^= $s0;
        $s3 ^= $s1;
        $s1 ^= $s2;
        $s0 ^= $s3;
        $s2 ^= $t;
        $s3 = self::rotl($s3, 11);
        $this->s = [$s0 & self::MASK, $s1 & self::MASK, $s2 & self::MASK, $s3 & self::MASK];
        return $result;
    }

    /** Gleichverteilt in [0, 1). */
    public function float(): float
    {
        return $this->nextUint32() / 4294967296.0;
    }

    public function range(float $min, float $max): float
    {
        return $min + ($max - $min) * $this->float();
    }

    /** Ganzzahl in [min, max] (inklusive). */
    public function int(int $min, int $max): int
    {
        if ($max <= $min) {
            return $min;
        }
        return $min + (int) floor($this->float() * ($max - $min + 1));
    }

    public function chance(float $p): bool
    {
        return $this->float() < $p;
    }

    /** Annähernd normalverteilt (Box-Muller). */
    public function gauss(float $mean = 0.0, float $sd = 1.0): float
    {
        $u = max(1e-12, $this->float());
        $v = $this->float();
        return $mean + $sd * sqrt(-2.0 * log($u)) * cos(2.0 * M_PI * $v);
    }

    /**
     * @template T of array-key
     * @param array<T, float|int> $weights
     * @return T
     */
    public function weighted(array $weights): int|string
    {
        $total = array_sum($weights);
        $r = $this->float() * $total;
        foreach ($weights as $key => $w) {
            $r -= $w;
            if ($r < 0) {
                return $key;
            }
        }
        return array_key_last($weights);
    }

    /**
     * @template T
     * @param list<T> $items
     * @return T
     */
    public function pick(array $items): mixed
    {
        return $items[$this->int(0, count($items) - 1)];
    }
}
