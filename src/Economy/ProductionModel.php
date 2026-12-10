<?php

declare(strict_types=1);

namespace Aeternis\Economy;

use Aeternis\GameEngine\Content;

/**
 * Berechnet Produktions-, Verbrauchs- und Energiewerte einer Kolonie.
 *
 * Ablauf je Zustand (Bestände entscheiden nur darüber, ob ein Eingangsstoff leer ist):
 *  1. Energie: Erzeugung (HQ-Grundversorgung + Kraftwerke × Verfügbarkeit)
 *              vs. Bedarf (Verbraucher × Verfügbarkeit × Speziesfaktor)
 *              → Effizienz e = min(1, Erzeugung / Bedarf)
 *  2. Laufgrad je Gebäude = Verfügbarkeit × (e, falls Energieverbraucher)
 *  3. Leere Eingangsstoffe drosseln Verbraucher auf (Zufluss / Bedarf).
 *  Schritte 1–3 werden dreimal iteriert (deterministische Fixpunktnäherung).
 *
 * Alle Raten in Milli-Einheiten pro Stunde, inklusive Weltgeschwindigkeit.
 */
final class ProductionModel
{
    public function __construct(private readonly Content $content)
    {
    }

    /** Skalierung einer Basisrate mit der Stufe: basis × L × growth^(L−1). */
    public function levelScale(int $level): float
    {
        if ($level <= 0) {
            return 0.0;
        }
        $growth = (float) $this->content->balance('production_growth', 1.1);
        return $level * $growth ** ($level - 1);
    }

    /** @param array<string, mixed> $planet */
    public function planetFactor(?string $kind, array $planet): float
    {
        if ($kind === null) {
            return 1.0;
        }
        if (str_starts_with($kind, 'deposit:')) {
            return (float) ($planet['deposits'][substr($kind, 8)] ?? 0.0);
        }
        return match ($kind) {
            'solar' => (float) ($planet['solar_factor'] ?? 1.0),
            'geothermal' => max(0.0, (float) ($planet['geology'] ?? 0.0) * 2.0),
            default => 1.0,
        };
    }

    /**
     * @param array<string, int> $stocks Milli-Einheiten
     * @return array{
     *   net: array<string,int>, gross: array<string,int>, consumption: array<string,int>,
     *   energy: array{produced:int, demand:int, efficiency:float},
     *   buildings: array<string, array{level:int, run:float, produces:array<string,int>, consumes:array<string,int>, energy:int}>
     * }
     */
    public function rates(ColonyContext $ctx, array $stocks): array
    {
        $balance = $this->content;
        $speed = max(1, $ctx->speed);
        $demandFactor = $ctx->modifiers->energyDemandFactor();

        // Statische Nennwerte je Gebäude
        $nominal = [];
        foreach ($ctx->levels as $id => $level) {
            if ($level <= 0 || !$this->content->hasBuilding($id)) {
                continue;
            }
            $def = $this->content->building($id);
            $scale = $this->levelScale($level);
            $pf = $this->planetFactor($def['planet_factor'] ?? null, $ctx->planet);
            $mod = $ctx->modifiers->factor($def['modifier'] ?? null);
            $prod = [];
            foreach ($def['produces'] ?? [] as $res => $base) {
                $prod[$res] = $base * $scale * $pf * $mod * $speed * Units::SCALE;
            }
            $cons = [];
            foreach ($def['consumes'] ?? [] as $res => $base) {
                $cons[$res] = $base * $scale * $speed * Units::SCALE;
            }
            $e = (float) ($def['energy'] ?? 0);
            $energy = $e > 0 ? $e * $scale * $pf * $mod : $e * $scale * $demandFactor;
            $nominal[$id] = ['level' => $level, 'produces' => $prod, 'consumes' => $cons, 'energy' => $energy];
        }

        $hqLevel = $ctx->level('colony_hq');
        $baseIncome = [];
        if ($hqLevel > 0) {
            foreach ((array) $this->content->balance('hq_base_income', []) as $res => $v) {
                $baseIncome[$res] = (float) $v * $speed * Units::SCALE;
            }
        }
        $baseEnergy = $hqLevel > 0 ? (float) $this->content->balance('hq_base_energy', 0) * $hqLevel : 0.0;

        $avail = array_fill_keys(array_keys($nominal), 1.0);
        $run = $avail;
        $eff = 1.0;
        $eProd = $baseEnergy;
        $eDemand = 0.0;
        for ($iter = 0; $iter < 3; $iter++) {
            $eProd = $baseEnergy;
            $eDemand = 0.0;
            foreach ($nominal as $id => $n) {
                if ($n['energy'] > 0) {
                    $eProd += $n['energy'] * $avail[$id];
                } else {
                    $eDemand += -$n['energy'] * $avail[$id];
                }
            }
            $eff = $eDemand > 0 ? min(1.0, $eProd / $eDemand) : 1.0;
            foreach ($nominal as $id => $n) {
                $run[$id] = $avail[$id] * ($n['energy'] < 0 ? $eff : 1.0);
            }
            // Zufluss und Bedarf je Ressource
            $inflow = $baseIncome;
            $demand = [];
            foreach ($nominal as $id => $n) {
                foreach ($n['produces'] as $res => $r) {
                    $inflow[$res] = ($inflow[$res] ?? 0.0) + $r * $run[$id];
                }
                $energyFactor = $n['energy'] < 0 ? $eff : 1.0;
                foreach ($n['consumes'] as $res => $r) {
                    $demand[$res] = ($demand[$res] ?? 0.0) + $r * $energyFactor;
                }
            }
            $changed = false;
            foreach ($nominal as $id => $n) {
                if ($n['consumes'] === []) {
                    continue;
                }
                $a = 1.0;
                foreach ($n['consumes'] as $res => $r) {
                    if (($stocks[$res] ?? 0) <= 0) {
                        $d = $demand[$res] ?? 0.0;
                        $a = min($a, $d > 0 ? min(1.0, ($inflow[$res] ?? 0.0) / $d) : 1.0);
                    }
                }
                if (abs($a - $avail[$id]) > 1e-12) {
                    $avail[$id] = $a;
                    $changed = true;
                }
            }
            if (!$changed) {
                break;
            }
        }
        foreach ($nominal as $id => $n) {
            $run[$id] = $avail[$id] * ($n['energy'] < 0 ? $eff : 1.0);
        }

        $gross = [];
        $consumption = [];
        foreach ($baseIncome as $res => $r) {
            $gross[$res] = ($gross[$res] ?? 0.0) + $r;
        }
        $buildings = [];
        foreach ($nominal as $id => $n) {
            $bp = [];
            $bc = [];
            foreach ($n['produces'] as $res => $r) {
                $v = $r * $run[$id];
                $gross[$res] = ($gross[$res] ?? 0.0) + $v;
                $bp[$res] = (int) floor($v);
            }
            foreach ($n['consumes'] as $res => $r) {
                $v = $r * $run[$id];
                $consumption[$res] = ($consumption[$res] ?? 0.0) + $v;
                $bc[$res] = (int) ceil($v);
            }
            $buildings[$id] = [
                'level' => $n['level'],
                'run' => round($run[$id], 6),
                'produces' => $bp,
                'consumes' => $bc,
                'energy' => (int) round($n['energy'] * ($n['energy'] > 0 ? $avail[$id] : $avail[$id])),
            ];
        }
        $net = [];
        foreach (array_unique(array_merge(array_keys($gross), array_keys($consumption))) as $res) {
            // Gewinne abrunden, Verbräuche aufrunden
            $net[$res] = (int) floor($gross[$res] ?? 0.0) - (int) ceil($consumption[$res] ?? 0.0);
        }
        return [
            'net' => $net,
            'gross' => array_map(static fn ($v) => (int) floor($v), $gross),
            'consumption' => array_map(static fn ($v) => (int) ceil($v), $consumption),
            'energy' => ['produced' => (int) round($eProd), 'demand' => (int) round($eDemand), 'efficiency' => round($eff, 6)],
            'buildings' => $buildings,
        ];
    }

    /**
     * Lagergrenzen in Milli-Einheiten. null = unbegrenzt.
     * @return array<string, int|null>
     */
    public function storageCaps(ColonyContext $ctx): array
    {
        $base = (array) $this->content->balance('storage_base', []);
        $factor = (float) $this->content->balance('storage_factor', 1.6);
        $classLevels = [];
        foreach ($ctx->levels as $id => $level) {
            if (!$this->content->hasBuilding($id)) {
                continue;
            }
            foreach (array_keys($this->content->building($id)['storage'] ?? []) as $class) {
                $classLevels[$class] = ($classLevels[$class] ?? 0) + $level;
            }
        }
        $caps = [];
        foreach ($this->content->resources() as $id => $def) {
            $class = $def['storage'];
            if ($class === 'none') {
                $caps[$id] = null;
                continue;
            }
            $lvl = $classLevels[$class] ?? 0;
            $caps[$id] = Units::toMilli((float) ($base[$class] ?? 0) * $factor ** $lvl * $ctx->modifiers->factor('storage_capacity'));
        }
        return $caps;
    }
}
