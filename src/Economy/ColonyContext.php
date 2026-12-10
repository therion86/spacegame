<?php

declare(strict_types=1);

namespace Aeternis\Economy;

use Aeternis\Species\Modifiers;

/**
 * Unveränderliche Eingangsdaten für das Produktionsmodell einer Kolonie.
 */
final class ColonyContext
{
    /**
     * @param array<string, int> $levels   building_id => Stufe (nur aktivierte Gebäude)
     * @param array<string, mixed> $planet Planet-DNA
     */
    public function __construct(
        public readonly array $levels,
        public readonly array $planet,
        public readonly Modifiers $modifiers,
        public readonly int $speed = 1,
        public readonly bool $isHomeworld = false,
    ) {
    }

    public function level(string $building): int
    {
        return $this->levels[$building] ?? 0;
    }

    /** @param array<string, int> $levels */
    public function withLevels(array $levels): self
    {
        return new self($levels, $this->planet, $this->modifiers, $this->speed, $this->isHomeworld);
    }
}
