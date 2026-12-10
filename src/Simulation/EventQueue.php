<?php

declare(strict_types=1);

namespace Aeternis\Simulation;

use Aeternis\Infrastructure\Database\Database;

/** Persistente Ereigniswarteschlange. */
final class EventQueue
{
    public function __construct(private readonly Database $db)
    {
    }

    /** @param array<string, mixed> $payload */
    public function schedule(int $worldId, string $type, string $entityType, int $entityId, int $runAt, array $payload = [], int $priority = 100, int $version = 1, int $createdAt = 0): int
    {
        return $this->db->insert('scheduled_events', [
            'world_id' => $worldId,
            'event_type' => $type,
            'event_version' => $version,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'run_at' => $runAt,
            'priority' => $priority,
            'status' => 'pending',
            'payload_json' => json_encode($payload, JSON_THROW_ON_ERROR),
            'created_at' => $createdAt,
        ]);
    }

    public function cancel(int $eventId, int $at): void
    {
        $this->db->execute(
            "UPDATE scheduled_events SET status = 'cancelled', processed_at = ? WHERE id = ? AND status = 'pending'",
            [$at, $eventId],
        );
    }

    public function pendingCount(int $worldId, ?int $dueBy = null): int
    {
        if ($dueBy === null) {
            return (int) $this->db->fetchValue("SELECT COUNT(*) FROM scheduled_events WHERE world_id = ? AND status = 'pending'", [$worldId]);
        }
        return (int) $this->db->fetchValue(
            "SELECT COUNT(*) FROM scheduled_events WHERE world_id = ? AND status = 'pending' AND run_at <= ?",
            [$worldId, $dueBy],
        );
    }
}
