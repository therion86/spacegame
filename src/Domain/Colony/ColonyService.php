<?php

declare(strict_types=1);

namespace Aeternis\Domain\Colony;

use Aeternis\Application\WorldService;
use Aeternis\Buildings\BuildingRules;
use Aeternis\Domain\GameException;
use Aeternis\Economy\ColonyContext;
use Aeternis\Economy\ProductionModel;
use Aeternis\Economy\ResourceLedger;
use Aeternis\Economy\Settlement;
use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Research\VisibleInfrastructure;
use Aeternis\Species\Habitability;
use Aeternis\Species\Modifiers;
use Aeternis\Species\TownNames;
use Aeternis\Universe\Coordinate;
use Aeternis\Universe\UniverseGenerator;

/**
 * Laden, Fortschreiben und Darstellen des Wirtschaftszustands einer Kolonie.
 * Wird identisch von API und Worker verwendet.
 */
final class ColonyService
{
    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly UniverseGenerator $universe,
        private readonly ProductionModel $model,
        private readonly Settlement $settlement,
        private readonly ResourceLedger $ledger,
        private readonly BuildingRules $rules,
        private readonly Development $development,
    ) {
    }

    /** @return array<string, mixed> */
    public function row(int $colonyId): array
    {
        $row = $this->db->fetchOne(
            'SELECT c.*, b.coord, b.seed AS body_seed, b.generator_version AS body_generator_version,
                    e.species_id, e.user_id AS owner_user_id, e.name AS empire_name, e.is_ai,
                    w.seed AS world_seed, w.speed AS world_speed, w.time_offset_ms, w.generator_version AS world_generator_version
               FROM colonies c
               JOIN celestial_bodies b ON b.id = c.body_id
               JOIN empires e ON e.id = c.empire_id
               JOIN worlds w ON w.id = c.world_id
              WHERE c.id = ?',
            [$colonyId],
        );
        if ($row === null) {
            throw new GameException('NOT_FOUND', 'Kolonie nicht gefunden.', 404);
        }
        return $row;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public function planet(array $row): array
    {
        return $this->universe->body((int) $row['world_seed'], Coordinate::parse((string) $row['coord']));
    }

    /**
     * Erforschte Technologiestufen eines Imperiums.
     * @return array<string, int>
     */
    public function technologyLevels(int $empireId): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT technology_id, level FROM empire_technologies WHERE empire_id = ?', [$empireId]) as $r) {
            $out[(string) $r['technology_id']] = (int) $r['level'];
        }
        return $out;
    }

    /**
     * Summe der Technologieboni: Zuschlag je Stufe × erforschte Stufe.
     * @param array<string, int> $levels
     * @return array<string, float>
     */
    public function technologyModifiers(array $levels): array
    {
        $sum = [];
        foreach ($levels as $tech => $level) {
            if (!$this->content->hasTechnology($tech)) {
                continue;
            }
            foreach ((array) ($this->content->technology($tech)['effects']['modifiers'] ?? []) as $key => $perLevel) {
                $sum[$key] = ($sum[$key] ?? 0.0) + (float) $perLevel * $level;
            }
        }
        return $sum;
    }

    /** @return array<string, int> */
    public function levels(int $colonyId, bool $enabledOnly = true): array
    {
        $out = [];
        $sql = 'SELECT building_id, level FROM building_instances WHERE colony_id = ?' . ($enabledOnly ? ' AND enabled = 1' : '');
        foreach ($this->db->fetchAll($sql, [$colonyId]) as $r) {
            $out[$r['building_id']] = (int) $r['level'];
        }
        return $out;
    }

    /**
     * @param array<string, mixed> $row
     * @param array<string, int>|null $levels
     */
    public function context(array $row, ?array $levels = null): ColonyContext
    {
        $mods = new Modifiers(
            (float) $this->content->balance('modifier_sum_min', -0.9),
            (float) $this->content->balance('modifier_sum_max', 3.0),
        );
        $mods->add($this->content->speciesDef((string) $row['species_id'])['modifiers']);
        $mods->add($this->technologyModifiers($this->technologyLevels((int) $row['empire_id'])));
        return new ColonyContext(
            $levels ?? $this->levels((int) $row['id']),
            $this->planet($row),
            $mods,
            (int) $row['world_speed'],
            (int) $row['is_homeworld'] === 1,
        );
    }

    /**
     * Schreibt die Bestände bis $toMs fort und speichert sie (innerhalb einer Transaktion aufrufen).
     * @return array<string, int> neue Bestände
     */
    public function settle(int $colonyId, int $toMs): array
    {
        $row = $this->row($colonyId);
        $from = (int) $row['last_settled_at'];
        $stocks = $this->ledger->stocks('colony', $colonyId);
        if ($toMs <= $from) {
            return $stocks;
        }
        $res = $this->settlement->advance($this->context($row), $stocks, $from, $toMs);
        $this->ledger->store((int) $row['world_id'], 'colony', $colonyId, $res['stocks'], $stocks);
        $this->db->execute('UPDATE colonies SET last_settled_at = ? WHERE id = ?', [$toMs, $colonyId]);
        return $res['stocks'];
    }

    /**
     * Schlanke lesende Hochrechnung: Bestände und Nettoraten (Milli-Einheiten je Stunde) zu $nowMs.
     * @return array{stocks: array<string, int>, net: array<string, int|float>}
     */
    public function projection(int $colonyId, int $nowMs): array
    {
        $row = $this->row($colonyId);
        $ctx = $this->context($row);
        $from = (int) $row['last_settled_at'];
        $stocks = $this->settlement->advance($ctx, $this->ledger->stocks('colony', $colonyId), $from, max($from, $nowMs))['stocks'];
        return ['stocks' => $stocks, 'net' => $this->model->rates($ctx, $stocks)['net']];
    }

    /**
     * Lesende Projektion auf $nowMs ohne Schreibzugriff (für GET-Anfragen).
     * @return array<string, mixed>
     */
    public function view(int $colonyId, int $nowMs): array
    {
        $row = $this->row($colonyId);
        $ctx = $this->context($row);
        $stored = $this->ledger->stocks('colony', $colonyId);
        $from = (int) $row['last_settled_at'];
        $stocks = $this->settlement->advance($ctx, $stored, $from, max($from, $nowMs))['stocks'];
        $rates = $this->model->rates($ctx, $stocks);
        $caps = $this->model->storageCaps($ctx);
        $planet = $ctx->planet;

        $resources = [];
        foreach ($this->content->resources() as $id => $def) {
            if ($def['category'] === 'currency') {
                continue;
            }
            $amount = $stocks[$id] ?? 0;
            $rate = $rates['net'][$id] ?? 0;
            $cap = $caps[$id];
            if ($cap !== null && $amount >= $cap && $rate > 0) {
                $rate = 0;
            }
            if ($amount === 0 && $rate === 0 && ($rates['gross'][$id] ?? 0) === 0 && (int) $def['phase'] > 1) {
                continue;
            }
            $resources[$id] = [
                'amount' => Units::toUnits($amount),
                'amount_milli' => $amount,
                'rate_per_hour' => Units::toUnits($rate),
                'rate_milli_per_hour' => $rate,
                'gross_per_hour' => Units::toUnits($rates['gross'][$id] ?? 0),
                'consumption_per_hour' => Units::toUnits($rates['consumption'][$id] ?? 0),
                'cap' => $cap === null ? null : Units::toUnits($cap),
                'cap_milli' => $cap,
                'full_in_ms' => ($cap !== null && $rate > 0 && $amount < $cap) ? (int) ceil(($cap - $amount) * 3_600_000 / $rate) : null,
                'empty_in_ms' => ($rate < 0 && $amount > 0) ? (int) ceil($amount * 3_600_000 / -$rate) : null,
            ];
        }

        $levels = $this->levels($colonyId, false);
        $habit = Habitability::evaluate($this->content->speciesDef((string) $row['species_id']), $planet);
        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'coord' => $row['coord'],
            'empire_id' => (int) $row['empire_id'],
            'is_homeworld' => (int) $row['is_homeworld'] === 1,
            'founded_at' => (int) $row['founded_at'],
            'development_stage' => (int) $row['development_stage'],
            'development' => $this->development->describe(array_sum($this->levels($colonyId, false))),
            'orbital' => VisibleInfrastructure::fromLevels($this->content->technologies(), $this->technologyLevels((int) $row['empire_id'])),
            'server_time' => $nowMs,
            'resources' => $resources,
            'energy' => $rates['energy'],
            'buildings_production' => $rates['buildings'],
            'levels' => $levels,
            'fields' => ['used' => $this->rules->fieldsUsed($levels), 'total' => (int) $planet['fields']],
            'habitability' => $habit,
            'planet' => $planet,
            'towns' => $this->towns($row),
        ];
    }

    // ------------------------------------------------------------------ Namen

    /**
     * Namen aller möglichen Städte in Gründungsreihenfolge (0 = Hauptstadt). Wie viele davon schon
     * gegründet sind, folgt aus dem Entwicklungswert und wird erst bei der Darstellung entschieden.
     * @param array<string, mixed> $row
     * @return list<array{slot: int, name: string, custom: bool}>
     */
    public function towns(array $row): array
    {
        $own = $this->townNames((int) $row['id']);
        $out = [];
        foreach (TownNames::generate((int) $row['body_seed'], $this->content->speciesDef((string) $row['species_id'])['town_names']) as $slot => $name) {
            $out[] = ['slot' => $slot, 'name' => $own[$slot] ?? $name, 'custom' => isset($own[$slot])];
        }
        return $out;
    }

    /** @return array<int, string> vom Spieler vergebene Städtenamen */
    public function townNames(int $colonyId): array
    {
        return array_column($this->db->fetchAll('SELECT slot, name FROM colony_towns WHERE colony_id = ? ORDER BY slot', [$colonyId]), 'name', 'slot');
    }

    /** Benennt den besiedelten Planeten um; Besitz und Schutz bleiben unberührt. */
    public function rename(int $colonyId, string $name): string
    {
        $name = WorldService::text($name, 'name', 2, 40);
        $this->db->transaction(fn (Database $db) => $db->execute('UPDATE colonies SET name = ? WHERE id = ?', [$name, $colonyId]));
        return $name;
    }

    /** Benennt eine Stadt um; ein leerer Name stellt den erzeugten Namen wieder her. */
    public function renameTown(int $colonyId, int $slot, string $name): void
    {
        if ($slot < 0 || $slot >= TownNames::MAX) {
            throw new GameException('NOT_FOUND', 'Stadt nicht gefunden.', 404);
        }
        $reset = trim($name) === '';
        $name = $reset ? '' : WorldService::text($name, 'name', 2, 40);
        $this->db->transaction(fn (Database $db) => $reset
            ? $db->execute('DELETE FROM colony_towns WHERE colony_id = ? AND slot = ?', [$colonyId, $slot])
            : $db->execute('INSERT INTO colony_towns (colony_id, slot, name) VALUES (?, ?, ?) ON CONFLICT (colony_id, slot) DO UPDATE SET name = excluded.name', [$colonyId, $slot, $name]));
    }
}
