<?php

declare(strict_types=1);

namespace Aeternis\Simulation;

interface EventHandler
{
    /**
     * Verarbeitet ein fälliges Ereignis innerhalb einer laufenden Transaktion.
     * Muss deterministisch sein und darf nur den Zustand zum Zeitpunkt run_at verwenden.
     *
     * @param array<string, mixed> $event
     * @return array<string, mixed> Ergebnisprotokoll
     */
    public function handle(array $event): array;
}
