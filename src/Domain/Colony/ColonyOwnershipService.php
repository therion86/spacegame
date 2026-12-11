<?php

declare(strict_types=1);

namespace Aeternis\Domain\Colony;

use Aeternis\Domain\GameException;
use Aeternis\Domain\Homeworld\HomeworldGuard;
use Aeternis\Infrastructure\Database\Database;

/**
 * Einziger zulässiger Weg, den Besitz einer Kolonie zu ändern oder sie zu entfernen.
 * Eroberung (Phase 5), Verträge (Phase 4), Verkauf, Aufgabe, Sabotage, KI und Megawaffen
 * nutzen ausschließlich diese Methoden.
 */
final class ColonyOwnershipService
{
    public function __construct(
        private readonly Database $db,
        private readonly HomeworldGuard $guard,
    ) {
    }

    public function transfer(int $colonyId, int $newEmpireId, string $reason): void
    {
        $this->db->transaction(function () use ($colonyId, $newEmpireId, $reason): void {
            $colony = $this->load($colonyId);
            $this->guard->assertOwnershipChangeAllowed($colony, $reason);
            $sameWorld = $this->db->fetchValue('SELECT 1 FROM empires WHERE id = ? AND world_id = ?', [$newEmpireId, (int) $colony['world_id']]);
            if (!$sameWorld) {
                throw new GameException('WORLD_MISMATCH', 'Das Zielimperium gehört nicht zu dieser Spielwelt.', 422);
            }
            $this->db->execute('UPDATE colonies SET empire_id = ? WHERE id = ?', [$newEmpireId, $colonyId]);
        });
    }

    /**
     * Gründet eine neue (Nicht-Heimat-)Kolonie auf einem unbesiedelten Himmelskörper, z. B. durch ein
     * Kolonieschiff. Ein besiedelter Körper – insbesondere jeder Heimatplanet – kann so nie übernommen
     * werden (zusätzlich gesichert durch UNIQUE colonies.body_id).
     * @return int ID der neuen Kolonie
     */
    public function establish(int $worldId, int $empireId, int $bodyId, string $name, int $at): int
    {
        return $this->db->transaction(function () use ($worldId, $empireId, $bodyId, $name, $at): int {
            if ($this->db->fetchValue('SELECT 1 FROM colonies WHERE body_id = ?', [$bodyId])) {
                throw new GameException('ALREADY_COLONIZED', 'Dieser Himmelskörper ist bereits besiedelt.', 409);
            }
            return $this->db->insert('colonies', [
                'world_id' => $worldId,
                'body_id' => $bodyId,
                'empire_id' => $empireId,
                'name' => $name,
                'is_homeworld' => 0,
                'founded_at' => $at,
                'last_settled_at' => $at,
                'development_stage' => 1,
            ]);
        });
    }

    public function abandon(int $colonyId): void
    {
        $this->remove($colonyId, 'abandon');
    }

    public function destroy(int $colonyId, string $reason): void
    {
        $this->remove($colonyId, $reason);
    }

    private function remove(int $colonyId, string $reason): void
    {
        $this->db->transaction(function () use ($colonyId, $reason): void {
            $colony = $this->load($colonyId);
            $this->guard->assertRemovalAllowed($colony, $reason);
            $this->db->execute("DELETE FROM resource_balances WHERE holder_type = 'colony' AND holder_id = ?", [$colonyId]);
            $this->db->execute('DELETE FROM colonies WHERE id = ?', [$colonyId]);
        });
    }

    /** @return array<string, mixed> */
    private function load(int $colonyId): array
    {
        $c = $this->db->fetchOne('SELECT * FROM colonies WHERE id = ?', [$colonyId]);
        if ($c === null) {
            throw new GameException('NOT_FOUND', 'Kolonie nicht gefunden.', 404);
        }
        return $c;
    }
}
