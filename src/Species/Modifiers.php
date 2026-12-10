<?php

declare(strict_types=1);

namespace Aeternis\Species;

/**
 * Additive Modifikatorsammlung mit einmaliger multiplikativer Anwendung.
 *
 *   effektiv = basis × (1 + clamp(Σ quellen[key], min, max))
 *
 * Quellen werden addiert (nicht multipliziert), damit sich Boni nicht
 * exponentiell aufschaukeln. Die Summe ist begrenzt (Standard −90 % … +300 %).
 */
final class Modifiers
{
    /** @var array<string, float> */
    private array $sums = [];

    public function __construct(
        private readonly float $min = -0.9,
        private readonly float $max = 3.0,
    ) {
    }

    /** @param array<string, float|int> $mods */
    public function add(array $mods): self
    {
        foreach ($mods as $k => $v) {
            $this->sums[$k] = ($this->sums[$k] ?? 0.0) + (float) $v;
        }
        return $this;
    }

    public function sum(string $key): float
    {
        return max($this->min, min($this->max, $this->sums[$key] ?? 0.0));
    }

    public function factor(?string $key): float
    {
        return $key === null ? 1.0 : 1.0 + $this->sum($key);
    }

    /** Energiebedarf: basis × (1 + energy_demand) / (1 + energy_efficiency). */
    public function energyDemandFactor(): float
    {
        return (1.0 + $this->sum('energy_demand')) / (1.0 + $this->sum('energy_efficiency'));
    }

    /** @return array<string, float> */
    public function all(): array
    {
        $out = [];
        foreach (array_keys($this->sums) as $k) {
            $out[$k] = $this->sum($k);
        }
        return $out;
    }
}
