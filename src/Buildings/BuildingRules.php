<?php

declare(strict_types=1);

namespace Aeternis\Buildings;

use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;

/**
 * Zentrale, konfigurierbare Kosten-, Zeit-, Flächen- und Voraussetzungsregeln für Gebäude.
 */
final class BuildingRules
{
    public function __construct(private readonly Content $content)
    {
    }

    /** @return array<string, int> Kosten in Milli-Einheiten */
    public function cost(string $buildingId, int $level): array
    {
        $def = $this->content->building($buildingId);
        $f = (float) $def['cost_factor'] ** max(0, $level - 1);
        $out = [];
        foreach ($def['cost'] as $res => $base) {
            $out[$res] = Units::toMilli(round($base * $f));
        }
        return $out;
    }

    /** @param float $bonus zusätzliches Bautempo (Modifikator build_speed, z. B. aus Forschung) */
    public function durationMs(string $buildingId, int $level, int $hqLevel, int $speed, float $bonus = 0.0): int
    {
        $def = $this->content->building($buildingId);
        $speedup = 1.0 + (float) $this->content->balance('hq_speedup_per_level', 0.1) * max(0, $hqLevel - 1) + $bonus;
        $seconds = (float) $def['time'] * (float) $def['time_factor'] ** max(0, $level - 1) / $speedup / max(1, $speed);
        return max(1000, (int) round($seconds * 1000));
    }

    /** @param array<string, int> $levels */
    public function fieldsUsed(array $levels): int
    {
        $used = 0;
        foreach ($levels as $id => $lvl) {
            if ($this->content->hasBuilding($id)) {
                $used += $lvl * (int) ($this->content->building($id)['fields'] ?? 1);
            }
        }
        return $used;
    }

    /**
     * Prüft Voraussetzungen. Gibt eine Liste nicht erfüllter Bedingungen zurück (leer = erfüllt).
     *
     * @param array<string, int> $levels abgeschlossene Gebäudestufen
     * @param list<string> $technologies freigeschaltete Technologien
     * @param array<string, mixed> $planet Planet-DNA
     * @return list<array{code:string, message:string}>
     */
    public function unmetRequirements(string $buildingId, array $levels, array $technologies, array $planet, ?string $speciesId = null): array
    {
        $def = $this->content->building($buildingId);
        $missing = [];
        foreach ($def['requires']['buildings'] ?? [] as $req => $lvl) {
            if (($levels[$req] ?? 0) < $lvl) {
                $missing[] = [
                    'code' => 'REQUIRES_BUILDING',
                    'message' => sprintf('%s Stufe %d erforderlich', $this->content->building($req)['name'], $lvl),
                ];
            }
        }
        foreach ($def['requires']['technologies'] ?? [] as $tech) {
            if (!in_array($tech, $technologies, true)) {
                $name = $this->content->hasTechnology($tech) ? (string) $this->content->technology($tech)['name'] : $tech;
                $missing[] = ['code' => 'REQUIRES_TECHNOLOGY', 'message' => sprintf('Forschung „%s“ erforderlich', $name)];
            }
        }
        foreach ($def['requires']['planet']['min_deposit'] ?? [] as $res => $min) {
            if ((float) ($planet['deposits'][$res] ?? 0) < $min) {
                $missing[] = ['code' => 'REQUIRES_DEPOSIT', 'message' => sprintf('Kein nutzbares Vorkommen: %s', $this->content->resource($res)['name'])];
            }
        }
        if (isset($def['requires']['planet']['min_geology']) && (float) ($planet['geology'] ?? 0) < $def['requires']['planet']['min_geology']) {
            $missing[] = ['code' => 'REQUIRES_GEOLOGY', 'message' => 'Zu geringe geologische Aktivität'];
        }
        if (isset($def['species']) && $def['species'] !== $speciesId) {
            $missing[] = ['code' => 'SPECIES_RESTRICTED', 'message' => 'Nur für eine andere Spezies verfügbar'];
        }
        return $missing;
    }
}
