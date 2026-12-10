<?php

declare(strict_types=1);

namespace Aeternis\Simulation;

use Aeternis\Infrastructure\Database\Database;
use Throwable;

/**
 * Verarbeitet fällige Ereignisse deterministisch (run_at, priority, id).
 *
 * - Jedes Ereignis läuft in einer eigenen kurzen IMMEDIATE-Transaktion.
 * - Idempotenz: Status wird innerhalb der Transaktion erneut geprüft; processed_events
 *   besitzt event_id als Primärschlüssel → eine Doppelverarbeitung schlägt fehl.
 * - Begrenzte Pakete: höchstens $limit Ereignisse je Aufruf; der Rest wird beim
 *   nächsten Aufruf fortgesetzt (fortsetzbare Offline-Simulation).
 * - Fehlerhafte Ereignisse werden nach 3 Versuchen als failed markiert, damit eine
 *   Welt nicht dauerhaft blockiert.
 */
final class EventProcessor
{
    /** @var array<string, EventHandler> */
    private array $handlers = [];

    public function __construct(
        private readonly Database $db,
        private readonly GameClock $clock,
    ) {
    }

    public function register(string $type, EventHandler $handler): void
    {
        $this->handlers[$type] = $handler;
    }

    /**
     * Verarbeitet fällige Ereignisse einer Welt (oder aller Welten bei $worldId = null).
     * @return array{processed:int, failed:int, remaining:int}
     */
    public function processDue(?int $worldId = null, int $limit = 200): array
    {
        $processed = 0;
        $failed = 0;
        $realNow = $this->clock->realNowMs();
        $params = [$realNow];
        $sql = "SELECT e.id FROM scheduled_events e JOIN worlds w ON w.id = e.world_id
                 WHERE e.status = 'pending' AND e.run_at <= ? + w.time_offset_ms";
        if ($worldId !== null) {
            $sql .= ' AND e.world_id = ?';
            $params[] = $worldId;
        }
        // Immer das jeweils nächste fällige Ereignis holen: Handler dürfen Folgeereignisse planen
        // (z. B. das nächste Schiff eines Werftauftrags), die so in derselben Runde und in
        // strenger Zeitreihenfolge verarbeitet werden. Fehlgeschlagene Ereignisse werden in
        // diesem Aufruf nicht erneut versucht.
        $skip = [];
        for ($n = 0; $n < $limit; $n++) {
            $q = $sql . ($skip !== [] ? ' AND e.id NOT IN (' . implode(',', $skip) . ')' : '') . ' ORDER BY e.run_at, e.priority, e.id LIMIT 1';
            $id = $this->db->fetchValue($q, $params);
            if ($id === null || $id === false) {
                break;
            }
            $id = (int) $id;
            try {
                if ($this->processOne($id)) {
                    $processed++;
                }
            } catch (Throwable $e) {
                $failed++;
                $skip[] = $id;
                $this->recordFailure($id, $e);
            }
        }

        $remainingSql = "SELECT COUNT(*) FROM scheduled_events e JOIN worlds w ON w.id = e.world_id
                          WHERE e.status = 'pending' AND e.run_at <= ? + w.time_offset_ms"
            . ($worldId !== null ? ' AND e.world_id = ?' : '');
        $remaining = (int) $this->db->fetchValue($remainingSql, $params);
        return ['processed' => $processed, 'failed' => $failed, 'remaining' => $remaining];
    }

    /** @return bool true, wenn das Ereignis in diesem Aufruf verarbeitet wurde */
    public function processOne(int $eventId): bool
    {
        return $this->db->transaction(function (Database $db) use ($eventId): bool {
            $event = $db->fetchOne("SELECT * FROM scheduled_events WHERE id = ? AND status = 'pending'", [$eventId]);
            if ($event === null) {
                return false; // bereits verarbeitet oder storniert
            }
            $handler = $this->handlers[$event['event_type']] ?? null;
            if ($handler === null) {
                throw new \RuntimeException('Kein Handler für Ereignistyp ' . $event['event_type']);
            }
            $event['payload'] = json_decode((string) $event['payload_json'], true, 512, JSON_THROW_ON_ERROR);
            $result = $handler->handle($event);
            $now = $this->clock->realNowMs();
            $db->insert('processed_events', [
                'event_id' => $eventId,
                'world_id' => (int) $event['world_id'],
                'processed_at' => $now,
                'result_json' => json_encode($result, JSON_THROW_ON_ERROR),
            ]);
            $db->execute("UPDATE scheduled_events SET status = 'done', processed_at = ?, attempts = attempts + 1 WHERE id = ?", [$now, $eventId]);
            $db->execute(
                'INSERT INTO simulation_state (world_id, last_processed_at, events_processed, updated_at) VALUES (?, ?, 1, ?)
                 ON CONFLICT (world_id) DO UPDATE SET last_processed_at = MAX(last_processed_at, excluded.last_processed_at),
                        events_processed = events_processed + 1, updated_at = excluded.updated_at',
                [(int) $event['world_id'], (int) $event['run_at'], gmdate('c')],
            );
            return true;
        });
    }

    private function recordFailure(int $eventId, Throwable $e): void
    {
        try {
            $this->db->transaction(function (Database $db) use ($eventId, $e): void {
                $db->execute(
                    "UPDATE scheduled_events
                        SET attempts = attempts + 1,
                            last_error = ?,
                            status = CASE WHEN attempts + 1 >= 3 THEN 'failed' ELSE status END
                      WHERE id = ? AND status = 'pending'",
                    [mb_substr(get_class($e) . ': ' . $e->getMessage(), 0, 1000), $eventId],
                );
            });
        } catch (Throwable) {
            // Fehlerprotokollierung darf die Verarbeitung nicht abbrechen.
        }
        error_log(sprintf('[aeternis] Ereignis %d fehlgeschlagen: %s', $eventId, $e->getMessage()));
    }
}
