<?php

declare(strict_types=1);

namespace Aeternis\Domain\Homeworld;

use Aeternis\Domain\GameException;
use Aeternis\GameEngine\Content;

/**
 * Verbindliche Heimatplaneten-Schutzregel (Abschnitt 8).
 *
 * Diese Klasse ist die einzige fachliche Instanz, die über Besitzübertragung,
 * Aufgabe, Löschung, Plünderung, Infrastrukturverlust und Blockaden eines
 * Heimatplaneten entscheidet. Datenbank-Trigger sichern dieselben Regeln
 * zusätzlich ab (database/migrations/0001_initial_schema.sql).
 *
 * Alle späteren Systeme (Kampf, Invasion, Sabotage, Diplomatie, Megawaffen, KI,
 * Spielstandimport) MÜSSEN vor einer Änderung diese Prüfungen aufrufen.
 */
final class HomeworldGuard
{
    public const REASONS = ['conquest', 'treaty', 'sale', 'abandon', 'sabotage', 'superweapon', 'ai_action', 'import', 'admin'];

    public function __construct(private readonly Content $content)
    {
    }

    /** @param array<string, mixed> $colony */
    public function assertOwnershipChangeAllowed(array $colony, string $reason): void
    {
        if (!in_array($reason, self::REASONS, true)) {
            throw new \InvalidArgumentException("Unbekannter Übertragungsgrund: $reason");
        }
        if ((int) $colony['is_homeworld'] === 1) {
            throw new GameException('HOMEWORLD_PROTECTED', 'Ein Heimatplanet kann niemals seinen Eigentümer wechseln.', 403, ['reason' => $reason]);
        }
    }

    /** @param array<string, mixed> $colony */
    public function assertRemovalAllowed(array $colony, string $reason): void
    {
        if ((int) $colony['is_homeworld'] === 1) {
            throw new GameException('HOMEWORLD_PROTECTED', 'Ein Heimatplanet kann weder aufgegeben, zerstört noch entfernt werden.', 403, ['reason' => $reason]);
        }
    }

    /**
     * Maximal plünderbare Menge eines Bestands (Milli-Einheiten).
     * Heimatplaneten behalten einen geschützten Mindestbestand.
     */
    public function lootable(int $stock, bool $isHomeworld): int
    {
        $cfg = (array) $this->content->balance('homeworld');
        $maxFraction = (float) $cfg['max_loot_fraction'];
        if (!$isHomeworld) {
            return (int) floor($stock * $maxFraction * 2); // normale Kolonien: doppelter Anteil (Phase 5 balanciert)
        }
        $protected = max((int) floor($stock * (float) $cfg['protected_reserve_fraction']), (int) $cfg['protected_reserve_min'] * 1000);
        $unprotected = max(0, $stock - $protected);
        return (int) floor($unprotected * $maxFraction);
    }

    /** @param array<string, mixed> $colony */
    public function canBeRaided(array $colony, int $nowMs): bool
    {
        if ((int) $colony['is_homeworld'] !== 1 || $colony['last_raided_at'] === null) {
            return true;
        }
        $hours = (float) $this->content->balance('homeworld')['raid_protection_hours'];
        return $nowMs >= (int) $colony['last_raided_at'] + (int) ($hours * 3_600_000);
    }

    /**
     * Anwendung von Infrastrukturschäden: Heimatplaneten fallen nie unter die Mindeststufen.
     * @param array<string, int> $levels
     * @param array<string, int> $damage building => Stufenverlust
     * @return array<string, int>
     */
    public function applyInfrastructureDamage(array $levels, array $damage, bool $isHomeworld): array
    {
        $min = $isHomeworld ? (array) $this->content->balance('homeworld')['min_infrastructure_levels'] : [];
        foreach ($damage as $b => $loss) {
            $current = $levels[$b] ?? 0;
            $floor = (int) ($min[$b] ?? 0);
            $levels[$b] = max(min($current, $floor), $current - max(0, $loss));
        }
        return $levels;
    }

    /** Begrenzt temporäre Störungen (Blockaden, Sabotage) auf die zulässige Höchstdauer. */
    public function clampDisruptionMs(int $requestedMs, bool $isHomeworld): int
    {
        if (!$isHomeworld) {
            return $requestedMs;
        }
        $max = (int) ((float) $this->content->balance('homeworld')['max_disruption_hours'] * 3_600_000);
        return max(0, min($requestedMs, $max));
    }
}
