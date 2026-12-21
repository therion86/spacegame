<?php

declare(strict_types=1);

namespace Aeternis\Application;

use Aeternis\Buildings\BuildingRules;
use Aeternis\Buildings\BuildQueueService;
use Aeternis\Research\ResearchService;
use Aeternis\Ships\ShipyardService;
use Aeternis\Fleets\FleetService;
use Aeternis\Stations\StationService;
use Aeternis\Domain\Colony\ColonyOwnershipService;
use Aeternis\Domain\Colony\ColonyService;
use Aeternis\Domain\Colony\Development;
use Aeternis\Domain\Homeworld\HomeworldGuard;
use Aeternis\Economy\ProductionModel;
use Aeternis\Economy\ResourceLedger;
use Aeternis\Economy\Settlement;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Infrastructure\Database\Migrator;
use Aeternis\Planets\PlanetGenerator;
use Aeternis\Simulation\EventProcessor;
use Aeternis\Simulation\EventQueue;
use Aeternis\Simulation\GameClock;
use Aeternis\Simulation\WorkerLease;
use Aeternis\Universe\UniverseGenerator;

/**
 * Minimaler Service-Container. Dieselbe Verdrahtung wird von PHP-FPM, Worker,
 * CLI-Werkzeugen und Tests verwendet – keine duplizierten Spielregeln.
 */
final class App
{
    public const VERSION = '0.10.1';

    public readonly string $root;
    public readonly Database $db;
    public readonly Content $content;
    public readonly GameClock $clock;
    public readonly UniverseGenerator $universe;
    public readonly ProductionModel $production;
    public readonly Settlement $settlement;
    public readonly ResourceLedger $ledger;
    public readonly BuildingRules $buildingRules;
    public readonly ColonyService $colonies;
    public readonly Development $development;
    public readonly EventQueue $events;
    public readonly EventProcessor $processor;
    public readonly Notifier $notifier;
    public readonly BuildQueueService $buildQueue;
    public readonly ResearchService $research;
    public readonly ShipyardService $shipyard;
    public readonly StationService $stations;
    public readonly FleetService $fleets;
    public readonly HomeworldGuard $homeworldGuard;
    public readonly ColonyOwnershipService $ownership;
    public readonly WorldService $worlds;
    public readonly UniverseService $universeView;
    public readonly SaveGameTransfer $saves;
    public readonly UserService $users;
    public readonly WorkerLease $lease;

    /** @param array<string, string|bool|int> $env */
    public function __construct(public readonly array $env, ?Database $db = null, ?GameClock $clock = null)
    {
        $this->root = dirname(__DIR__, 2);
        $this->db = $db ?? new Database(
            (string) ($env['DB_PATH'] ?? $this->root . '/storage/database/aeternis.sqlite'),
            (int) ($env['DB_BUSY_TIMEOUT_MS'] ?? 5000),
        );
        $this->clock = $clock ?? new GameClock();
        $this->content = new Content($this->root . '/config');
        $this->universe = new UniverseGenerator($this->content->universeConfig(), new PlanetGenerator());
        $this->production = new ProductionModel($this->content);
        $this->settlement = new Settlement($this->production, (int) $this->content->balance('simulation')['max_settlement_segments']);
        $this->ledger = new ResourceLedger($this->db);
        $this->buildingRules = new BuildingRules($this->content);
        $this->development = new Development($this->content);
        $this->colonies = new ColonyService($this->db, $this->content, $this->universe, $this->production, $this->settlement, $this->ledger, $this->buildingRules, $this->development);
        $this->events = new EventQueue($this->db);
        $this->processor = new EventProcessor($this->db, $this->clock);
        $this->notifier = new Notifier($this->db);
        $this->buildQueue = new BuildQueueService($this->db, $this->content, $this->colonies, $this->buildingRules, $this->ledger, $this->events, $this->notifier, $this->development);
        $this->processor->register(BuildQueueService::EVENT, $this->buildQueue);
        $this->research = new ResearchService($this->db, $this->content, $this->colonies, $this->ledger, $this->events, $this->notifier);
        $this->processor->register(ResearchService::EVENT, $this->research);
        $this->shipyard = new ShipyardService($this->db, $this->content, $this->colonies, $this->ledger, $this->events, $this->notifier);
        $this->processor->register(ShipyardService::EVENT, $this->shipyard);
        $this->homeworldGuard = new HomeworldGuard($this->content);
        $this->ownership = new ColonyOwnershipService($this->db, $this->homeworldGuard);
        $this->worlds = new WorldService($this->db, $this->content, $this->universe, $this->ledger, $this->clock, $this->notifier, self::flag($env['DEV_MODE'] ?? false));
        $this->stations = new StationService($this->db, $this->content, $this->universe, $this->colonies, $this->ledger, $this->events, $this->notifier, $this->worlds);
        $this->processor->register(StationService::EVENT, $this->stations);
        $this->fleets = new FleetService($this->db, $this->content, $this->universe, $this->colonies, $this->ledger, $this->events, $this->notifier, $this->ownership, $this->worlds, $this->stations);
        $this->processor->register(FleetService::EVENT_ARRIVE, $this->fleets);
        $this->processor->register(FleetService::EVENT_RETURN, $this->fleets);
        $this->universeView = new UniverseService($this->db, $this->content, $this->universe);
        $this->saves = new SaveGameTransfer($this->db, $this->content, $this->universe, $this->clock, $this->events, $this->stations);
        $this->users = new UserService($this->db);
        $this->lease = new WorkerLease($this->db, $this->clock);
    }

    /** @return array<string, string> */
    public static function envFromSystem(): array
    {
        $keys = ['DB_PATH', 'DB_BUSY_TIMEOUT_MS', 'DEV_MODE', 'SINGLEPLAYER_AUTOLOGIN', 'APP_ENV', 'BACKUP_DIR', 'BACKUP_KEEP', 'EXPORT_DIR', 'SECURE_COOKIES'];
        $env = [];
        foreach ($keys as $k) {
            $v = getenv('AETERNIS_' . $k);
            if ($v !== false && $v !== '') {
                $env[$k] = $v;
            }
        }
        return $env;
    }

    public static function flag(mixed $v): bool
    {
        return in_array(strtolower((string) $v), ['1', 'true', 'yes', 'on'], true) || $v === true;
    }

    public function migrator(): Migrator
    {
        return new Migrator($this->db, $this->root . '/database/migrations');
    }

    /** Installiert statische Spieldefinitionen aus config/ in die Datenbank (idempotent). */
    public function installDefinitions(): int
    {
        $n = 0;
        $this->db->transaction(function (Database $db) use (&$n): void {
            $sets = [
                'resource_definitions' => [$this->content->resources(), $this->content->versions()['resources']],
                'building_definitions' => [$this->content->buildings(), $this->content->versions()['buildings']],
                'species_definitions' => [$this->content->species(), $this->content->versions()['species']],
                'station_module_definitions' => [$this->content->stationModules(), $this->content->versions()['station_modules']],
                'technology_definitions' => [$this->content->technologies(), $this->content->versions()['technologies']],
                'ship_definitions' => [$this->content->ships(), $this->content->versions()['ships']],
            ];
            foreach ($sets as $table => [$items, $version]) {
                foreach ($items as $id => $def) {
                    $db->execute(
                        "INSERT INTO $table (id, version, data_json, updated_at) VALUES (?, ?, ?, ?)
                         ON CONFLICT (id) DO UPDATE SET version = excluded.version, data_json = excluded.data_json, updated_at = excluded.updated_at",
                        [$id, $version, json_encode($def, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), gmdate('c')],
                    );
                    $n++;
                }
            }
        });
        return $n;
    }
}
