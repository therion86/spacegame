<?php

declare(strict_types=1);

namespace Aeternis\Application;

use Aeternis\Domain\GameException;
use Aeternis\Economy\ResourceLedger;
use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\GameClock;
use Aeternis\Species\Habitability;
use Aeternis\Universe\Coordinate;
use Aeternis\Universe\Rng;
use Aeternis\Universe\UniverseGenerator;

/**
 * Spielstandverwaltung: Welten anlegen, gründen, auflisten, löschen.
 */
final class WorldService
{
    public const FLAG_SYMBOLS = ['star', 'ring', 'crescent', 'delta', 'cross', 'eye', 'wing', 'crystal', 'gear', 'helix'];
    public const FLAG_PATTERNS = ['solid', 'split', 'band', 'diagonal', 'border', 'quarter'];
    public const AI_DIFFICULTIES = ['easy', 'normal', 'hard', 'brutal'];

    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly UniverseGenerator $universe,
        private readonly ResourceLedger $ledger,
        private readonly GameClock $clock,
        private readonly Notifier $notifier,
        private readonly bool $devMode = false,
    ) {
    }

    /** @return list<array<string, mixed>> */
    public function listForUser(int $userId): array
    {
        return array_map(fn (array $w) => $this->summary($w), $this->db->fetchAll(
            'SELECT w.*, e.name AS empire_name, e.species_id, e.color_primary, e.homeworld_body_id
               FROM worlds w LEFT JOIN empires e ON e.world_id = w.id AND e.user_id = w.user_id
              WHERE w.user_id = ? ORDER BY COALESCE(w.last_played_at, w.created_at) DESC',
            [$userId],
        ));
    }

    /**
     * @param array<string, mixed> $w
     * @return array<string, mixed>
     */
    private function summary(array $w): array
    {
        $colonies = (int) $this->db->fetchValue('SELECT COUNT(*) FROM colonies c JOIN empires e ON e.id = c.empire_id WHERE c.world_id = ? AND e.user_id IS NOT NULL', [(int) $w['id']]);
        return [
            'id' => (int) $w['id'],
            'name' => $w['name'],
            'status' => $w['status'],
            'seed' => (int) $w['seed'],
            'speed' => (int) $w['speed'],
            'ai_difficulty' => $w['ai_difficulty'],
            'dev_mode' => (int) $w['dev_mode'] === 1,
            'empire_name' => $w['empire_name'] ?? null,
            'species_id' => $w['species_id'] ?? null,
            'color' => $w['color_primary'] ?? null,
            'colonies' => $colonies,
            'created_at' => $w['created_at'],
            'last_played_at' => $w['last_played_at'],
        ];
    }

    /** @return array<string, mixed> */
    public function requireWorld(int $worldId, int $userId): array
    {
        $w = $this->db->fetchOne('SELECT * FROM worlds WHERE id = ? AND user_id = ?', [$worldId, $userId]);
        if ($w === null) {
            throw new GameException('NOT_FOUND', 'Spielstand nicht gefunden.', 404);
        }
        return $w;
    }

    /** @return array<string, mixed> */
    public function playerEmpire(int $worldId, int $userId): array
    {
        $e = $this->db->fetchOne('SELECT * FROM empires WHERE world_id = ? AND user_id = ? AND is_ai = 0', [$worldId, $userId]);
        if ($e === null) {
            throw new GameException('NOT_FOUND', 'Imperium nicht gefunden.', 404);
        }
        return $e;
    }

    public static function normalizeSeed(string|int|null $seed): int
    {
        if ($seed === null || $seed === '') {
            return random_int(1, 0x7FFFFFFF);
        }
        if (is_int($seed) || ctype_digit((string) $seed)) {
            $n = (int) $seed;
            return $n > 0 && $n <= 0x7FFFFFFF ? $n : Rng::seedFromKey((string) $seed);
        }
        return max(1, Rng::seedFromKey(mb_strtolower(trim((string) $seed))));
    }

    /**
     * Legt einen neuen Spielstand im Status "setup" an (vor der Heimatplanetenwahl).
     * @param array<string, mixed> $in
     * @return array<string, mixed>
     */
    public function create(int $userId, array $in): array
    {
        $name = self::text($in['name'] ?? '', 'name', 2, 40);
        $empireName = self::text($in['empire_name'] ?? '', 'empire_name', 2, 40);
        $species = (string) ($in['species_id'] ?? '');
        if (!array_key_exists($species, $this->content->species())) {
            throw new GameException('VALIDATION', 'Unbekannte Spezies.', 422, ['field' => 'species_id']);
        }
        $c1 = self::color($in['color_primary'] ?? $this->content->speciesDef($species)['colors']['primary'], 'color_primary');
        $c2 = self::color($in['color_secondary'] ?? $this->content->speciesDef($species)['colors']['secondary'], 'color_secondary');
        $flag = $in['flag'] ?? [];
        $flag = [
            'symbol' => in_array($flag['symbol'] ?? '', self::FLAG_SYMBOLS, true) ? $flag['symbol'] : 'star',
            'pattern' => in_array($flag['pattern'] ?? '', self::FLAG_PATTERNS, true) ? $flag['pattern'] : 'solid',
        ];
        $difficulty = (string) ($in['ai_difficulty'] ?? 'normal');
        if (!in_array($difficulty, self::AI_DIFFICULTIES, true)) {
            throw new GameException('VALIDATION', 'Ungültige KI-Schwierigkeit.', 422, ['field' => 'ai_difficulty']);
        }
        $speed = (int) ($in['speed'] ?? 1);
        if (!in_array($speed, (array) $this->content->balance('speeds'), true)) {
            throw new GameException('VALIDATION', 'Ungültige Spielgeschwindigkeit.', 422, ['field' => 'speed']);
        }
        $seed = self::normalizeSeed(isset($in['seed']) ? (is_scalar($in['seed']) ? (string) $in['seed'] : null) : null);

        return $this->db->transaction(function () use ($userId, $name, $empireName, $species, $c1, $c2, $flag, $difficulty, $speed, $seed): array {
            $now = gmdate('c');
            $worldId = $this->db->insert('worlds', [
                'user_id' => $userId,
                'name' => $name,
                'seed' => $seed,
                'generator_version' => $this->universe->version(),
                'speed' => $speed,
                'ai_difficulty' => $difficulty,
                'dev_mode' => $this->devMode ? 1 : 0,
                'time_offset_ms' => 0,
                'status' => 'setup',
                'created_at' => $now,
                'last_played_at' => $now,
            ]);
            $this->db->insert('empires', [
                'world_id' => $worldId,
                'user_id' => $userId,
                'name' => $empireName,
                'species_id' => $species,
                'color_primary' => $c1,
                'color_secondary' => $c2,
                'flag_json' => json_encode($flag, JSON_THROW_ON_ERROR),
                'is_ai' => 0,
                'created_at' => $now,
            ]);
            $this->db->insert('simulation_state', [
                'world_id' => $worldId,
                'last_processed_at' => $this->clock->realNowMs(),
                'events_processed' => 0,
                'updated_at' => $now,
            ]);
            return $this->requireWorld($worldId, $userId);
        });
    }

    /**
     * Gründet die Zivilisation auf dem gewählten Heimatplaneten.
     * @return array{colony_id:int}
     */
    public function foundHomeworld(int $worldId, int $userId, string $coord, string $colonyName): array
    {
        $colonyName = self::text($colonyName, 'colony_name', 2, 40);
        return $this->db->transaction(function () use ($worldId, $userId, $coord, $colonyName): array {
            $world = $this->requireWorld($worldId, $userId);
            if ($world['status'] !== 'setup') {
                throw new GameException('ALREADY_FOUNDED', 'Diese Zivilisation wurde bereits gegründet.', 409);
            }
            $empire = $this->playerEmpire($worldId, $userId);
            try {
                $c = Coordinate::parse($coord);
                if ($c->planet === null || $c->moon !== null) {
                    throw new \InvalidArgumentException();
                }
                $body = $this->universe->body((int) $world['seed'], $c);
            } catch (\InvalidArgumentException | \OutOfRangeException) {
                throw new GameException('NOT_FOUND', 'Himmelskörper existiert nicht.', 404);
            }
            $species = $this->content->speciesDef((string) $empire['species_id']);
            $hab = Habitability::evaluate($species, $body);
            $minHab = (int) $this->content->balance('homeworld_min_habitability', 55);
            if (!$body['colonizable'] || $hab['score'] < $minHab) {
                throw new GameException('UNSUITABLE_PLANET', sprintf('Dieser Planet ist für %s nicht geeignet (Bewohnbarkeit %d %%, benötigt %d %%).', $species['short'], $hab['score'], $minHab), 422);
            }
            if ((int) $body['fields'] < (int) $this->content->balance('homeworld_min_fields', 100)) {
                throw new GameException('UNSUITABLE_PLANET', 'Der Planet bietet zu wenig Gebäudefläche für eine Heimatwelt.', 422);
            }
            $exists = $this->db->fetchValue(
                'SELECT 1 FROM celestial_bodies b JOIN colonies c ON c.body_id = b.id WHERE b.world_id = ? AND b.coord = ?',
                [$worldId, (string) $c],
            );
            if ($exists) {
                throw new GameException('ALREADY_COLONIZED', 'Dieser Planet ist bereits besiedelt.', 409);
            }

            $now = $this->clock->worldNowMs($world);
            $bodyId = $this->ensureBody($worldId, $c, $body);
            $colonyId = $this->db->insert('colonies', [
                'world_id' => $worldId,
                'body_id' => $bodyId,
                'empire_id' => (int) $empire['id'],
                'name' => $colonyName,
                'is_homeworld' => 1,
                'founded_at' => $now,
                'last_settled_at' => $now,
                'development_stage' => 1,
            ]);
            $this->db->execute('UPDATE empires SET homeworld_body_id = ? WHERE id = ?', [$bodyId, (int) $empire['id']]);

            foreach ((array) $this->content->balance('start_buildings') as $b => $lvl) {
                $this->db->insert('building_instances', ['colony_id' => $colonyId, 'building_id' => $b, 'level' => (int) $lvl, 'enabled' => 1]);
            }
            $colonyStart = [];
            $empireStart = [];
            foreach ((array) $this->content->balance('start_resources') as $res => $amount) {
                if ($this->content->resource($res)['category'] === 'currency') {
                    $empireStart[$res] = Units::toMilli($amount);
                } else {
                    $colonyStart[$res] = Units::toMilli($amount);
                }
            }
            $this->ledger->credit($worldId, 'colony', $colonyId, $colonyStart, 'start', 'colony', $colonyId, $now);
            $this->ledger->credit($worldId, 'empire', (int) $empire['id'], $empireStart, 'start', 'empire', (int) $empire['id'], $now);

            // Heimatsystem und Nachbarsysteme gelten als entdeckt
            $this->discover($worldId, (int) $empire['id'], (string) $c->systemCoord(), 3, $now);
            foreach ($this->universe->neighbours((int) $world['seed'], $c->galaxy, (int) $c->sector, (int) $c->system, 4) as $n) {
                $this->discover($worldId, (int) $empire['id'], $n['coord'], 1, $now);
            }

            $this->db->execute("UPDATE worlds SET status = 'active', last_played_at = ? WHERE id = ?", [gmdate('c'), $worldId]);
            $this->notifier->notify($worldId, (int) $empire['id'], 'system', 'Zivilisation gegründet',
                sprintf('%s wurde auf %s gegründet. Der Heimatplanet steht unter dauerhaftem Schutz.', $empire['name'], (string) $c), $now,
                ['colony_id' => $colonyId]);
            return ['colony_id' => $colonyId];
        });
    }

    /** @param array<string, mixed> $body */
    public function ensureBody(int $worldId, Coordinate $c, array $body): int
    {
        $id = $this->db->fetchValue('SELECT id FROM celestial_bodies WHERE world_id = ? AND coord = ?', [$worldId, (string) $c]);
        if ($id !== null) {
            return (int) $id;
        }
        return $this->db->insert('celestial_bodies', [
            'world_id' => $worldId,
            'coord' => (string) $c,
            'galaxy' => $c->galaxy,
            'sector' => (int) $c->sector,
            'system' => (int) $c->system,
            'planet' => (int) $c->planet,
            'moon' => (int) ($c->moon ?? 0),
            'seed' => (int) $body['seed'],
            'generator_version' => $this->universe->version(),
            'body_type' => (string) $body['type'],
            'created_at' => gmdate('c'),
        ]);
    }

    public function discover(int $worldId, int $empireId, string $coord, int $level, int $at): void
    {
        $this->db->execute(
            "INSERT INTO discovered_objects (world_id, empire_id, object_type, coord, detail_level, discovered_at)
             VALUES (?, ?, 'system', ?, ?, ?)
             ON CONFLICT (empire_id, object_type, coord) DO UPDATE SET detail_level = MAX(detail_level, excluded.detail_level)",
            [$worldId, $empireId, $coord, $level, $at],
        );
    }

    /** Löscht einen kompletten Spielstand des Besitzers (einziger Fall, in dem Heimatplaneten entfernt werden). */
    public function delete(int $worldId, int $userId): void
    {
        $this->db->transaction(function () use ($worldId, $userId): void {
            $this->requireWorld($worldId, $userId);
            $this->db->execute('INSERT OR REPLACE INTO world_purges (world_id, purged_at) VALUES (?, ?)', [$worldId, gmdate('c')]);
            $this->db->execute('DELETE FROM worlds WHERE id = ?', [$worldId]);
            $this->db->execute('DELETE FROM world_purges WHERE world_id = ?', [$worldId]);
        });
    }

    public function touch(int $worldId): void
    {
        // Nur selten schreiben: höchstens einmal pro Minute
        $this->db->execute(
            "UPDATE worlds SET last_played_at = ? WHERE id = ? AND (last_played_at IS NULL OR last_played_at < ?)",
            [gmdate('c'), $worldId, gmdate('c', time() - 60)],
        );
    }

    /** Entwicklungsmodus: Weltzeit vorspulen (simuliert Offline-Zeit). */
    public function advanceTime(int $worldId, int $ms): void
    {
        if ($ms <= 0 || $ms > 400 * 86_400_000) {
            throw new GameException('VALIDATION', 'Ungültiger Zeitraum.', 422);
        }
        $world = $this->db->fetchOne('SELECT * FROM worlds WHERE id = ?', [$worldId]);
        if ($world === null || (int) $world['dev_mode'] !== 1) {
            throw new GameException('DEV_MODE_REQUIRED', 'Zeitsprünge sind nur in Entwicklungswelten erlaubt.', 403);
        }
        $this->db->execute('UPDATE worlds SET time_offset_ms = time_offset_ms + ? WHERE id = ?', [$ms, $worldId]);
    }

    private static function text(mixed $v, string $field, int $min, int $max): string
    {
        $s = trim(preg_replace('/\s+/u', ' ', is_string($v) ? $v : '') ?? '');
        $len = mb_strlen($s);
        if ($len < $min || $len > $max || preg_match('/[<>\x00-\x1F]/u', $s)) {
            throw new GameException('VALIDATION', sprintf('Feld %s muss %d–%d Zeichen lang sein und darf keine Steuerzeichen oder < > enthalten.', $field, $min, $max), 422, ['field' => $field]);
        }
        return $s;
    }

    private static function color(mixed $v, string $field): string
    {
        if (!is_string($v) || !preg_match('/^#[0-9a-fA-F]{6}$/', $v)) {
            throw new GameException('VALIDATION', 'Ungültige Farbe.', 422, ['field' => $field]);
        }
        return strtolower($v);
    }
}
