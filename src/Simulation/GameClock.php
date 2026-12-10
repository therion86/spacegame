<?php

declare(strict_types=1);

namespace Aeternis\Simulation;

/**
 * Autoritative Spieluhr (Server, UTC, Millisekunden).
 *
 * Weltzeit = reale Serverzeit + time_offset_ms der Welt.
 * Der Offset ist ausschließlich im Entwicklungsmodus änderbar (bin/simulate.php),
 * um Offline-Zeiträume überprüfbar zu simulieren. Die Browser-Uhr wird nie verwendet.
 */
class GameClock
{
    private ?int $frozen = null;

    public function realNowMs(): int
    {
        return $this->frozen ?? (int) floor(microtime(true) * 1000);
    }

    /** @param array<string, mixed> $world */
    public function worldNowMs(array $world): int
    {
        return $this->realNowMs() + (int) ($world['time_offset_ms'] ?? 0);
    }

    /** Nur für Tests: friert die Uhr ein. */
    public function freeze(int $ms): void
    {
        $this->frozen = $ms;
    }

    public function advance(int $ms): void
    {
        $this->frozen = $this->realNowMs() + $ms;
    }
}
