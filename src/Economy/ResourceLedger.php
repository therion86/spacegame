<?php

declare(strict_types=1);

namespace Aeternis\Economy;

use Aeternis\Domain\GameException;
use Aeternis\Infrastructure\Database\Database;

/**
 * Transaktionale Ressourcenbuchungen. Bestände können nie negativ werden
 * (zusätzlich durch CHECK-Constraint abgesichert).
 */
final class ResourceLedger
{
    public function __construct(private readonly Database $db)
    {
    }

    /** @return array<string, int> */
    public function stocks(string $holderType, int $holderId): array
    {
        $out = [];
        foreach ($this->db->fetchAll(
            'SELECT resource_id, amount FROM resource_balances WHERE holder_type = ? AND holder_id = ?',
            [$holderType, $holderId],
        ) as $row) {
            $out[$row['resource_id']] = (int) $row['amount'];
        }
        return $out;
    }

    /**
     * Schreibt fortgeschriebene Bestände (nur geänderte Werte).
     * @param array<string,int> $stocks
     * @param array<string,int> $previous
     */
    public function store(int $worldId, string $holderType, int $holderId, array $stocks, array $previous = []): void
    {
        foreach ($stocks as $res => $amount) {
            if (array_key_exists($res, $previous) && $previous[$res] === $amount) {
                continue;
            }
            if ($amount < 0) {
                throw new \LogicException("Negativer Bestand für $res");
            }
            $this->db->execute(
                'INSERT INTO resource_balances (world_id, holder_type, holder_id, resource_id, amount)
                 VALUES (?, ?, ?, ?, ?)
                 ON CONFLICT (holder_type, holder_id, resource_id) DO UPDATE SET amount = excluded.amount',
                [$worldId, $holderType, $holderId, $res, $amount],
            );
        }
    }

    /**
     * Bucht Kosten ab. Muss innerhalb einer Transaktion laufen, nachdem die Bestände
     * auf den aktuellen Zeitpunkt fortgeschrieben wurden.
     * @param array<string, int> $costs Milli-Einheiten
     */
    public function debit(int $worldId, string $holderType, int $holderId, array $costs, string $reason, ?string $refType, ?int $refId, int $gameTimeMs): void
    {
        $missing = [];
        $stocks = $this->stocks($holderType, $holderId);
        foreach ($costs as $res => $amount) {
            if ($amount <= 0) {
                continue;
            }
            $have = $stocks[$res] ?? 0;
            if ($have < $amount) {
                $missing[$res] = $amount - $have;
            }
        }
        if ($missing !== []) {
            throw new GameException('INSUFFICIENT_RESOURCES', 'Nicht genügend Ressourcen.', 422, [
                'missing' => array_map(static fn (int $m) => Units::toUnits($m), $missing),
            ]);
        }
        foreach ($costs as $res => $amount) {
            if ($amount <= 0) {
                continue;
            }
            $n = $this->db->execute(
                'UPDATE resource_balances SET amount = amount - ? WHERE holder_type = ? AND holder_id = ? AND resource_id = ? AND amount >= ?',
                [$amount, $holderType, $holderId, $res, $amount],
            );
            if ($n !== 1) {
                throw new GameException('INSUFFICIENT_RESOURCES', 'Bestand hat sich während der Buchung verändert.', 409);
            }
            $this->log($worldId, $holderType, $holderId, $res, -$amount, $reason, $refType, $refId, $gameTimeMs);
        }
    }

    /** @param array<string, int> $amounts */
    public function credit(int $worldId, string $holderType, int $holderId, array $amounts, string $reason, ?string $refType, ?int $refId, int $gameTimeMs): void
    {
        foreach ($amounts as $res => $amount) {
            if ($amount <= 0) {
                continue;
            }
            $this->db->execute(
                'INSERT INTO resource_balances (world_id, holder_type, holder_id, resource_id, amount)
                 VALUES (?, ?, ?, ?, ?)
                 ON CONFLICT (holder_type, holder_id, resource_id) DO UPDATE SET amount = amount + excluded.amount',
                [$worldId, $holderType, $holderId, $res, $amount],
            );
            $this->log($worldId, $holderType, $holderId, $res, $amount, $reason, $refType, $refId, $gameTimeMs);
        }
    }

    private function log(int $worldId, string $holderType, int $holderId, string $res, int $delta, string $reason, ?string $refType, ?int $refId, int $t): void
    {
        $this->db->insert('resource_transactions', [
            'world_id' => $worldId,
            'holder_type' => $holderType,
            'holder_id' => $holderId,
            'resource_id' => $res,
            'delta' => $delta,
            'reason' => $reason,
            'ref_type' => $refType,
            'ref_id' => $refId,
            'game_time_ms' => $t,
        ]);
    }
}
