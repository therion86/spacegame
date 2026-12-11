<?php

declare(strict_types=1);

namespace Aeternis\Application;

use Aeternis\Buildings\BuildQueueService;
use Aeternis\Domain\GameException;
use Aeternis\Fleets\FleetService;
use Aeternis\Research\ResearchService;
use Aeternis\Ships\ShipyardService;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\EventQueue;
use Aeternis\Simulation\GameClock;
use Aeternis\Universe\Coordinate;
use Aeternis\Universe\UniverseGenerator;

/**
 * Export und Import von Spielständen als versioniertes JSON.
 *
 * Beim Import werden alle Zeitstempel so verschoben, dass das Spiel exakt am
 * Exportzeitpunkt fortgesetzt wird. Jede Eingabe wird validiert; insbesondere
 * wird die Heimatplanetenzuordnung geprüft und kann nicht manipuliert werden.
 */
final class SaveGameTransfer
{
    public const FORMAT = 'aeternis-save';
    public const FORMAT_VERSION = 1;
    private const MAX_ITEMS = 50_000;

    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly UniverseGenerator $universe,
        private readonly GameClock $clock,
        private readonly EventQueue $events,
    ) {
    }

    /** @return array<string, mixed> */
    public function export(int $worldId): array
    {
        $world = $this->db->fetchOne('SELECT * FROM worlds WHERE id = ?', [$worldId]) ?? throw new GameException('NOT_FOUND', 'Spielstand nicht gefunden.', 404);
        $now = $this->clock->worldNowMs($world);
        $empires = $this->db->fetchAll('SELECT e.*, b.coord AS homeworld_coord FROM empires e LEFT JOIN celestial_bodies b ON b.id = e.homeworld_body_id WHERE e.world_id = ? ORDER BY e.id', [$worldId]);
        $colonies = $this->db->fetchAll('SELECT c.*, b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.world_id = ? ORDER BY c.id', [$worldId]);
        $out = [
            'format' => self::FORMAT,
            'format_version' => self::FORMAT_VERSION,
            'exported_at' => gmdate('c'),
            'world_time_ms' => $now,
            'content_versions' => $this->content->versions(),
            'world' => [
                'name' => $world['name'], 'seed' => (int) $world['seed'], 'generator_version' => (int) $world['generator_version'],
                'speed' => (int) $world['speed'], 'ai_difficulty' => $world['ai_difficulty'], 'status' => $world['status'],
            ],
            'empires' => [],
            'colonies' => [],
        ];
        foreach ($empires as $e) {
            $out['empires'][] = [
                'ref' => (int) $e['id'], 'name' => $e['name'], 'species_id' => $e['species_id'],
                'color_primary' => $e['color_primary'], 'color_secondary' => $e['color_secondary'],
                'flag' => json_decode((string) $e['flag_json'], true), 'is_player' => $e['user_id'] !== null && (int) $e['is_ai'] === 0,
                'is_ai' => (int) $e['is_ai'] === 1, 'ai_personality' => $e['ai_personality'], 'homeworld' => $e['homeworld_coord'],
                'credits' => $this->balances('empire', (int) $e['id']),
                'discovered' => array_column($this->db->fetchAll("SELECT coord FROM discovered_objects WHERE empire_id = ? AND object_type = 'system'", [(int) $e['id']]), 'coord'),
                'technologies' => array_map('intval', array_column($this->db->fetchAll('SELECT technology_id, level FROM empire_technologies WHERE empire_id = ?', [(int) $e['id']]), 'level', 'technology_id')),
                'research_orders' => $this->researchOrders((int) $e['id']),
            ];
        }
        foreach ($colonies as $c) {
            $out['colonies'][] = [
                'empire_ref' => (int) $c['empire_id'], 'coord' => $c['coord'], 'name' => $c['name'],
                'is_homeworld' => (int) $c['is_homeworld'] === 1, 'founded_at' => (int) $c['founded_at'],
                'last_settled_at' => (int) $c['last_settled_at'], 'development_stage' => (int) $c['development_stage'],
                'buildings' => array_column($this->db->fetchAll('SELECT building_id, level FROM building_instances WHERE colony_id = ?', [(int) $c['id']]), 'level', 'building_id'),
                'resources' => $this->balances('colony', (int) $c['id']),
                'build_orders' => array_map(static fn ($o) => [
                    'building_id' => $o['building_id'], 'target_level' => (int) $o['target_level'],
                    'start_at' => (int) $o['start_at'], 'finish_at' => (int) $o['finish_at'], 'cost' => json_decode((string) $o['cost_json'], true),
                ], $this->db->fetchAll("SELECT * FROM build_orders WHERE colony_id = ? AND status = 'pending' ORDER BY start_at, id", [(int) $c['id']])),
                'hangar' => array_map('intval', array_column($this->db->fetchAll('SELECT ship_id, count FROM ship_inventories WHERE colony_id = ? AND count > 0', [(int) $c['id']]), 'count', 'ship_id')),
                'ship_orders' => array_map(static fn ($o) => [
                    'ship_id' => $o['ship_id'], 'quantity' => (int) $o['quantity'], 'delivered' => (int) $o['delivered'],
                    'unit_ms' => (int) $o['unit_ms'], 'start_at' => (int) $o['start_at'], 'unit_cost' => json_decode((string) $o['unit_cost_json'], true),
                ], $this->db->fetchAll("SELECT * FROM ship_build_orders WHERE colony_id = ? AND status = 'pending' ORDER BY start_at, id", [(int) $c['id']])),
            ];
        }
        $out['fleets'] = $this->fleets($worldId);
        return $out;
    }

    /**
     * Flotten mit Schiffen, Fracht und aktiver Mission (Kolonien über Koordinaten).
     * @return list<array<string, mixed>>
     */
    private function fleets(int $worldId): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT * FROM fleets WHERE world_id = ? ORDER BY id', [$worldId]) as $f) {
            $m = $this->db->fetchOne("SELECT * FROM fleet_missions WHERE fleet_id = ? AND state IN ('outbound','returning')", [(int) $f['id']]);
            $out[] = [
                'empire_ref' => (int) $f['empire_id'],
                'name' => $f['name'],
                'status' => $f['status'],
                'location' => $f['location_coord'],
                'created_at' => (int) $f['created_at'],
                'units' => array_map('intval', array_column($this->db->fetchAll('SELECT ship_id, count FROM fleet_units WHERE fleet_id = ?', [(int) $f['id']]), 'count', 'ship_id')),
                'cargo' => $this->balances('fleet', (int) $f['id']),
                'mission' => $m === null ? null : [
                    'mission' => $m['mission'], 'state' => $m['state'], 'origin' => $m['origin_coord'], 'target' => $m['target_coord'],
                    'distance_ly' => (float) $m['distance_ly'], 'depart_at' => (int) $m['depart_at'], 'arrive_at' => (int) $m['arrive_at'],
                    'return_at' => $m['return_at'] === null ? null : (int) $m['return_at'],
                    'fuel' => json_decode((string) $m['fuel_json'], true), 'cargo' => json_decode((string) $m['cargo_json'], true),
                    'params' => json_decode((string) $m['params_json'], true),
                    'result' => $m['result_json'] === null ? null : json_decode((string) $m['result_json'], true),
                ],
            ];
        }
        return $out;
    }

    /**
     * Offene Forschungsaufträge; Buchungen je Kolonie über die Koordinate statt der internen ID.
     * @return list<array<string, mixed>>
     */
    private function researchOrders(int $empireId): array
    {
        $coords = array_column($this->db->fetchAll('SELECT c.id, b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.empire_id = ?', [$empireId]), 'coord', 'id');
        $out = [];
        foreach ($this->db->fetchAll("SELECT * FROM research_orders WHERE empire_id = ? AND status = 'pending' ORDER BY start_at, id", [$empireId]) as $o) {
            $debits = [];
            foreach ((array) json_decode((string) $o['debits_json'], true) as $cid => $amounts) {
                if (isset($coords[(int) $cid])) {
                    $debits[(string) $coords[(int) $cid]] = $amounts;
                }
            }
            $out[] = [
                'technology_id' => $o['technology_id'], 'target_level' => (int) $o['target_level'],
                'colony' => $o['colony_id'] !== null ? ($coords[(int) $o['colony_id']] ?? null) : null,
                'start_at' => (int) $o['start_at'], 'finish_at' => (int) $o['finish_at'],
                'cost' => json_decode((string) $o['cost_json'], true), 'debits' => $debits,
            ];
        }
        return $out;
    }

    /** @return array<string, int> */
    private function balances(string $type, int $id): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT resource_id, amount FROM resource_balances WHERE holder_type = ? AND holder_id = ?', [$type, $id]) as $r) {
            $out[$r['resource_id']] = (int) $r['amount'];
        }
        return $out;
    }

    /**
     * @param array<string, mixed> $data
     * @return int neue Welt-ID
     */
    public function import(int $userId, array $data): int
    {
        $this->validate($data);
        $nowReal = $this->clock->realNowMs();
        $shift = $nowReal - (int) $data['world_time_ms'];

        return $this->db->transaction(function () use ($userId, $data, $shift, $nowReal): int {
            $w = $data['world'];
            $worldId = $this->db->insert('worlds', [
                'user_id' => $userId, 'name' => mb_substr((string) $w['name'], 0, 40) . ' (Import)', 'seed' => (int) $w['seed'],
                'generator_version' => (int) $w['generator_version'], 'speed' => (int) $w['speed'],
                'ai_difficulty' => (string) $w['ai_difficulty'], 'dev_mode' => 0, 'time_offset_ms' => 0,
                'status' => (string) $w['status'], 'created_at' => gmdate('c'), 'last_played_at' => gmdate('c'),
            ]);
            $this->db->insert('simulation_state', ['world_id' => $worldId, 'last_processed_at' => $nowReal, 'events_processed' => 0, 'updated_at' => gmdate('c')]);
            $empireMap = [];
            $bodyIds = [];
            foreach ($data['empires'] as $e) {
                $empireMap[(int) $e['ref']] = $this->db->insert('empires', [
                    'world_id' => $worldId, 'user_id' => $e['is_player'] ? $userId : null, 'name' => (string) $e['name'],
                    'species_id' => (string) $e['species_id'], 'color_primary' => (string) $e['color_primary'],
                    'color_secondary' => (string) $e['color_secondary'], 'flag_json' => json_encode($e['flag'] ?? [], JSON_THROW_ON_ERROR),
                    'is_ai' => $e['is_ai'] ? 1 : 0, 'ai_personality' => $e['ai_personality'] ?? null, 'created_at' => gmdate('c'),
                ]);
                foreach ((array) ($e['credits'] ?? []) as $res => $amount) {
                    $this->db->insert('resource_balances', ['world_id' => $worldId, 'holder_type' => 'empire', 'holder_id' => $empireMap[(int) $e['ref']], 'resource_id' => $res, 'amount' => (int) $amount]);
                }
                foreach ((array) ($e['discovered'] ?? []) as $coord) {
                    $this->db->execute("INSERT OR IGNORE INTO discovered_objects (world_id, empire_id, object_type, coord, detail_level, discovered_at) VALUES (?, ?, 'system', ?, 1, ?)", [$worldId, $empireMap[(int) $e['ref']], (string) Coordinate::parse((string) $coord), $nowReal]);
                }
            }
            foreach ($data['colonies'] as $c) {
                $coord = Coordinate::parse((string) $c['coord']);
                $body = $this->universe->body((int) $w['seed'], $coord);
                $bodyId = $this->db->insert('celestial_bodies', [
                    'world_id' => $worldId, 'coord' => (string) $coord, 'galaxy' => $coord->galaxy, 'sector' => (int) $coord->sector,
                    'system' => (int) $coord->system, 'planet' => (int) $coord->planet, 'moon' => (int) ($coord->moon ?? 0),
                    'seed' => (int) $body['seed'], 'generator_version' => (int) $w['generator_version'], 'body_type' => (string) $body['type'], 'created_at' => gmdate('c'),
                ]);
                $bodyIds[(string) $coord] = $bodyId;
                $empireId = $empireMap[(int) $c['empire_ref']];
                $colonyId = $this->db->insert('colonies', [
                    'world_id' => $worldId, 'body_id' => $bodyId, 'empire_id' => $empireId, 'name' => mb_substr((string) $c['name'], 0, 40),
                    'is_homeworld' => $c['is_homeworld'] ? 1 : 0, 'founded_at' => (int) $c['founded_at'] + $shift,
                    'last_settled_at' => (int) $c['last_settled_at'] + $shift, 'development_stage' => max(1, min(8, (int) $c['development_stage'])),
                ]);
                foreach ((array) $c['buildings'] as $b => $lvl) {
                    $this->db->insert('building_instances', ['colony_id' => $colonyId, 'building_id' => $b, 'level' => (int) $lvl, 'enabled' => 1]);
                }
                foreach ((array) $c['resources'] as $res => $amount) {
                    $this->db->insert('resource_balances', ['world_id' => $worldId, 'holder_type' => 'colony', 'holder_id' => $colonyId, 'resource_id' => $res, 'amount' => (int) $amount]);
                }
                foreach ((array) ($c['build_orders'] ?? []) as $o) {
                    $orderId = $this->db->insert('build_orders', [
                        'world_id' => $worldId, 'colony_id' => $colonyId, 'building_id' => (string) $o['building_id'],
                        'target_level' => (int) $o['target_level'], 'status' => 'pending', 'start_at' => (int) $o['start_at'] + $shift,
                        'finish_at' => (int) $o['finish_at'] + $shift, 'cost_json' => json_encode($o['cost'], JSON_THROW_ON_ERROR), 'created_at' => $nowReal,
                    ]);
                    $ev = $this->events->schedule($worldId, BuildQueueService::EVENT, 'build_order', $orderId, (int) $o['finish_at'] + $shift, ['colony_id' => $colonyId], 100, 1, $nowReal);
                    $this->db->execute('UPDATE build_orders SET event_id = ? WHERE id = ?', [$ev, $orderId]);
                }
                foreach ((array) ($c['hangar'] ?? []) as $ship => $count) {
                    if ((int) $count > 0) {
                        $this->db->insert('ship_inventories', ['colony_id' => $colonyId, 'ship_id' => (string) $ship, 'count' => (int) $count]);
                    }
                }
                foreach ((array) ($c['ship_orders'] ?? []) as $o) {
                    $start = (int) $o['start_at'] + $shift;
                    $orderId = $this->db->insert('ship_build_orders', [
                        'world_id' => $worldId, 'colony_id' => $colonyId, 'ship_id' => (string) $o['ship_id'],
                        'quantity' => (int) $o['quantity'], 'delivered' => (int) $o['delivered'], 'unit_ms' => (int) $o['unit_ms'],
                        'unit_cost_json' => json_encode($o['unit_cost'], JSON_THROW_ON_ERROR), 'status' => 'pending',
                        'start_at' => $start, 'finish_at' => $start + (int) $o['quantity'] * (int) $o['unit_ms'], 'created_at' => $nowReal,
                    ]);
                    $next = $start + ((int) $o['delivered'] + 1) * (int) $o['unit_ms'];
                    $ev = $this->events->schedule($worldId, ShipyardService::EVENT, 'ship_build_order', $orderId, $next, ['colony_id' => $colonyId], 100, 1, $nowReal);
                    $this->db->execute('UPDATE ship_build_orders SET event_id = ? WHERE id = ?', [$ev, $orderId]);
                }
            }
            $colonyByCoord = array_column($this->db->fetchAll('SELECT c.id, b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.world_id = ?', [$worldId]), 'id', 'coord');
            foreach ($data['empires'] as $e) {
                $empireId = $empireMap[(int) $e['ref']];
                foreach ((array) ($e['technologies'] ?? []) as $tech => $lvl) {
                    $this->db->insert('empire_technologies', ['empire_id' => $empireId, 'technology_id' => (string) $tech, 'level' => (int) $lvl, 'researched_at' => $nowReal]);
                }
                foreach ((array) ($e['research_orders'] ?? []) as $o) {
                    $debits = [];
                    foreach ((array) ($o['debits'] ?? []) as $coord => $amounts) {
                        $cid = $colonyByCoord[(string) Coordinate::parse((string) $coord)] ?? null;
                        if ($cid !== null) {
                            $debits[(int) $cid] = (object) $amounts;
                        }
                    }
                    $orderColony = isset($o['colony']) ? ($colonyByCoord[(string) Coordinate::parse((string) $o['colony'])] ?? null) : null;
                    $orderId = $this->db->insert('research_orders', [
                        'world_id' => $worldId, 'empire_id' => $empireId, 'colony_id' => $orderColony,
                        'technology_id' => (string) $o['technology_id'], 'target_level' => (int) $o['target_level'], 'status' => 'pending',
                        'start_at' => (int) $o['start_at'] + $shift, 'finish_at' => (int) $o['finish_at'] + $shift,
                        'cost_json' => json_encode($o['cost'], JSON_THROW_ON_ERROR), 'debits_json' => json_encode((object) $debits, JSON_THROW_ON_ERROR),
                        'created_at' => $nowReal,
                    ]);
                    $ev = $this->events->schedule($worldId, ResearchService::EVENT, 'research_order', $orderId, (int) $o['finish_at'] + $shift, ['empire_id' => $empireId], 100, 1, $nowReal);
                    $this->db->execute('UPDATE research_orders SET event_id = ? WHERE id = ?', [$ev, $orderId]);
                }
            }
            foreach ((array) ($data['fleets'] ?? []) as $f) {
                $empireId = $empireMap[(int) $f['empire_ref']];
                $location = $f['location'] !== null ? (string) Coordinate::parse((string) $f['location']) : null;
                $colonyAt = $location !== null ? ($colonyByCoord[$location] ?? null) : null;
                if ($colonyAt !== null && (int) $this->db->fetchValue('SELECT empire_id FROM colonies WHERE id = ?', [(int) $colonyAt]) !== $empireId) {
                    $colonyAt = null;
                }
                $mission = $f['mission'] ?? null;
                $fleetId = $this->db->insert('fleets', [
                    'world_id' => $worldId, 'empire_id' => $empireId, 'name' => mb_substr((string) $f['name'], 0, 40),
                    'status' => $mission !== null ? 'in_flight' : 'docked',
                    'location_coord' => $mission !== null ? null : $location,
                    'colony_id' => $mission !== null ? null : $colonyAt,
                    'created_at' => (int) $f['created_at'] + $shift,
                ]);
                foreach ((array) $f['units'] as $ship => $count) {
                    $this->db->insert('fleet_units', ['fleet_id' => $fleetId, 'ship_id' => (string) $ship, 'count' => (int) $count]);
                }
                foreach ((array) ($f['cargo'] ?? []) as $res => $amount) {
                    if ((int) $amount > 0) {
                        $this->db->insert('resource_balances', ['world_id' => $worldId, 'holder_type' => 'fleet', 'holder_id' => $fleetId, 'resource_id' => (string) $res, 'amount' => (int) $amount]);
                    }
                }
                if ($mission !== null) {
                    $origin = (string) Coordinate::parse((string) $mission['origin']);
                    $returnAt = $mission['return_at'] !== null ? (int) $mission['return_at'] + $shift : null;
                    $missionId = $this->db->insert('fleet_missions', [
                        'world_id' => $worldId, 'empire_id' => $empireId, 'fleet_id' => $fleetId, 'mission' => (string) $mission['mission'],
                        'state' => (string) $mission['state'], 'origin_coord' => $origin, 'origin_colony_id' => $colonyByCoord[$origin] ?? null,
                        'target_coord' => (string) Coordinate::parse((string) $mission['target']), 'distance_ly' => (float) $mission['distance_ly'],
                        'depart_at' => (int) $mission['depart_at'] + $shift, 'arrive_at' => (int) $mission['arrive_at'] + $shift, 'return_at' => $returnAt,
                        'fuel_json' => json_encode((object) ($mission['fuel'] ?? []), JSON_THROW_ON_ERROR),
                        'cargo_json' => json_encode((object) ($mission['cargo'] ?? []), JSON_THROW_ON_ERROR),
                        'params_json' => json_encode((object) ($mission['params'] ?? []), JSON_THROW_ON_ERROR),
                        'result_json' => isset($mission['result']) ? json_encode($mission['result'], JSON_THROW_ON_ERROR) : null,
                        'created_at' => $nowReal,
                    ]);
                    $outbound = $mission['state'] === 'outbound';
                    $ev = $this->events->schedule(
                        $worldId,
                        $outbound ? FleetService::EVENT_ARRIVE : FleetService::EVENT_RETURN,
                        'fleet_mission',
                        $missionId,
                        $outbound ? (int) $mission['arrive_at'] + $shift : (int) $returnAt,
                        ['fleet_id' => $fleetId],
                        100,
                        1,
                        $nowReal,
                    );
                    $this->db->execute('UPDATE fleet_missions SET event_id = ? WHERE id = ?', [$ev, $missionId]);
                }
            }
            foreach ($data['empires'] as $e) {
                if (!empty($e['homeworld'])) {
                    $this->db->execute('UPDATE empires SET homeworld_body_id = ? WHERE id = ?', [$bodyIds[(string) Coordinate::parse((string) $e['homeworld'])], $empireMap[(int) $e['ref']]]);
                }
            }
            return $worldId;
        });
    }

    /** @param array<string, mixed> $d */
    private function validate(array $d): void
    {
        $fail = static fn (string $msg) => throw new GameException('INVALID_SAVE', 'Ungültiger Spielstand: ' . $msg, 422);
        if (($d['format'] ?? null) !== self::FORMAT || (int) ($d['format_version'] ?? 0) !== self::FORMAT_VERSION) {
            $fail('unbekanntes Format');
        }
        foreach (['world', 'empires', 'colonies'] as $k) {
            if (!isset($d[$k]) || !is_array($d[$k])) {
                $fail("Abschnitt $k fehlt");
            }
        }
        if (!is_int($d['world_time_ms'] ?? null)) {
            $fail('world_time_ms fehlt');
        }
        $w = $d['world'];
        if ((int) ($w['generator_version'] ?? 0) !== $this->universe->version()) {
            $fail('Generator-Version nicht unterstützt');
        }
        if (!in_array((int) ($w['speed'] ?? 0), (array) $this->content->balance('speeds'), true)) {
            $fail('Geschwindigkeit');
        }
        if (!in_array($w['status'] ?? '', ['setup', 'active'], true) || !in_array($w['ai_difficulty'] ?? '', WorldService::AI_DIFFICULTIES, true)) {
            $fail('Weltstatus');
        }
        if (!is_int($w['seed'] ?? null) || $w['seed'] < 1) {
            $fail('Seed');
        }
        if (count($d['empires']) > 64 || count($d['colonies']) > self::MAX_ITEMS) {
            $fail('zu viele Einträge');
        }
        $refs = [];
        $players = 0;
        foreach ($d['empires'] as $e) {
            if (!is_array($e) || !is_int($e['ref'] ?? null) || isset($refs[$e['ref']])) {
                $fail('Imperium-Referenz');
            }
            $refs[$e['ref']] = $e;
            if (!array_key_exists((string) ($e['species_id'] ?? ''), $this->content->species())) {
                $fail('Spezies');
            }
            foreach (['color_primary', 'color_secondary'] as $ck) {
                if (!preg_match('/^#[0-9a-f]{6}$/i', (string) ($e[$ck] ?? ''))) {
                    $fail('Farbe');
                }
            }
            $name = (string) ($e['name'] ?? '');
            if (mb_strlen($name) < 2 || mb_strlen($name) > 40 || preg_match('/[<>\x00-\x1F]/u', $name)) {
                $fail('Imperiumsname');
            }
            if (!empty($e['is_player'])) {
                $players++;
            }
            foreach ((array) ($e['credits'] ?? []) as $res => $amt) {
                if (!$this->content->hasResource((string) $res) || !is_int($amt) || $amt < 0) {
                    $fail('Credits');
                }
            }
            foreach ((array) ($e['technologies'] ?? []) as $tech => $lvl) {
                if (!$this->content->hasTechnology((string) $tech) || !is_int($lvl) || $lvl < 1 || $lvl > (int) $this->content->technology((string) $tech)['max_level']) {
                    $fail('Technologie');
                }
            }
            foreach ((array) ($e['research_orders'] ?? []) as $o) {
                if (!is_array($o) || !$this->content->hasTechnology((string) ($o['technology_id'] ?? '')) || !is_int($o['target_level'] ?? null)
                    || $o['target_level'] < 1 || $o['target_level'] > (int) $this->content->technology((string) $o['technology_id'])['max_level']
                    || !is_int($o['start_at'] ?? null) || !is_int($o['finish_at'] ?? null) || $o['finish_at'] < $o['start_at'] || !is_array($o['cost'] ?? null)) {
                    $fail('Forschungsauftrag');
                }
                foreach ((array) ($o['debits'] ?? []) as $coord => $amounts) {
                    try {
                        Coordinate::parse((string) $coord);
                    } catch (\Throwable) {
                        $fail('Forschungsbuchung');
                    }
                    foreach ((array) $amounts as $res => $amt) {
                        if (!$this->content->hasResource((string) $res) || !is_int($amt) || $amt < 0) {
                            $fail('Forschungsbuchung');
                        }
                    }
                }
            }
        }
        if ($players !== 1) {
            $fail('genau ein Spielerimperium erforderlich');
        }
        $coords = [];
        $homeworldColonies = [];
        foreach ($d['colonies'] as $c) {
            if (!is_array($c) || !isset($refs[$c['empire_ref'] ?? null])) {
                $fail('Kolonie ohne Imperium');
            }
            try {
                $coord = Coordinate::parse((string) ($c['coord'] ?? ''));
                $body = $this->universe->body((int) $w['seed'], $coord);
            } catch (\Throwable) {
                $fail('Koordinate existiert nicht');
            }
            if (!($body['colonizable'] ?? false)) {
                $fail('Himmelskörper nicht besiedelbar');
            }
            if (isset($coords[(string) $coord])) {
                $fail('doppelte Kolonie');
            }
            $coords[(string) $coord] = (int) $c['empire_ref'];
            if (!empty($c['is_homeworld'])) {
                if (isset($homeworldColonies[(int) $c['empire_ref']])) {
                    $fail('mehrere Heimatplaneten');
                }
                $homeworldColonies[(int) $c['empire_ref']] = (string) $coord;
            }
            foreach ((array) ($c['buildings'] ?? []) as $b => $lvl) {
                if (!$this->content->hasBuilding((string) $b) || !is_int($lvl) || $lvl < 0 || $lvl > (int) $this->content->building((string) $b)['max_level']) {
                    $fail('Gebäude');
                }
            }
            foreach ((array) ($c['resources'] ?? []) as $res => $amt) {
                if (!$this->content->hasResource((string) $res) || !is_int($amt) || $amt < 0 || $amt > PHP_INT_MAX / 4) {
                    $fail('Ressourcen');
                }
            }
            foreach (['founded_at', 'last_settled_at'] as $tk) {
                if (!is_int($c[$tk] ?? null) || $c[$tk] > $d['world_time_ms']) {
                    $fail('Zeitstempel');
                }
            }
            foreach ((array) ($c['build_orders'] ?? []) as $o) {
                if (!$this->content->hasBuilding((string) ($o['building_id'] ?? '')) || !is_int($o['start_at'] ?? null) || !is_int($o['finish_at'] ?? null) || $o['finish_at'] < $o['start_at'] || !is_array($o['cost'] ?? null)) {
                    $fail('Bauauftrag');
                }
            }
            foreach ((array) ($c['hangar'] ?? []) as $ship => $count) {
                if (!$this->content->hasShip((string) $ship) || !is_int($count) || $count < 0 || $count > 1_000_000) {
                    $fail('Hangar');
                }
            }
            $maxQty = (int) ((array) $this->content->balance('shipyard'))['max_quantity'];
            foreach ((array) ($c['ship_orders'] ?? []) as $o) {
                if (!is_array($o) || !$this->content->hasShip((string) ($o['ship_id'] ?? '')) || !is_int($o['quantity'] ?? null) || $o['quantity'] < 1 || $o['quantity'] > $maxQty
                    || !is_int($o['delivered'] ?? null) || $o['delivered'] < 0 || $o['delivered'] >= $o['quantity']
                    || !is_int($o['unit_ms'] ?? null) || $o['unit_ms'] < 1 || !is_int($o['start_at'] ?? null) || !is_array($o['unit_cost'] ?? null)) {
                    $fail('Werftauftrag');
                }
                foreach ($o['unit_cost'] as $res => $amt) {
                    if (!$this->content->hasResource((string) $res) || !is_int($amt) || $amt < 0) {
                        $fail('Werftauftrag');
                    }
                }
            }
        }
        // Heimatplaneten-Konsistenz: jedes gegründete Imperium besitzt genau seinen Heimatplaneten.
        foreach ($refs as $ref => $e) {
            $hw = $e['homeworld'] ?? null;
            if ($hw === null) {
                if (isset($homeworldColonies[$ref])) {
                    $fail('Heimatplanet ohne Zuordnung');
                }
                continue;
            }
            try {
                $hw = (string) Coordinate::parse((string) $hw);
            } catch (\Throwable) {
                $fail('Heimatplaneten-Koordinate');
            }
            if (($homeworldColonies[$ref] ?? null) !== $hw || ($coords[$hw] ?? null) !== $ref) {
                $fail('Heimatplanet gehört nicht dem ursprünglichen Imperium');
            }
        }
        if ($w['status'] === 'active' && $homeworldColonies === []) {
            $fail('aktive Welt ohne Heimatplanet');
        }
        // Flotten (optional, ab 0.5.0): Schiffe, Fracht und höchstens eine aktive Mission
        $fleets = $d['fleets'] ?? [];
        if (!is_array($fleets) || count($fleets) > self::MAX_ITEMS) {
            $fail('Flotten');
        }
        $coordOk = static function (mixed $v) use ($fail): string {
            try {
                return (string) Coordinate::parse((string) $v);
            } catch (\Throwable) {
                $fail('Flottenkoordinate');
            }
        };
        foreach ($fleets as $f) {
            if (!is_array($f) || !isset($refs[$f['empire_ref'] ?? null]) || !is_int($f['created_at'] ?? null)) {
                $fail('Flotte ohne Imperium');
            }
            $name = (string) ($f['name'] ?? '');
            if (mb_strlen($name) < 2 || mb_strlen($name) > 40 || preg_match('/[<>\x00-\x1F]/u', $name)) {
                $fail('Flottenname');
            }
            $units = $f['units'] ?? null;
            if (!is_array($units) || $units === []) {
                $fail('Flotte ohne Schiffe');
            }
            foreach ($units as $ship => $count) {
                if (!$this->content->hasShip((string) $ship) || !is_int($count) || $count < 1 || $count > 1_000_000) {
                    $fail('Flottenschiffe');
                }
            }
            foreach ((array) ($f['cargo'] ?? []) as $res => $amt) {
                if (!$this->content->hasResource((string) $res) || !is_int($amt) || $amt < 0 || $amt > PHP_INT_MAX / 4) {
                    $fail('Flottenfracht');
                }
            }
            $m = $f['mission'] ?? null;
            if ($m === null) {
                $coordOk($f['location'] ?? '');
                continue;
            }
            if (!is_array($m) || !in_array($m['mission'] ?? null, FleetService::MISSIONS, true) || !in_array($m['state'] ?? null, ['outbound', 'returning'], true)) {
                $fail('Flottenmission');
            }
            $coordOk($m['origin'] ?? '');
            $coordOk($m['target'] ?? '');
            if (!is_int($m['depart_at'] ?? null) || !is_int($m['arrive_at'] ?? null) || $m['arrive_at'] < $m['depart_at']
                || !is_numeric($m['distance_ly'] ?? null) || (float) $m['distance_ly'] < 0
                || ($m['state'] === 'returning' && (!is_int($m['return_at'] ?? null) || $m['return_at'] < $m['depart_at']))) {
                $fail('Flottenmission');
            }
            foreach (['fuel', 'cargo'] as $k) {
                foreach ((array) ($m[$k] ?? []) as $res => $amt) {
                    if (!$this->content->hasResource((string) $res) || !is_int($amt) || $amt < 0) {
                        $fail('Flottenmission');
                    }
                }
            }
            if (isset($m['params']['colony_name'])) {
                $cn = (string) $m['params']['colony_name'];
                if (mb_strlen($cn) < 2 || mb_strlen($cn) > 40 || preg_match('/[<>\x00-\x1F]/u', $cn)) {
                    $fail('Koloniename');
                }
            }
        }
    }
}
