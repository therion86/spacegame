<?php

declare(strict_types=1);

namespace Aeternis\Economy;

/**
 * Stückweise analytische Fortschreibung der Bestände über einen Zeitraum.
 *
 * Innerhalb eines Segments sind alle Raten konstant. Ein neues Segment beginnt,
 * sobald ein Bestand mit negativer Nettorate leerläuft (dann ändern sich die
 * Laufgrade der Verbraucher). Lagergrenzen kappen Zuwächse am Segmentende.
 * Das Ergebnis ist unabhängig davon, ob ein Zeitraum am Stück oder in vielen
 * Teilschritten abgerechnet wird (bis auf ≤ 1 Milli-Einheit Abrundung je Schritt).
 */
final class Settlement
{
    public function __construct(
        private readonly ProductionModel $model,
        private readonly int $maxSegments = 64,
    ) {
    }

    /**
     * @param array<string, int> $stocks Milli-Einheiten
     * @return array{stocks: array<string,int>, segments:int}
     */
    public function advance(ColonyContext $ctx, array $stocks, int $fromMs, int $toMs): array
    {
        if ($toMs <= $fromMs) {
            return ['stocks' => $stocks, 'segments' => 0];
        }
        $caps = $this->model->storageCaps($ctx);
        $t = $fromMs;
        $segments = 0;
        while ($t < $toMs) {
            $segments++;
            $rates = $this->model->rates($ctx, $stocks)['net'];
            $segEnd = $toMs;
            if ($segments < $this->maxSegments) {
                foreach ($rates as $res => $rate) {
                    $s = $stocks[$res] ?? 0;
                    if ($rate < 0 && $s > 0) {
                        // Zeitpunkt, an dem der Bestand leer ist (aufgerundet auf volle ms)
                        $msToZero = (int) ceil($s * Units::MS_PER_HOUR / -$rate);
                        $segEnd = min($segEnd, $t + max(1, $msToZero));
                    }
                }
            }
            $dt = $segEnd - $t;
            foreach ($rates as $res => $rate) {
                if ($rate === 0) {
                    continue;
                }
                $s = $stocks[$res] ?? 0;
                $delta = Units::accrued($rate, $dt);
                $new = $s + $delta;
                if ($rate < 0) {
                    $new = max(0, $new);
                } else {
                    $cap = $caps[$res] ?? null;
                    if ($cap !== null) {
                        // Bestände oberhalb der Grenze bleiben erhalten, wachsen aber nicht weiter.
                        $new = $s >= $cap ? $s : min($cap, $new);
                    }
                }
                $stocks[$res] = $new;
            }
            $t = $segEnd;
        }
        return ['stocks' => $stocks, 'segments' => $segments];
    }
}
