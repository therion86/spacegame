<?php

declare(strict_types=1);

namespace Aeternis\Tests\Support;

use Aeternis\Application\App;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\GameClock;
use Aeternis\Species\Habitability;
use Aeternis\Universe\Coordinate;
use PHPUnit\Framework\TestCase;

/**
 * Basis für Integrationstests: frische In-Memory-SQLite-Datenbank mit echtem Schema,
 * eingefrorene Uhr, echte Dienste (keine Mocks).
 */
abstract class GameTestCase extends TestCase
{
    public const T0 = 1_800_000_000_000;

    protected App $app;
    protected GameClock $clock;

    protected function setUp(): void
    {
        $this->clock = new GameClock();
        $this->clock->freeze(self::T0);
        $this->app = new App(['DEV_MODE' => '1'], new Database(':memory:'), $this->clock);
        $this->app->migrator()->migrate();
        $this->app->installDefinitions();
    }

    protected function userId(): int
    {
        return (int) $this->app->users->localDefault()['id'];
    }

    /** @return array<string, mixed> */
    protected function createWorld(string $seed = 'test-seed', string $species = 'terran', int $speed = 1): array
    {
        return $this->app->worlds->create($this->userId(), [
            'name' => 'Testwelt',
            'empire_name' => 'Testimperium',
            'species_id' => $species,
            'seed' => $seed,
            'speed' => $speed,
        ]);
    }

    /** Sucht deterministisch den ersten für die Spezies geeigneten Heimatplaneten. */
    protected function findHomeworldCoord(int $seed, string $species = 'terran', int $skip = 0): string
    {
        $u = $this->app->universe;
        $def = $this->app->content->speciesDef($species);
        $minHab = (int) $this->app->content->balance('homeworld_min_habitability');
        $minFields = (int) $this->app->content->balance('homeworld_min_fields');
        $grid = $u->grid();
        for ($sector = 0; $sector < $grid * $grid; $sector++) {
            $n = $u->systemCount($seed, 1, $sector);
            for ($s = 1; $s <= $n; $s++) {
                foreach ($u->system($seed, 1, $sector, $s)['bodies'] as $i => $b) {
                    if (!$b['colonizable'] || (int) $b['fields'] < $minFields) {
                        continue;
                    }
                    if (Habitability::evaluate($def, $b)['score'] >= $minHab) {
                        if ($skip-- > 0) {
                            continue;
                        }
                        return (string) new Coordinate(1, $sector, $s, $i + 1);
                    }
                }
            }
        }
        self::fail('Kein geeigneter Planet gefunden');
    }

    /** @return array{world: array<string,mixed>, colony_id: int, empire_id: int, coord: string} */
    protected function foundedWorld(string $seed = 'test-seed', string $species = 'terran'): array
    {
        $world = $this->createWorld($seed, $species);
        $coord = $this->findHomeworldCoord((int) $world['seed'], $species);
        $r = $this->app->worlds->foundHomeworld((int) $world['id'], $this->userId(), $coord, 'Prima');
        $empire = $this->app->worlds->playerEmpire((int) $world['id'], $this->userId());
        return ['world' => $this->app->worlds->requireWorld((int) $world['id'], $this->userId()), 'colony_id' => $r['colony_id'], 'empire_id' => (int) $empire['id'], 'coord' => $coord];
    }

    /** Fügt ein KI-Imperium mit einer normalen Kolonie hinzu (für Besitzübertragungs-Tests). */
    protected function addRivalWithColony(int $worldId, string $coord): array
    {
        $db = $this->app->db;
        $empireId = $db->insert('empires', [
            'world_id' => $worldId, 'user_id' => null, 'name' => 'Rivale', 'species_id' => 'kharvok',
            'color_primary' => '#aa3322', 'color_secondary' => '#221111', 'flag_json' => '{}', 'is_ai' => 1, 'created_at' => gmdate('c'),
        ]);
        $world = $db->fetchOne('SELECT * FROM worlds WHERE id = ?', [$worldId]);
        $c = Coordinate::parse($coord);
        $bodyId = $this->app->worlds->ensureBody($worldId, $c, $this->app->universe->body((int) $world['seed'], $c));
        $colonyId = $db->insert('colonies', [
            'world_id' => $worldId, 'body_id' => $bodyId, 'empire_id' => $empireId, 'name' => 'Außenposten',
            'is_homeworld' => 0, 'founded_at' => self::T0, 'last_settled_at' => self::T0, 'development_stage' => 1,
        ]);
        return ['empire_id' => $empireId, 'colony_id' => $colonyId, 'body_id' => $bodyId];
    }
}
