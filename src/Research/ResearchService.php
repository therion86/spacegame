<?php

declare(strict_types=1);

namespace Aeternis\Research;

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
 * Imperiumsweite Forschung (Spezifikation Abschnitt 15, docs/RESEARCH.md).
 *
 *  - Eine Warteschlange je Imperium; Aufträge laufen nacheinander (wie Bauaufträge).
 *  - Forschungspunkte werden aus allen Kolonien gebucht (größter Vorrat zuerst),
 *    übrige Kosten aus der auftraggebenden Kolonie.
 *  - Dauer sinkt mit der Summe aller Forschungslaborstufen des Imperiums.
 *  - Bei Abschluss werden zuerst alle Kolonien bis zum Abschlusszeitpunkt mit den alten
 *    Boni abgerechnet, dann gilt die neue Stufe – die Offline-Rechnung bleibt exakt.
 *  - Nur der letzte Auftrag ist stornierbar; Erstattung wie bei Bauaufträgen, an die Herkunft.
 */
final class ResearchService implements EventHandler
{
    public const EVENT = 'research.complete';
    private const RP = 'research_points';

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

    /** @return array<string, int> Kosten in Milli-Einheiten */
    public function cost(string $techId, int $level): array
    {
        $def = $this->content->technology($techId);
        $f = (float) $def['cost_factor'] ** max(0, $level - 1);
        $out = [];
        foreach ($def['cost'] as $res => $base) {
            $out[$res] = Units::toMilli(round($base * $f));
        }
        return $out;
    }

    public function durationMs(string $techId, int $level, int $labLevels, int $speed): int
    {
        $def = $this->content->technology($techId);
        $cfg = (array) $this->content->balance('research');
        $speedup = 1.0 + (float) ($cfg['lab_speedup'] ?? 0.1) * max(0, $labLevels);
        $seconds = (float) $def['time'] * (float) $def['time_factor'] ** max(0, $level - 1) / $speedup / max(1, $speed);
        return max(1000, (int) round($seconds * 1000));
    }

    /**
     * @param array<string, int> $techLevels erreichte (inkl. eingereihter) Technologiestufen
     * @param array<string, int> $buildingLevels höchste Gebäudestufe je Gebäude im Imperium
     * @return list<array{code:string, message:string}>
     */
    public function unmet(string $techId, array $techLevels, array $buildingLevels): array
    {
        $def = $this->content->technology($techId);
        $missing = [];
        foreach ((array) ($def['requires']['technologies'] ?? []) as $req => $lvl) {
            if (($techLevels[$req] ?? 0) < (int) $lvl) {
                $missing[] = ['code' => 'REQUIRES_TECHNOLOGY', 'message' => sprintf('%s Stufe %d erforderlich', $this->content->technology((string) $req)['name'], $lvl)];
            }
        }
        foreach ((array) ($def['requires']['buildings'] ?? []) as $req => $lvl) {
            if (($buildingLevels[$req] ?? 0) < (int) $lvl) {
                $missing[] = ['code' => 'REQUIRES_BUILDING', 'message' => sprintf('%s Stufe %d (in einer Kolonie) erforderlich', $this->content->building((string) $req)['name'], $lvl)];
            }
        }
        return $missing;
    }

    // ------------------------------------------------------------------ Lesen

    /** @return list<int> */
    private function colonyIds(int $empireId): array
    {
        return array_map('intval', array_column($this->db->fetchAll('SELECT id FROM colonies WHERE empire_id = ? ORDER BY id', [$empireId]), 'id'));
    }

    /** @return array<string, int> höchste Stufe je Gebäude über alle Kolonien */
    private function buildingLevels(int $empireId): array
    {
        $out = [];
        foreach ($this->db->fetchAll(
            'SELECT bi.building_id, MAX(bi.level) AS lvl FROM building_instances bi JOIN colonies c ON c.id = bi.colony_id WHERE c.empire_id = ? GROUP BY bi.building_id',
            [$empireId],
        ) as $r) {
            $out[(string) $r['building_id']] = (int) $r['lvl'];
        }
        return $out;
    }

    private function labLevels(int $empireId): int
    {
        return (int) $this->db->fetchValue(
            "SELECT COALESCE(SUM(bi.level), 0) FROM building_instances bi JOIN colonies c ON c.id = bi.colony_id WHERE c.empire_id = ? AND bi.building_id = 'research_lab'",
            [$empireId],
        );
    }

    /** @return list<array<string, mixed>> */
    public function pending(int $empireId): array
    {
        return array_map(fn (array $r): array => [
            'id' => (int) $r['id'],
            'technology_id' => $r['technology_id'],
            'name' => $this->content->technology((string) $r['technology_id'])['name'],
            'target_level' => (int) $r['target_level'],
            'colony_id' => $r['colony_id'] === null ? null : (int) $r['colony_id'],
            'start_at' => (int) $r['start_at'],
            'finish_at' => (int) $r['finish_at'],
            'cost' => array_map(static fn (int $v) => Units::toUnits($v), json_decode((string) $r['cost_json'], true)),
        ], $this->db->fetchAll("SELECT * FROM research_orders WHERE empire_id = ? AND status = 'pending' ORDER BY start_at, id", [$empireId]));
    }

    /**
     * Technologiebaum mit Stand, Kosten, Dauer, Voraussetzungen und Wirkung der nächsten Stufe.
     * @return array<string, mixed>
     */
    public function overview(int $empireId, int $worldSpeed, int $nowMs): array
    {
        $levels = $this->colonies->technologyLevels($empireId);
        $pending = $this->pending($empireId);
        $planned = $levels;
        $queued = [];
        foreach ($pending as $p) {
            $planned[$p['technology_id']] = max($planned[$p['technology_id']] ?? 0, $p['target_level']);
            $queued[$p['technology_id']] = ($queued[$p['technology_id']] ?? 0) + 1;
        }
        $buildings = $this->buildingLevels($empireId);
        $labs = $this->labLevels($empireId);
        $unlocks = [];
        foreach ($this->content->buildings() as $bid => $b) {
            foreach ((array) ($b['requires']['technologies'] ?? []) as $tech) {
                $unlocks[$tech][] = ['type' => 'building', 'id' => $bid, 'name' => $b['name']];
            }
        }
        // Schiffe erscheinen bei der verlangten Technologie in der spätesten Spalte des Baums
        foreach ($this->content->ships() as $sid => $s) {
            $tech = $this->unlockingTechnology($s);
            if ($tech !== null) {
                $unlocks[$tech][] = ['type' => 'ship', 'id' => $sid, 'name' => $s['name']];
            }
        }
        $techs = [];
        foreach ($this->content->technologies() as $id => $def) {
            $next = ($planned[$id] ?? 0) + 1;
            $max = (int) $def['max_level'];
            $unmet = $this->unmet($id, $planned, $buildings);
            $techs[] = [
                'id' => $id,
                'name' => $def['name'],
                'area' => $def['area'],
                'tier' => (int) $def['tier'],
                'description' => $def['description'],
                'level' => $levels[$id] ?? 0,
                'queued' => $queued[$id] ?? 0,
                'max_level' => $max,
                'next_level' => min($next, $max),
                'maxed' => $next > $max,
                'cost' => $next > $max ? [] : array_map(static fn (int $v) => Units::toUnits($v), $this->cost($id, $next)),
                'duration_ms' => $next > $max ? 0 : $this->durationMs($id, $next, $labs, $worldSpeed),
                'requires' => [
                    'technologies' => (array) ($def['requires']['technologies'] ?? []),
                    'buildings' => (array) ($def['requires']['buildings'] ?? []),
                ],
                'unmet' => $unmet,
                'available' => $unmet === [] && $next <= $max,
                'effects' => (array) ($def['effects']['modifiers'] ?? []),
                'unlocks' => $unlocks[$id] ?? [],
            ];
        }
        // Imperiumsweiter Forschungspunktevorrat
        $pool = 0;
        $rate = 0.0;
        foreach ($this->colonyIds($empireId) as $cid) {
            $p = $this->colonies->projection($cid, $nowMs);
            $pool += $p['stocks'][self::RP] ?? 0;
            $rate += (float) ($p['net'][self::RP] ?? 0);
        }
        return [
            'technologies' => $techs,
            'queue' => $pending,
            'queue_max' => (int) (((array) $this->content->balance('research'))['queue_max'] ?? 3),
            'research_points' => ['amount' => Units::toUnits($pool), 'rate_per_hour' => Units::toUnits((int) round($rate))],
            'lab_levels' => $labs,
            'modifiers' => $this->colonies->technologyModifiers($levels),
        ];
    }

    // ------------------------------------------------------------------ Schreiben

    /** @return array<string, mixed> der neue Auftrag */
    public function enqueue(int $empireId, int $colonyId, string $techId, int $nowMs): array
    {
        if (!$this->content->hasTechnology($techId)) {
            throw new GameException('UNKNOWN_TECHNOLOGY', 'Unbekannte Technologie.', 422);
        }
        return $this->db->transaction(function () use ($empireId, $colonyId, $techId, $nowMs): array {
            $row = $this->colonies->row($colonyId);
            if ((int) $row['empire_id'] !== $empireId) {
                throw new GameException('NOT_FOUND', 'Kolonie nicht gefunden.', 404);
            }
            $worldId = (int) $row['world_id'];
            $def = $this->content->technology($techId);
            $pending = $this->pending($empireId);
            $max = (int) (((array) $this->content->balance('research'))['queue_max'] ?? 3);
            if (count($pending) >= $max) {
                throw new GameException('QUEUE_FULL', "Die Forschungswarteschlange ist voll (maximal $max Projekte).");
            }
            $planned = $this->colonies->technologyLevels($empireId);
            foreach ($pending as $p) {
                $planned[$p['technology_id']] = max($planned[$p['technology_id']] ?? 0, $p['target_level']);
            }
            $target = ($planned[$techId] ?? 0) + 1;
            if ($target > (int) $def['max_level']) {
                throw new GameException('MAX_LEVEL', 'Diese Technologie ist bereits vollständig erforscht.');
            }
            $unmet = $this->unmet($techId, $planned, $this->buildingLevels($empireId));
            if ($unmet !== []) {
                throw new GameException('REQUIREMENTS_NOT_MET', 'Voraussetzungen nicht erfüllt.', 422, ['unmet' => $unmet]);
            }

            // Alle Kolonien bis jetzt fortschreiben (Forschungspunkte kommen aus dem ganzen Imperium)
            $colonyIds = $this->colonyIds($empireId);
            $stocks = [];
            foreach ($colonyIds as $cid) {
                $stocks[$cid] = $this->colonies->settle($cid, $nowMs);
            }
            $cost = $this->cost($techId, $target);

            // Buchungsplan: Material von der auftraggebenden Kolonie, Forschungspunkte imperiumsweit
            $debits = [];
            foreach ($cost as $res => $amount) {
                if ($res !== self::RP && $amount > 0) {
                    $debits[$colonyId][$res] = $amount;
                }
            }
            $needRp = $cost[self::RP] ?? 0;
            if ($needRp > 0) {
                $order = $colonyIds;
                usort($order, static fn (int $a, int $b) => ($stocks[$b][self::RP] ?? 0) <=> ($stocks[$a][self::RP] ?? 0) ?: $a <=> $b);
                $left = $needRp;
                foreach ($order as $cid) {
                    $take = min($left, $stocks[$cid][self::RP] ?? 0);
                    if ($take > 0) {
                        $debits[$cid][self::RP] = $take;
                        $left -= $take;
                    }
                    if ($left === 0) {
                        break;
                    }
                }
                if ($left > 0) {
                    throw new GameException('INSUFFICIENT_RESOURCES', 'Nicht genügend Forschungspunkte im Imperium.', 422, [
                        'missing' => [self::RP => Units::toUnits($left)],
                    ]);
                }
            }

            $start = $nowMs;
            foreach ($pending as $p) {
                $start = max($start, $p['finish_at']);
            }
            $finish = $start + $this->durationMs($techId, $target, $this->labLevels($empireId), (int) $row['world_speed']);
            $orderId = $this->db->insert('research_orders', [
                'world_id' => $worldId,
                'empire_id' => $empireId,
                'colony_id' => $colonyId,
                'technology_id' => $techId,
                'target_level' => $target,
                'status' => 'pending',
                'start_at' => $start,
                'finish_at' => $finish,
                'cost_json' => json_encode($cost, JSON_THROW_ON_ERROR),
                'debits_json' => json_encode((object) array_map(static fn ($d) => (object) $d, $debits), JSON_THROW_ON_ERROR),
                'created_at' => $nowMs,
            ]);
            // Eine Transaktion: Scheitert eine Buchung (z. B. fehlendes Material), wird alles zurückgerollt.
            ksort($debits);
            if (isset($debits[$colonyId])) {
                $this->ledger->debit($worldId, 'colony', $colonyId, $debits[$colonyId], 'research_order', 'research_order', $orderId, $nowMs);
            }
            foreach ($debits as $cid => $d) {
                if ($cid !== $colonyId) {
                    $this->ledger->debit($worldId, 'colony', $cid, $d, 'research_order', 'research_order', $orderId, $nowMs);
                }
            }
            $eventId = $this->events->schedule($worldId, self::EVENT, 'research_order', $orderId, $finish, ['empire_id' => $empireId], 100, 1, $nowMs);
            $this->db->execute('UPDATE research_orders SET event_id = ? WHERE id = ?', [$eventId, $orderId]);

            return [
                'id' => $orderId,
                'technology_id' => $techId,
                'target_level' => $target,
                'start_at' => $start,
                'finish_at' => $finish,
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), $cost),
            ];
        });
    }

    /** @return array<string, mixed> */
    public function cancel(int $empireId, int $orderId, int $nowMs): array
    {
        return $this->db->transaction(function () use ($empireId, $orderId, $nowMs): array {
            $order = $this->db->fetchOne("SELECT * FROM research_orders WHERE id = ? AND empire_id = ? AND status = 'pending'", [$orderId, $empireId]);
            if ($order === null) {
                throw new GameException('NOT_FOUND', 'Forschungsauftrag nicht gefunden oder bereits abgeschlossen.', 404);
            }
            $last = $this->db->fetchValue("SELECT id FROM research_orders WHERE empire_id = ? AND status = 'pending' ORDER BY start_at DESC, id DESC LIMIT 1", [$empireId]);
            if ((int) $last !== $orderId) {
                throw new GameException('CANCEL_ORDER', 'Nur das letzte Projekt der Warteschlange kann abgebrochen werden.');
            }
            if ((int) $order['finish_at'] <= $nowMs) {
                throw new GameException('ALREADY_DONE', 'Das Projekt ist bereits abgeschlossen.', 409);
            }
            $inProgress = (int) $order['start_at'] <= $nowMs;
            $fraction = (float) $this->content->balance($inProgress ? 'refund_in_progress' : 'refund_queued', 1.0);
            $this->db->execute("UPDATE research_orders SET status = 'cancelled', completed_at = ? WHERE id = ?", [$nowMs, $orderId]);
            if ($order['event_id'] !== null) {
                $this->events->cancel((int) $order['event_id'], $nowMs);
            }
            $refundTotal = [];
            $existing = array_flip($this->colonyIds($empireId));
            foreach ((array) json_decode((string) $order['debits_json'], true) as $cid => $amounts) {
                $cid = (int) $cid;
                if (!isset($existing[$cid])) {
                    continue; // Kolonie existiert nicht mehr – Erstattung verfällt
                }
                $refund = [];
                foreach ((array) $amounts as $res => $amount) {
                    $refund[$res] = (int) floor((int) $amount * $fraction);
                    $refundTotal[$res] = ($refundTotal[$res] ?? 0) + $refund[$res];
                }
                $this->colonies->settle($cid, $nowMs);
                $this->ledger->credit((int) $order['world_id'], 'colony', $cid, $refund, 'research_refund', 'research_order', $orderId, $nowMs);
            }
            return ['id' => $orderId, 'refund' => array_map(static fn (int $v) => Units::toUnits($v), $refundTotal), 'in_progress' => $inProgress];
        });
    }

    /** Ereignis: Forschungsprojekt abgeschlossen. */
    public function handle(array $event): array
    {
        $orderId = (int) $event['entity_id'];
        $order = $this->db->fetchOne('SELECT * FROM research_orders WHERE id = ?', [$orderId]);
        if ($order === null || $order['status'] !== 'pending') {
            return ['skipped' => true];
        }
        $empireId = (int) $order['empire_id'];
        $at = (int) $event['run_at'];
        // Erst alle Kolonien mit den alten Boni bis zum Abschluss abrechnen …
        foreach ($this->colonyIds($empireId) as $cid) {
            $this->colonies->settle($cid, $at);
        }
        // … dann die neue Stufe aktivieren.
        $this->db->execute(
            'INSERT INTO empire_technologies (empire_id, technology_id, level, researched_at) VALUES (?, ?, ?, ?)
             ON CONFLICT (empire_id, technology_id) DO UPDATE SET level = MAX(level, excluded.level), researched_at = excluded.researched_at',
            [$empireId, $order['technology_id'], (int) $order['target_level'], $at],
        );
        $this->db->execute("UPDATE research_orders SET status = 'completed', completed_at = ? WHERE id = ?", [$at, $orderId]);
        $def = $this->content->technology((string) $order['technology_id']);
        $this->notifier->notify(
            (int) $order['world_id'],
            $empireId,
            'research',
            (int) $def['max_level'] > 1 ? sprintf('%s Stufe %d erforscht', $def['name'], (int) $order['target_level']) : sprintf('%s erforscht', $def['name']),
            $this->unlockText((string) $order['technology_id']),
            $at,
            ['technology_id' => $order['technology_id'], 'level' => (int) $order['target_level']],
        );
        return ['technology_id' => $order['technology_id'], 'level' => (int) $order['target_level']];
    }

    /**
     * Technologie, mit der ein Schiffstyp freigeschaltet wird: die verlangte Technologie in der spätesten
     * Spalte des Baums (bei Gleichstand die zuerst genannte).
     * @param array<string, mixed> $ship
     */
    private function unlockingTechnology(array $ship): ?string
    {
        $best = null;
        $bestTier = -1;
        foreach (array_keys((array) ($ship['requires']['technologies'] ?? [])) as $tech) {
            $tier = (int) $this->content->technology((string) $tech)['tier'];
            if ($tier > $bestTier) {
                $best = (string) $tech;
                $bestTier = $tier;
            }
        }
        return $best;
    }

    private function unlockText(string $techId): string
    {
        $names = [];
        foreach ($this->content->buildings() as $b) {
            if (in_array($techId, (array) ($b['requires']['technologies'] ?? []), true)) {
                $names[] = $b['name'];
            }
        }
        foreach ($this->content->ships() as $s) {
            if ($this->unlockingTechnology($s) === $techId) {
                $names[] = $s['name'];
            }
        }
        return $names !== [] ? 'Freigeschaltet: ' . implode(', ', $names) . '.' : 'Die Boni gelten ab sofort in allen Kolonien.';
    }
}
