<?php

declare(strict_types=1);

namespace Aeternis\Buildings;

use Aeternis\Application\Notifier;
use Aeternis\Domain\Colony\ColonyService;
use Aeternis\Domain\Colony\Development;
use Aeternis\Domain\GameException;
use Aeternis\Economy\ResourceLedger;
use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\EventHandler;
use Aeternis\Simulation\EventQueue;

/**
 * Bauwarteschlange je Kolonie.
 *
 * Regeln (docs/GAME_DESIGN.md):
 *  - Kosten werden beim Einreihen vollständig gebucht (reserviert).
 *  - Aufträge laufen nacheinander; start_at = Ende des vorherigen Auftrags.
 *  - Bauzeit wird mit der HQ-Stufe zum Zeitpunkt des Einreihens berechnet.
 *  - Nur der letzte Auftrag der Warteschlange kann storniert werden (LIFO),
 *    damit Zielstufen und Startzeiten nachfolgender Aufträge konsistent bleiben.
 *  - Rückerstattung: 100 % für noch nicht begonnene, 75 % für laufende Aufträge.
 */
final class BuildQueueService implements EventHandler
{
    public const EVENT = 'building.complete';

    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly ColonyService $colonies,
        private readonly BuildingRules $rules,
        private readonly ResourceLedger $ledger,
        private readonly EventQueue $events,
        private readonly Notifier $notifier,
        private readonly Development $development,
    ) {
    }

    /** @return list<array<string, mixed>> */
    public function pending(int $colonyId): array
    {
        return array_map(static function (array $r): array {
            return [
                'id' => (int) $r['id'],
                'building_id' => $r['building_id'],
                'target_level' => (int) $r['target_level'],
                'start_at' => (int) $r['start_at'],
                'finish_at' => (int) $r['finish_at'],
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), json_decode((string) $r['cost_json'], true)),
            ];
        }, $this->db->fetchAll(
            "SELECT * FROM build_orders WHERE colony_id = ? AND status = 'pending' ORDER BY start_at, id",
            [$colonyId],
        ));
    }

    /**
     * Gebäudeübersicht inkl. nächster Stufe, Kosten, Bauzeit, Voraussetzungen und Wirkung.
     * @return list<array<string, mixed>>
     */
    public function catalogue(int $colonyId, int $nowMs): array
    {
        $row = $this->colonies->row($colonyId);
        $levels = $this->colonies->levels($colonyId, false);
        $pending = $this->pending($colonyId);
        $pendingCount = [];
        foreach ($pending as $p) {
            $pendingCount[$p['building_id']] = ($pendingCount[$p['building_id']] ?? 0) + 1;
        }
        $planet = $this->colonies->planet($row);
        $ctx = $this->colonies->context($row);
        $model = new \Aeternis\Economy\ProductionModel($this->content);
        $speciesId = (string) $row['species_id'];
        $hq = $levels['colony_hq'] ?? 0;
        $techs = array_keys($this->colonies->technologyLevels((int) $row['empire_id']));
        $buildBonus = $ctx->modifiers->sum('build_speed');
        $out = [];
        foreach ($this->content->buildings() as $id => $def) {
            $current = $levels[$id] ?? 0;
            $next = $current + ($pendingCount[$id] ?? 0) + 1;
            $unmet = $this->rules->unmetRequirements($id, $levels, $techs, $planet, $speciesId);
            // Wirkung der nächsten Stufe: Differenz der Nennwerte
            $effect = $this->effectPreview($model, $ctx, $id, $next);
            $out[] = [
                'id' => $id,
                'name' => $def['name'],
                'category' => $def['category'],
                'description' => $def['description'],
                'level' => $current,
                'queued' => $pendingCount[$id] ?? 0,
                'next_level' => $next,
                'max_level' => (int) $def['max_level'],
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), $this->rules->cost($id, $next)),
                'duration_ms' => $this->rules->durationMs($id, $next, $hq, (int) $row['world_speed'], $buildBonus),
                'unmet' => $unmet,
                'available' => $unmet === [] && $next <= (int) $def['max_level'],
                'effect' => $effect,
                'asset' => $def['asset'] ?? $id,
            ];
        }
        return $out;
    }

    /** @return array<string, mixed> */
    private function effectPreview(\Aeternis\Economy\ProductionModel $model, \Aeternis\Economy\ColonyContext $ctx, string $id, int $level): array
    {
        $def = $this->content->building($id);
        $prevScale = $model->levelScale($level - 1);
        $nextScale = $model->levelScale($level);
        $pf = $model->planetFactor($def['planet_factor'] ?? null, $ctx->planet);
        $mod = $ctx->modifiers->factor($def['modifier'] ?? null);
        $out = ['produces' => [], 'consumes' => [], 'energy' => 0.0, 'storage' => []];
        foreach ($def['produces'] ?? [] as $res => $base) {
            $out['produces'][$res] = round($base * ($nextScale - $prevScale) * $pf * $mod * $ctx->speed, 2);
        }
        foreach ($def['consumes'] ?? [] as $res => $base) {
            $out['consumes'][$res] = round($base * ($nextScale - $prevScale) * $ctx->speed, 2);
        }
        $e = (float) ($def['energy'] ?? 0);
        if ($e > 0) {
            $out['energy'] = round($e * ($nextScale - $prevScale) * $pf * $mod, 2);
        } elseif ($e < 0) {
            $out['energy'] = round($e * ($nextScale - $prevScale) * $ctx->modifiers->energyDemandFactor(), 2);
        }
        if (isset($def['storage'])) {
            $base = (array) $this->content->balance('storage_base');
            $f = (float) $this->content->balance('storage_factor');
            foreach (array_keys($def['storage']) as $class) {
                $out['storage'][$class] = round((float) $base[$class] * ($f ** $level - $f ** ($level - 1)));
            }
        }
        if ($id === 'colony_hq') {
            $out['build_speed'] = (float) $this->content->balance('hq_speedup_per_level');
        }
        if ($id === \Aeternis\Ships\ShipCatalog::SHIPYARD && $level > 1) {
            $out['ship_build_speed'] = (float) ((array) $this->content->balance('shipyard'))['speedup_per_level'];
        }
        return $out;
    }

    /** @return array<string, mixed> der neue Auftrag */
    public function enqueue(int $colonyId, string $buildingId, int $nowMs): array
    {
        if (!$this->content->hasBuilding($buildingId)) {
            throw new GameException('UNKNOWN_BUILDING', 'Unbekanntes Gebäude.', 422);
        }
        return $this->db->transaction(function () use ($colonyId, $buildingId, $nowMs): array {
            $row = $this->colonies->row($colonyId);
            $worldId = (int) $row['world_id'];
            $def = $this->content->building($buildingId);
            $levels = $this->colonies->levels($colonyId, false);
            $pending = $this->pending($colonyId);

            $max = (int) $this->content->balance('build_queue_max', 5);
            if (count($pending) >= $max) {
                throw new GameException('QUEUE_FULL', "Die Bauwarteschlange ist voll (maximal $max Aufträge).");
            }
            $queuedSame = count(array_filter($pending, static fn ($p) => $p['building_id'] === $buildingId));
            $target = ($levels[$buildingId] ?? 0) + $queuedSame + 1;
            if ($target > (int) $def['max_level']) {
                throw new GameException('MAX_LEVEL', 'Maximale Ausbaustufe erreicht.');
            }
            $planet = $this->colonies->planet($row);
            $techs = array_keys($this->colonies->technologyLevels((int) $row['empire_id']));
            $unmet = $this->rules->unmetRequirements($buildingId, $levels, $techs, $planet, (string) $row['species_id']);
            if ($unmet !== []) {
                throw new GameException('REQUIREMENTS_NOT_MET', 'Voraussetzungen nicht erfüllt.', 422, ['unmet' => $unmet]);
            }
            $fieldsUsed = $this->rules->fieldsUsed($levels);
            foreach ($pending as $p) {
                $fieldsUsed += (int) ($this->content->building($p['building_id'])['fields'] ?? 1);
            }
            if ($fieldsUsed + (int) ($def['fields'] ?? 1) > (int) $planet['fields']) {
                throw new GameException('NO_FIELDS', 'Keine freie Gebäudefläche mehr auf diesem Planeten.');
            }

            // Bestände bis jetzt fortschreiben, dann Kosten buchen
            $this->colonies->settle($colonyId, $nowMs);
            $cost = $this->rules->cost($buildingId, $target);

            $start = $nowMs;
            foreach ($pending as $p) {
                $start = max($start, $p['finish_at']);
            }
            $bonus = $this->colonies->context($row)->modifiers->sum('build_speed');
            $finish = $start + $this->rules->durationMs($buildingId, $target, $levels['colony_hq'] ?? 0, (int) $row['world_speed'], $bonus);

            $orderId = $this->db->insert('build_orders', [
                'world_id' => $worldId,
                'colony_id' => $colonyId,
                'building_id' => $buildingId,
                'target_level' => $target,
                'status' => 'pending',
                'start_at' => $start,
                'finish_at' => $finish,
                'cost_json' => json_encode($cost, JSON_THROW_ON_ERROR),
                'created_at' => $nowMs,
            ]);
            $this->ledger->debit($worldId, 'colony', $colonyId, $cost, 'build_order', 'build_order', $orderId, $nowMs);
            $eventId = $this->events->schedule($worldId, self::EVENT, 'build_order', $orderId, $finish, ['colony_id' => $colonyId], 100, 1, $nowMs);
            $this->db->execute('UPDATE build_orders SET event_id = ? WHERE id = ?', [$eventId, $orderId]);

            return [
                'id' => $orderId,
                'building_id' => $buildingId,
                'target_level' => $target,
                'start_at' => $start,
                'finish_at' => $finish,
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), $cost),
            ];
        });
    }

    /** @return array<string, mixed> */
    public function cancel(int $colonyId, int $orderId, int $nowMs): array
    {
        return $this->db->transaction(function () use ($colonyId, $orderId, $nowMs): array {
            $order = $this->db->fetchOne("SELECT * FROM build_orders WHERE id = ? AND colony_id = ? AND status = 'pending'", [$orderId, $colonyId]);
            if ($order === null) {
                throw new GameException('NOT_FOUND', 'Bauauftrag nicht gefunden oder bereits abgeschlossen.', 404);
            }
            $last = $this->db->fetchValue("SELECT id FROM build_orders WHERE colony_id = ? AND status = 'pending' ORDER BY start_at DESC, id DESC LIMIT 1", [$colonyId]);
            if ((int) $last !== $orderId) {
                throw new GameException('CANCEL_ORDER', 'Nur der letzte Auftrag der Warteschlange kann storniert werden.');
            }
            if ((int) $order['finish_at'] <= $nowMs) {
                throw new GameException('ALREADY_DONE', 'Der Auftrag ist bereits abgeschlossen.', 409);
            }
            $this->colonies->settle($colonyId, $nowMs);
            $inProgress = (int) $order['start_at'] <= $nowMs;
            $fraction = (float) $this->content->balance($inProgress ? 'refund_in_progress' : 'refund_queued', 1.0);
            $refund = [];
            foreach (json_decode((string) $order['cost_json'], true) as $res => $amount) {
                $refund[$res] = (int) floor((int) $amount * $fraction);
            }
            $this->db->execute("UPDATE build_orders SET status = 'cancelled', completed_at = ? WHERE id = ?", [$nowMs, $orderId]);
            if ($order['event_id'] !== null) {
                $this->events->cancel((int) $order['event_id'], $nowMs);
            }
            $this->ledger->credit((int) $order['world_id'], 'colony', $colonyId, $refund, 'build_refund', 'build_order', $orderId, $nowMs);
            return ['id' => $orderId, 'refund' => array_map(static fn (int $v) => Units::toUnits($v), $refund), 'in_progress' => $inProgress];
        });
    }

    /** Ereignis: Bauauftrag abgeschlossen. */
    public function handle(array $event): array
    {
        $orderId = (int) $event['entity_id'];
        $order = $this->db->fetchOne('SELECT * FROM build_orders WHERE id = ?', [$orderId]);
        if ($order === null || $order['status'] !== 'pending') {
            return ['skipped' => true];
        }
        $colonyId = (int) $order['colony_id'];
        $at = (int) $event['run_at'];
        // Erst mit den alten Stufen bis zum Fertigstellungszeitpunkt abrechnen …
        $this->colonies->settle($colonyId, $at);
        // … dann die neue Stufe aktivieren.
        $this->db->execute(
            'INSERT INTO building_instances (colony_id, building_id, level, enabled) VALUES (?, ?, ?, 1)
             ON CONFLICT (colony_id, building_id) DO UPDATE SET level = MAX(level, excluded.level)',
            [$colonyId, $order['building_id'], (int) $order['target_level']],
        );
        $this->db->execute("UPDATE build_orders SET status = 'completed', completed_at = ? WHERE id = ?", [$at, $orderId]);

        $previousStage = (int) $this->db->fetchValue('SELECT development_stage FROM colonies WHERE id = ?', [$colonyId]);
        $levels = $this->colonies->levels($colonyId, false);
        $stage = $this->development->stage(array_sum($levels));
        $this->db->execute('UPDATE colonies SET development_stage = ? WHERE id = ?', [$stage, $colonyId]);

        $row = $this->colonies->row($colonyId);
        if ($stage > $previousStage) {
            $this->notifier->notify(
                (int) $row['world_id'],
                (int) $row['empire_id'],
                'colony',
                sprintf('%s wächst: %s', $row['name'], $this->development->name($stage)),
                sprintf('Entwicklungsstufe %d erreicht. Neue Siedlungen entstehen, die Städte leuchten heller.', $stage),
                $at,
                ['colony_id' => $colonyId, 'stage' => $stage],
            );
        }
        $name = $this->content->building((string) $order['building_id'])['name'];
        $this->notifier->notify(
            (int) $row['world_id'],
            (int) $row['empire_id'],
            'construction',
            sprintf('%s Stufe %d fertiggestellt', $name, (int) $order['target_level']),
            sprintf('Kolonie %s (%s)', $row['name'], $row['coord']),
            $at,
            ['colony_id' => $colonyId, 'building_id' => $order['building_id'], 'level' => (int) $order['target_level']],
        );
        return ['colony_id' => $colonyId, 'building_id' => $order['building_id'], 'level' => (int) $order['target_level']];
    }
}
