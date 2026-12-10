<?php

declare(strict_types=1);

namespace Aeternis\Ships;

use Aeternis\Application\Notifier;
use Aeternis\Domain\Colony\ColonyService;
use Aeternis\Domain\GameException;
use Aeternis\Economy\ResourceLedger;
use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\EventHandler;
use Aeternis\Simulation\EventQueue;

/**
 * Orbitalwerft: Schiffbau je Kolonie (Spezifikation Abschnitt 16, docs/SHIPS.md).
 *
 *  - Aufträge laufen je Kolonie nacheinander; ein Auftrag umfasst 1 … max_quantity Schiffe eines Typs.
 *  - Kosten aller Schiffe werden beim Einreihen gebucht. Die Schiffe werden einzeln fertig
 *    (Schiff k zum Zeitpunkt start_at + k × unit_ms) und kommen in den Hangar der Kolonie.
 *  - Je Auftrag ist immer nur das Ereignis des nächsten Schiffs geplant; der Handler plant das folgende.
 *  - Nur der letzte Auftrag ist stornierbar. Bereits fertige Schiffe bleiben, das begonnene Schiff
 *    wird zu refund_in_progress erstattet, noch nicht begonnene vollständig.
 *  - Bauzeit und Kosten werden beim Einreihen festgeschrieben (Werftstufe, Boni zu diesem Zeitpunkt).
 */
final class ShipyardService implements EventHandler
{
    public const EVENT = 'ship.complete';

    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly ColonyService $colonies,
        private readonly ResourceLedger $ledger,
        private readonly EventQueue $events,
        private readonly Notifier $notifier,
    ) {
    }

    // ------------------------------------------------------------------ Regeln

    /** @return array<string, int> Kosten je Schiff in Milli-Einheiten */
    public function unitCost(string $shipId, float $costFactor = 1.0): array
    {
        $out = [];
        foreach ($this->content->ship($shipId)['cost'] as $res => $base) {
            $out[$res] = Units::toMilli(max(1, round((float) $base * $costFactor)));
        }
        return $out;
    }

    public function unitMs(string $shipId, int $shipyardLevel, float $speedBonus, int $worldSpeed): int
    {
        $cfg = (array) $this->content->balance('shipyard');
        $yard = 1.0 + (float) ($cfg['speedup_per_level'] ?? 0.15) * max(0, $shipyardLevel - 1);
        $seconds = (float) $this->content->ship($shipId)['time'] / $yard / (1.0 + max(-0.9, $speedBonus)) / max(1, $worldSpeed);
        return max(1000, (int) round($seconds * 1000));
    }

    /**
     * @param array<string, int> $techLevels erforschte Technologiestufen des Imperiums
     * @return list<array{code:string, message:string}>
     */
    public function unmet(string $shipId, array $techLevels, int $shipyardLevel): array
    {
        $def = $this->content->ship($shipId);
        $missing = [];
        if ($shipyardLevel < (int) $def['shipyard_level']) {
            $missing[] = ['code' => 'REQUIRES_SHIPYARD', 'message' => sprintf('%s Stufe %d erforderlich', $this->content->building(ShipCatalog::SHIPYARD)['name'], (int) $def['shipyard_level'])];
        }
        foreach ((array) ($def['requires']['technologies'] ?? []) as $tech => $lvl) {
            if (($techLevels[$tech] ?? 0) < (int) $lvl) {
                $t = $this->content->technology((string) $tech);
                $missing[] = ['code' => 'REQUIRES_TECHNOLOGY', 'message' => (int) $t['max_level'] > 1
                    ? sprintf('Forschung „%s“ Stufe %d erforderlich', $t['name'], $lvl)
                    : sprintf('Forschung „%s“ erforderlich', $t['name'])];
            }
        }
        return $missing;
    }

    // ------------------------------------------------------------------ Lesen

    /** @return array<string, int> Schiffe im Hangar je Typ */
    public function hangar(int $colonyId): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT ship_id, count FROM ship_inventories WHERE colony_id = ? AND count > 0 ORDER BY ship_id', [$colonyId]) as $r) {
            $out[(string) $r['ship_id']] = (int) $r['count'];
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    public function pending(int $colonyId): array
    {
        return array_map(fn (array $r): array => [
            'id' => (int) $r['id'],
            'ship_id' => $r['ship_id'],
            'name' => $this->content->ship((string) $r['ship_id'])['name'],
            'quantity' => (int) $r['quantity'],
            'delivered' => (int) $r['delivered'],
            'unit_ms' => (int) $r['unit_ms'],
            'start_at' => (int) $r['start_at'],
            'finish_at' => (int) $r['finish_at'],
            'unit_cost' => array_map(static fn (int $v) => Units::toUnits($v), json_decode((string) $r['unit_cost_json'], true)),
        ], $this->db->fetchAll("SELECT * FROM ship_build_orders WHERE colony_id = ? AND status = 'pending' ORDER BY start_at, id", [$colonyId]));
    }

    /**
     * Werftübersicht einer Kolonie: Schiffstypen mit Kosten, Bauzeit, Kennwerten und Voraussetzungen,
     * Warteschlange und Hangar.
     * @return array<string, mixed>
     */
    public function overview(int $colonyId): array
    {
        $row = $this->colonies->row($colonyId);
        $yard = $this->colonies->levels($colonyId, false)[ShipCatalog::SHIPYARD] ?? 0;
        $techLevels = $this->colonies->technologyLevels((int) $row['empire_id']);
        $mods = $this->colonies->context($row)->modifiers;
        $costFactor = $mods->factor('ship_cost');
        $speedBonus = $mods->sum('ship_build_speed');
        $pending = $this->pending($colonyId);
        $hangar = $this->hangar($colonyId);
        $queued = [];
        foreach ($pending as $p) {
            $queued[$p['ship_id']] = ($queued[$p['ship_id']] ?? 0) + $p['quantity'] - $p['delivered'];
        }
        $ships = [];
        foreach ($this->content->ships() as $id => $def) {
            $unmet = $this->unmet($id, $techLevels, $yard);
            $ships[] = [
                'id' => $id,
                'name' => $def['name'],
                'class' => $def['class'],
                'role' => $def['role'],
                'description' => $def['description'],
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), $this->unitCost($id, $costFactor)),
                'duration_ms' => $this->unitMs($id, max(1, $yard), $speedBonus, (int) $row['world_speed']),
                'stats' => $def['stats'],
                'shipyard_level' => (int) $def['shipyard_level'],
                'requires' => $def['requires'],
                'unmet' => $unmet,
                'available' => $unmet === [],
                'in_hangar' => $hangar[$id] ?? 0,
                'queued' => $queued[$id] ?? 0,
                'visual' => $def['visual'],
            ];
        }
        $cfg = (array) $this->content->balance('shipyard');
        return [
            'shipyard_level' => $yard,
            'ships' => $ships,
            'queue' => $pending,
            'queue_max' => (int) ($cfg['queue_max'] ?? 5),
            'max_quantity' => (int) ($cfg['max_quantity'] ?? 50),
            'hangar' => $hangar,
            'modifiers' => ['ship_cost' => round($costFactor - 1.0, 4), 'ship_build_speed' => round($speedBonus, 4)],
        ];
    }

    // ------------------------------------------------------------------ Schreiben

    /** @return array<string, mixed> der neue Auftrag */
    public function enqueue(int $colonyId, string $shipId, int $quantity, int $nowMs): array
    {
        if (!$this->content->hasShip($shipId)) {
            throw new GameException('UNKNOWN_SHIP', 'Unbekannter Schiffstyp.', 422);
        }
        $cfg = (array) $this->content->balance('shipyard');
        $maxQty = (int) ($cfg['max_quantity'] ?? 50);
        if ($quantity < 1 || $quantity > $maxQty) {
            throw new GameException('INVALID_QUANTITY', "Anzahl muss zwischen 1 und $maxQty liegen.", 422);
        }
        return $this->db->transaction(function () use ($colonyId, $shipId, $quantity, $nowMs, $cfg): array {
            $row = $this->colonies->row($colonyId);
            $yard = $this->colonies->levels($colonyId, false)[ShipCatalog::SHIPYARD] ?? 0;
            if ($yard < 1) {
                throw new GameException('NO_SHIPYARD', 'In dieser Kolonie gibt es keine Orbitalwerft.', 422);
            }
            $unmet = $this->unmet($shipId, $this->colonies->technologyLevels((int) $row['empire_id']), $yard);
            if ($unmet !== []) {
                throw new GameException('REQUIREMENTS_NOT_MET', 'Voraussetzungen nicht erfüllt.', 422, ['unmet' => $unmet]);
            }
            $pending = $this->pending($colonyId);
            $max = (int) ($cfg['queue_max'] ?? 5);
            if (count($pending) >= $max) {
                throw new GameException('QUEUE_FULL', "Die Werftwarteschlange ist voll (maximal $max Aufträge).");
            }

            // Bestände bis jetzt fortschreiben, dann Kosten aller Schiffe buchen
            $this->colonies->settle($colonyId, $nowMs);
            $mods = $this->colonies->context($row)->modifiers;
            $unitCost = $this->unitCost($shipId, $mods->factor('ship_cost'));
            $total = array_map(static fn (int $v) => $v * $quantity, $unitCost);
            $unitMs = $this->unitMs($shipId, $yard, $mods->sum('ship_build_speed'), (int) $row['world_speed']);

            $start = $nowMs;
            foreach ($pending as $p) {
                $start = max($start, $p['finish_at']);
            }
            $worldId = (int) $row['world_id'];
            $orderId = $this->db->insert('ship_build_orders', [
                'world_id' => $worldId,
                'colony_id' => $colonyId,
                'ship_id' => $shipId,
                'quantity' => $quantity,
                'delivered' => 0,
                'unit_ms' => $unitMs,
                'unit_cost_json' => json_encode($unitCost, JSON_THROW_ON_ERROR),
                'status' => 'pending',
                'start_at' => $start,
                'finish_at' => $start + $quantity * $unitMs,
                'created_at' => $nowMs,
            ]);
            $this->ledger->debit($worldId, 'colony', $colonyId, $total, 'ship_order', 'ship_build_order', $orderId, $nowMs);
            $eventId = $this->events->schedule($worldId, self::EVENT, 'ship_build_order', $orderId, $start + $unitMs, ['colony_id' => $colonyId], 100, 1, $nowMs);
            $this->db->execute('UPDATE ship_build_orders SET event_id = ? WHERE id = ?', [$eventId, $orderId]);

            return [
                'id' => $orderId,
                'ship_id' => $shipId,
                'quantity' => $quantity,
                'unit_ms' => $unitMs,
                'start_at' => $start,
                'finish_at' => $start + $quantity * $unitMs,
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), $total),
            ];
        });
    }

    /** @return array<string, mixed> */
    public function cancel(int $colonyId, int $orderId, int $nowMs): array
    {
        return $this->db->transaction(function () use ($colonyId, $orderId, $nowMs): array {
            $order = $this->db->fetchOne("SELECT * FROM ship_build_orders WHERE id = ? AND colony_id = ? AND status = 'pending'", [$orderId, $colonyId]);
            if ($order === null) {
                throw new GameException('NOT_FOUND', 'Werftauftrag nicht gefunden oder bereits abgeschlossen.', 404);
            }
            $last = $this->db->fetchValue("SELECT id FROM ship_build_orders WHERE colony_id = ? AND status = 'pending' ORDER BY start_at DESC, id DESC LIMIT 1", [$colonyId]);
            if ((int) $last !== $orderId) {
                throw new GameException('CANCEL_ORDER', 'Nur der letzte Auftrag der Warteschlange kann storniert werden.');
            }
            if ((int) $order['finish_at'] <= $nowMs) {
                throw new GameException('ALREADY_DONE', 'Der Auftrag ist bereits abgeschlossen.', 409);
            }
            // Bis jetzt fällige Schiffe zuerst ausliefern – sie gehören dem Spieler bereits.
            $delivered = $this->deliver($order, $nowMs);
            $quantity = (int) $order['quantity'];
            $start = (int) $order['start_at'];
            $unitMs = (int) $order['unit_ms'];
            $inProgress = $start + $delivered * $unitMs <= $nowMs;  // das nächste Schiff ist begonnen
            $untouched = $quantity - $delivered - ($inProgress ? 1 : 0);
            $partial = (float) $this->content->balance('refund_in_progress', 0.75);
            $full = (float) $this->content->balance('refund_queued', 1.0);
            $refund = [];
            foreach (json_decode((string) $order['unit_cost_json'], true) as $res => $amount) {
                $refund[$res] = (int) floor((int) $amount * $untouched * $full) + ($inProgress ? (int) floor((int) $amount * $partial) : 0);
            }
            $this->db->execute("UPDATE ship_build_orders SET status = 'cancelled', completed_at = ? WHERE id = ?", [$nowMs, $orderId]);
            if ($order['event_id'] !== null) {
                $this->events->cancel((int) $order['event_id'], $nowMs);
            }
            $this->colonies->settle($colonyId, $nowMs);
            $this->ledger->credit((int) $order['world_id'], 'colony', $colonyId, $refund, 'ship_refund', 'ship_build_order', $orderId, $nowMs);
            return [
                'id' => $orderId,
                'delivered' => $delivered,
                'cancelled' => $quantity - $delivered,
                'in_progress' => $inProgress,
                'refund' => array_map(static fn (int $v) => Units::toUnits($v), $refund),
            ];
        });
    }

    /**
     * Liefert alle bis $at fertigen Schiffe eines Auftrags in den Hangar (idempotent).
     * @param array<string, mixed> $order
     * @return int Anzahl ausgelieferter Schiffe insgesamt
     */
    private function deliver(array $order, int $at): int
    {
        $quantity = (int) $order['quantity'];
        $already = (int) $order['delivered'];
        $elapsed = $at - (int) $order['start_at'];
        $due = $elapsed <= 0 ? 0 : min($quantity, intdiv($elapsed, (int) $order['unit_ms']));
        if ($due <= $already) {
            return $already;
        }
        $this->db->execute(
            'INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, ?, ?)
             ON CONFLICT (colony_id, ship_id) DO UPDATE SET count = count + excluded.count',
            [(int) $order['colony_id'], $order['ship_id'], $due - $already],
        );
        $this->db->execute('UPDATE ship_build_orders SET delivered = ? WHERE id = ?', [$due, (int) $order['id']]);
        return $due;
    }

    /** Ereignis: das nächste Schiff eines Werftauftrags ist fertig. */
    public function handle(array $event): array
    {
        $orderId = (int) $event['entity_id'];
        $order = $this->db->fetchOne('SELECT * FROM ship_build_orders WHERE id = ?', [$orderId]);
        if ($order === null || $order['status'] !== 'pending') {
            return ['skipped' => true];
        }
        $at = (int) $event['run_at'];
        $delivered = $this->deliver($order, $at);
        $quantity = (int) $order['quantity'];
        $colonyId = (int) $order['colony_id'];
        if ($delivered < $quantity) {
            $next = (int) $order['start_at'] + ($delivered + 1) * (int) $order['unit_ms'];
            $eventId = $this->events->schedule((int) $order['world_id'], self::EVENT, 'ship_build_order', $orderId, $next, ['colony_id' => $colonyId], 100, 1, $at);
            $this->db->execute('UPDATE ship_build_orders SET event_id = ? WHERE id = ?', [$eventId, $orderId]);
            return ['order_id' => $orderId, 'delivered' => $delivered, 'next_at' => $next];
        }
        $this->db->execute("UPDATE ship_build_orders SET status = 'completed', completed_at = ? WHERE id = ?", [$at, $orderId]);
        $row = $this->colonies->row($colonyId);
        $name = $this->content->ship((string) $order['ship_id'])['name'];
        $this->notifier->notify(
            (int) $row['world_id'],
            (int) $row['empire_id'],
            'shipbuilding',
            $quantity > 1 ? sprintf('%d× %s fertiggestellt', $quantity, $name) : sprintf('%s fertiggestellt', $name),
            sprintf('Kolonie %s (%s) – im Hangar bereit.', $row['name'], $row['coord']),
            $at,
            ['colony_id' => $colonyId, 'ship_id' => $order['ship_id'], 'quantity' => $quantity],
        );
        return ['order_id' => $orderId, 'delivered' => $delivered, 'completed' => true];
    }
}
