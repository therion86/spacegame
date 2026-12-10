<?php

declare(strict_types=1);

namespace Aeternis\Domain\Colony;

use Aeternis\GameEngine\Content;

/**
 * Sichtbare Entwicklung einer Kolonie.
 *
 * Die Stufe (1–8) bestimmt Namen und Meilensteine; der stufenlose Wert `value`
 * (1,0 … 8,0) wächst mit jedem Gebäudeausbau und steuert die Darstellung:
 * Stadtausdehnung, Felder, Nachtlichter, Straßen und Orbitalverkehr.
 * Regeln: config/balance/balance.php → development.
 */
final class Development
{
    /** @var array<int, array{min_levels:int, name:string}> */
    private array $stages;

    public function __construct(Content $content)
    {
        $stages = [];
        foreach ((array) $content->balance('development') as $stage => $def) {
            $stages[(int) $stage] = ['min_levels' => (int) $def['min_levels'], 'name' => (string) $def['name']];
        }
        ksort($stages);
        if ($stages === [] || array_key_first($stages) !== 1) {
            throw new \RuntimeException('Entwicklungsstufen müssen bei Stufe 1 beginnen.');
        }
        $prev = -1;
        foreach ($stages as $stage => $def) {
            if ($def['min_levels'] <= $prev) {
                throw new \RuntimeException("Entwicklungsstufe $stage: min_levels muss streng steigen.");
            }
            $prev = $def['min_levels'];
        }
        $this->stages = $stages;
    }

    public function maxStage(): int
    {
        return (int) array_key_last($this->stages);
    }

    public function stage(int $totalLevels): int
    {
        $result = 1;
        foreach ($this->stages as $stage => $def) {
            if ($totalLevels >= $def['min_levels']) {
                $result = $stage;
            }
        }
        return $result;
    }

    /** Stufenloser Entwicklungswert zwischen 1,0 und maxStage(). */
    public function value(int $totalLevels): float
    {
        $stage = $this->stage($totalLevels);
        if ($stage >= $this->maxStage()) {
            return (float) $stage;
        }
        $from = $this->stages[$stage]['min_levels'];
        $to = $this->stages[$stage + 1]['min_levels'];
        return round($stage + ($totalLevels - $from) / ($to - $from), 4);
    }

    public function name(int $stage): string
    {
        return $this->stages[$stage]['name'] ?? '';
    }

    /** @return array<int, string> */
    public function names(): array
    {
        return array_map(static fn (array $d) => $d['name'], $this->stages);
    }

    /**
     * @return array{stage:int, value:float, name:string, total_levels:int, next_stage:int|null, next_stage_levels:int|null}
     */
    public function describe(int $totalLevels): array
    {
        $stage = $this->stage($totalLevels);
        $next = $stage < $this->maxStage() ? $stage + 1 : null;
        return [
            'stage' => $stage,
            'value' => $this->value($totalLevels),
            'name' => $this->name($stage),
            'total_levels' => $totalLevels,
            'next_stage' => $next,
            'next_stage_levels' => $next === null ? null : $this->stages[$next]['min_levels'],
        ];
    }
}
