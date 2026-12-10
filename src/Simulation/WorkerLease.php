<?php

declare(strict_types=1);

namespace Aeternis\Simulation;

use Aeternis\Infrastructure\Database\Database;

/**
 * Lease-basierte Worker-Sperre: Es simuliert immer höchstens ein Worker dieselbe Welt
 * (bzw. hier: dieselbe Datenbank). Ein abgestürzter Worker verliert die Sperre nach Ablauf der TTL.
 */
final class WorkerLease
{
    public function __construct(
        private readonly Database $db,
        private readonly GameClock $clock,
    ) {
    }

    public function acquire(string $name, string $holder, int $ttlMs): bool
    {
        $now = $this->clock->realNowMs();
        return $this->db->transaction(function (Database $db) use ($name, $holder, $ttlMs, $now): bool {
            $db->execute(
                'INSERT OR IGNORE INTO worker_leases (name, holder, acquired_at, expires_at, heartbeat_at) VALUES (?, ?, ?, ?, ?)',
                [$name, $holder, $now, $now + $ttlMs, $now],
            );
            $n = $db->execute(
                'UPDATE worker_leases
                    SET holder = ?, expires_at = ?, heartbeat_at = ?,
                        acquired_at = CASE WHEN holder = ? THEN acquired_at ELSE ? END
                  WHERE name = ? AND (holder = ? OR expires_at < ?)',
                [$holder, $now + $ttlMs, $now, $holder, $now, $name, $holder, $now],
            );
            return $n === 1;
        });
    }

    public function release(string $name, string $holder): void
    {
        $this->db->transaction(fn (Database $db) => $db->execute('DELETE FROM worker_leases WHERE name = ? AND holder = ?', [$name, $holder]));
    }

    /** @return array<string, mixed>|null */
    public function status(string $name): ?array
    {
        return $this->db->fetchOne('SELECT * FROM worker_leases WHERE name = ?', [$name]);
    }
}
