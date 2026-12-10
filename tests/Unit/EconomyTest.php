<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\Buildings\BuildingRules;
use Aeternis\Economy\ColonyContext;
use Aeternis\Economy\ProductionModel;
use Aeternis\Economy\Settlement;
use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;
use Aeternis\Species\Modifiers;
use PHPUnit\Framework\TestCase;

final class EconomyTest extends TestCase
{
    private Content $content;
    private ProductionModel $model;

    protected function setUp(): void
    {
        $this->content = new Content(dirname(__DIR__, 2) . '/config');
        $this->model = new ProductionModel($this->content);
    }

    /** @param array<string,int> $levels */
    private function ctx(array $levels, array $mods = []): ColonyContext
    {
        $planet = ['deposits' => ['metal' => 1.0, 'crystals' => 1.0, 'water' => 1.0, 'noble_gases' => 0.6, 'rare_earths' => 0.4], 'solar_factor' => 1.0, 'geology' => 0.4];
        return new ColonyContext($levels, $planet, (new Modifiers())->add($mods), 1, true);
    }

    private function startLevels(): array
    {
        return array_map('intval', (array) $this->content->balance('start_buildings'));
    }

    public function testContentValidates(): void
    {
        self::assertNotEmpty($this->content->resources());
        self::assertNotEmpty($this->content->buildings());
        self::assertCount(6, $this->content->species());
    }

    public function testUnitsRounding(): void
    {
        self::assertSame(1500, Units::toMilli(1.5));
        self::assertSame(1000, Units::accrued(1000, 3_600_000));
        self::assertSame(0, Units::accrued(1000, 3599)); // < 1 Milli → abgerundet
        self::assertSame(-1, Units::accrued(-1000, 1));    // Verbrauch aufgerundet
    }

    public function testStartColonyHasPositiveBasics(): void
    {
        $r = $this->model->rates($this->ctx($this->startLevels()), []);
        foreach (['metal', 'crystals', 'water', 'food'] as $res) {
            self::assertGreaterThan(0, $r['net'][$res] ?? 0, "$res muss am Start positiv sein");
        }
        self::assertGreaterThanOrEqual($r['energy']['demand'], $r['energy']['produced'], 'Startkolonie darf kein Energiedefizit haben');
    }

    public function testProductionGrowsWithLevel(): void
    {
        $base = $this->startLevels();
        $a = $this->model->rates($this->ctx($base + ['solar_plant' => 10]), [])['gross']['metal'] ?? 0;
        $l = $base; $l['metal_mine'] = ($l['metal_mine'] ?? 0) + 1; $l['solar_plant'] = 10;
        $b = $this->model->rates($this->ctx($l), [])['gross']['metal'] ?? 0;
        self::assertGreaterThan($a, $b);
    }

    public function testEnergyShortageThrottlesProduction(): void
    {
        $levels = $this->startLevels();
        $levels['metal_mine'] = 12;
        $levels['crystal_mine'] = 12;
        $r = $this->model->rates($this->ctx($levels), []);
        self::assertLessThan(1.0, $r['energy']['efficiency']);
        self::assertGreaterThan(0.0, $r['energy']['efficiency']);
    }

    public function testSpeciesModifierAffectsOutput(): void
    {
        $levels = $this->startLevels();
        $plain = $this->model->rates($this->ctx($levels), [])['gross']['metal'];
        $boosted = $this->model->rates($this->ctx($levels, ['mining_output' => 0.25]), [])['gross']['metal'];
        self::assertGreaterThan($plain, $boosted);
    }

    public function testModifiersAreClamped(): void
    {
        $m = (new Modifiers())->add(['x' => -5.0, 'y' => 9.0]);
        self::assertEqualsWithDelta(0.1, $m->factor('x'), 1e-9);
        self::assertEqualsWithDelta(4.0, $m->factor('y'), 1e-9);
    }

    public function testStorageCapsLimitStocks(): void
    {
        $ctx = $this->ctx($this->startLevels());
        $caps = $this->model->storageCaps($ctx);
        $settle = new Settlement($this->model);
        $r = $settle->advance($ctx, ['metal' => 0], 0, 3_600_000 * 24 * 365);
        self::assertSame($caps['metal'], $r['stocks']['metal']);
    }

    public function testSettlementIsSplitInvariant(): void
    {
        $levels = $this->startLevels();
        $levels['deuterium_synthesizer'] = 3; // verbraucht Wasser/Energie → Engpässe möglich
        $levels['alloy_works'] = 4;            // verbraucht Metall/Kristall
        $ctx = $this->ctx($levels);
        $settle = new Settlement($this->model);
        $stocks = ['metal' => 500_000, 'crystals' => 200_000, 'water' => 50_000, 'food' => 100_000, 'noble_gases' => 0];
        $total = 3_600_000 * 30;

        $whole = $settle->advance($ctx, $stocks, 0, $total)['stocks'];
        $chunked = $stocks;
        $steps = 360;
        for ($i = 0; $i < $steps; $i++) {
            $chunked = $settle->advance($ctx, $chunked, intdiv($total * $i, $steps), intdiv($total * ($i + 1), $steps))['stocks'];
        }
        foreach ($whole as $res => $amount) {
            $diff = abs($amount - ($chunked[$res] ?? 0));
            // Toleranz: Rundung ≤ 1 Milli je Schritt; Laufgrad-Wechsel exakt an Segmentgrenzen
            self::assertLessThanOrEqual(max($steps * 2, (int) (abs($amount) * 0.005)), $diff, "$res weicht ab: whole=$amount chunked={$chunked[$res]}");
        }
    }

    public function testStocksNeverNegative(): void
    {
        $levels = $this->startLevels();
        $levels['alloy_works'] = 10;
        $levels['chip_factory'] = 8;
        $settle = new Settlement($this->model);
        $r = $settle->advance($this->ctx($levels), ['metal' => 1000, 'crystals' => 1000], 0, 3_600_000 * 200);
        foreach ($r['stocks'] as $res => $v) {
            self::assertGreaterThanOrEqual(0, $v, $res);
        }
    }

    public function testBuildingCostAndDurationGrow(): void
    {
        $rules = new BuildingRules($this->content);
        $c1 = $rules->cost('metal_mine', 1);
        $c5 = $rules->cost('metal_mine', 5);
        self::assertGreaterThan($c1['metal'], $c5['metal']);
        $d1 = $rules->durationMs('metal_mine', 1, 1, 1);
        $d5 = $rules->durationMs('metal_mine', 5, 1, 1);
        self::assertGreaterThan($d1, $d5);
        self::assertLessThan($d5, $rules->durationMs('metal_mine', 5, 10, 1), 'Höhere HQ-Stufe beschleunigt');
        self::assertLessThan($d5, $rules->durationMs('metal_mine', 5, 1, 10), 'Spielgeschwindigkeit beschleunigt');
        self::assertGreaterThanOrEqual(1000, $rules->durationMs('metal_mine', 1, 30, 1000));
    }

    public function testTechnologyRequirementLocksBuilding(): void
    {
        $rules = new BuildingRules($this->content);
        $unmet = $rules->unmetRequirements('fusion_plant', $this->startLevels(), [], ['type' => 'terran', 'fields' => 160]);
        self::assertNotEmpty($unmet);
    }
}
