<?php

declare(strict_types=1);

namespace Aeternis\Stations;

use Aeternis\Application\Notifier;
use Aeternis\Application\WorldService;
use Aeternis\Domain\Colony\ColonyService;
use Aeternis\Domain\GameException;
use Aeternis\Economy\ResourceLedger;
use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\EventHandler;
use Aeternis\Simulation\EventQueue;
use Aeternis\Universe\Coordinate;
use Aeternis\Universe\UniverseGenerator;

/**
 * Modulare Raumstationen (Spezifikation Abschnitte 18–20, docs/STATION_SYSTEM.md).
 *
 *  - Eine Station ist ein Graph aus Modulen: Der Kern sitzt im Ursprung, jedes weitere Modul hängt an
 *    einem freien Anschlusspunkt eines anderen Moduls. Lage und Drehung werden beim Anbau berechnet
 *    (StationGeometry) und gespeichert; der Server prüft Anschluss, Kollision, Plätze, Stufe, Forschung,
 *    Orbit und Bezahlung – die Vorschau im Client ist unverbindlich.
 *  - Bauaufträge laufen je Station nacheinander und enden mit dem Ereignis station.order_complete.
 *  - Energie: Erzeuger laufen immer; Verbraucher werden nach Priorität (StationCatalog::PRIORITY) versorgt,
 *    der Rest ist offline. Der Zustand wird nach jeder Änderung neu berechnet und gespeichert.
 *  - Förderanlagen füllen das Stationslager analytisch (wie Kolonien) bis zur Lagergrenze.
 */
final class StationService implements EventHandler
{
    public const EVENT = 'station.order_complete';

    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly UniverseGenerator $universe,
        private readonly ColonyService $colonies,
        private readonly ResourceLedger $ledger,
        private readonly EventQueue $events,
        private readonly Notifier $notifier,
        private readonly WorldService $worlds,
    ) {
    }

    // ================================================================== Regeln

    /** @return array<string, mixed> */
    private function cfg(): array
    {
        return (array) $this->content->balance('stations', []);
    }

    /** @return array<string, mixed> */
    public function tier(int $t): array
    {
        return (array) (((array) ($this->cfg()['tiers'] ?? []))[$t] ?? throw new GameException('MAX_TIER', 'Höchste Ausbaustufe erreicht.', 409));
    }

    public function maxTier(): int
    {
        return count((array) ($this->cfg()['tiers'] ?? []));
    }

    public function levelFactor(int $level): float
    {
        return 1.0 + $this->content->stationLevelGain() * max(0, $level - 1);
    }

    public function energy(string $defId, int $level): float
    {
        return round((float) $this->content->stationModule($defId)['energy'] * $this->levelFactor($level), 2);
    }

    public function stat(string $defId, int $level, string $key): float
    {
        return round((float) ($this->content->stationModule($defId)['stats'][$key] ?? 0) * $this->levelFactor($level), 2);
    }

    /** @return array<string, int> Kosten für Stufe $level (Milli) */
    public function levelCost(string $defId, int $level): array
    {
        $def = $this->content->stationModule($defId);
        $f = ((float) ($def['cost_factor'] ?? 1.6)) ** max(0, $level - 1);
        $out = [];
        foreach ((array) $def['cost'] as $res => $v) {
            $out[(string) $res] = Units::toMilli(max(1, round((float) $v * $f)));
        }
        return $out;
    }

    public function levelMs(string $defId, int $level, int $worldSpeed): int
    {
        $def = $this->content->stationModule($defId);
        $s = (float) $def['build_time'] * ((float) ($def['time_factor'] ?? 1.4)) ** max(0, $level - 1) / max(1, $worldSpeed);
        return max(1000, (int) round($s * 1000));
    }

    /**
     * Fehlende Voraussetzungen eines Moduls.
     * @param array<string, int> $techLevels
     * @return list<array{code:string, message:string}>
     */
    public function unmet(string $defId, array $techLevels, int $tier, string $orbitType): array
    {
        $def = $this->content->stationModule($defId);
        $out = [];
        if ($tier < (int) $def['tier']) {
            $out[] = ['code' => 'TIER_TOO_LOW', 'message' => sprintf('Ausbaustufe %d (%s) erforderlich', (int) $def['tier'], $this->tier((int) $def['tier'])['name'])];
        }
        foreach ((array) ($def['requires']['technologies'] ?? []) as $tech => $lvl) {
            if (($techLevels[$tech] ?? 0) < (int) $lvl) {
                $t = $this->content->technology((string) $tech);
                $out[] = ['code' => 'REQUIRES_TECHNOLOGY', 'message' => (int) $t['max_level'] > 1
                    ? sprintf('Forschung „%s“ Stufe %d erforderlich', $t['name'], $lvl)
                    : sprintf('Forschung „%s“ erforderlich', $t['name'])];
            }
        }
        if (isset($def['orbit']) && !in_array($orbitType, (array) $def['orbit'], true)) {
            $out[] = ['code' => 'ORBIT_UNSUITABLE', 'message' => 'Nur im Orbit passender Himmelskörper nutzbar'];
        }
        return $out;
    }

    // ================================================================== Lesen

    /** @return array<string, mixed> */
    public function row(int $stationId): array
    {
        $row = $this->db->fetchOne(
            'SELECT s.*, w.seed AS world_seed, w.speed AS world_speed, e.species_id, e.color_primary, e.color_secondary, e.user_id AS owner_user_id,
                    b.body_type AS orbit_type
               FROM stations s
               JOIN worlds w ON w.id = s.world_id
               JOIN empires e ON e.id = s.empire_id
               LEFT JOIN celestial_bodies b ON b.id = s.orbit_body_id
              WHERE s.id = ?',
            [$stationId],
        );
        if ($row === null) {
            throw new GameException('NOT_FOUND', 'Station nicht gefunden.', 404);
        }
        return $row;
    }

    /** @return list<array<string, mixed>> */
    public function modules(int $stationId): array
    {
        return $this->db->fetchAll('SELECT * FROM station_module_instances WHERE station_id = ? ORDER BY id', [$stationId]);
    }

    /**
     * Betriebszustand je Modul nach Energiepriorität.
     * @param list<array<string, mixed>> $modules
     * @return array{status: array<int, string>, supply: float, demand: float, unpowered: float}
     */
    public function operation(array $modules): array
    {
        $status = [];
        $supply = 0.0;
        $consumers = [];
        foreach ($modules as $m) {
            $id = (int) $m['id'];
            if ($m['construction_status'] !== 'complete') {
                $status[$id] = 'building';
                continue;
            }
            if ($m['operational_status'] === 'disabled') {
                $status[$id] = 'disabled';
                continue;
            }
            $e = $this->energy((string) $m['module_definition_id'], (int) $m['module_level']);
            if ($e >= 0) {
                $supply += $e;
                $status[$id] = 'online';
            } else {
                $consumers[] = [$id, -$e, StationCatalog::PRIORITY[$this->content->stationModule((string) $m['module_definition_id'])['category']] ?? 9];
            }
        }
        usort($consumers, static fn (array $a, array $b): int => [$a[2], $a[0]] <=> [$b[2], $b[0]]);
        $left = $supply;
        $demand = 0.0;
        $unpowered = 0.0;
        foreach ($consumers as [$id, $need]) {
            if ($need <= $left + 1e-9) {
                $left -= $need;
                $demand += $need;
                $status[$id] = 'online';
            } else {
                $unpowered += $need;
                $status[$id] = 'offline';
            }
        }
        return ['status' => $status, 'supply' => round($supply, 2), 'demand' => round($demand, 2), 'unpowered' => round($unpowered, 2)];
    }

    /**
     * Kennwerte der Station.
     * @param array<string, mixed> $station
     * @param list<array<string, mixed>> $modules
     * @return array<string, mixed>
     */
    public function stats(array $station, array $modules): array
    {
        $op = $this->operation($modules);
        $slots = 0;
        $s = ['storage' => 0.0, 'docking' => 0.0, 'defense' => 0.0, 'shield' => 0.0, 'sensor' => 0.0];
        $structure = 0;
        $production = [];
        $demandAll = 0.0;
        foreach ($modules as $m) {
            $def = $this->content->stationModule((string) $m['module_definition_id']);
            $slots += (int) $def['slots'];
            $id = (int) $m['id'];
            $level = (int) $m['module_level'];
            if ($op['status'][$id] === 'building') {
                continue;
            }
            $structure += (int) round((int) $def['structure'] * $this->levelFactor($level));
            $e = $this->energy((string) $m['module_definition_id'], $level);
            if ($e < 0 && $op['status'][$id] !== 'disabled') {
                $demandAll -= $e;
            }
            if ($op['status'][$id] !== 'online') {
                continue;
            }
            foreach (array_keys($s) as $k) {
                $s[$k] += $this->stat((string) $m['module_definition_id'], $level, $k);
            }
            foreach ((array) ($def['produces'] ?? []) as $res => $v) {
                $production[(string) $res] = round(($production[(string) $res] ?? 0) + (float) $v * $this->levelFactor($level), 2);
            }
        }
        $tier = (int) $station['tier'];
        return [
            'energy' => ['supply' => $op['supply'], 'demand' => round($demandAll, 2), 'balance' => round($op['supply'] - $demandAll, 2), 'unpowered' => $op['unpowered']],
            'slots' => ['used' => $slots, 'max' => (int) $this->tier($tier)['slots']],
            'storage' => $s['storage'],
            'docking' => (int) round($s['docking']),
            'defense' => $s['defense'],
            'shield' => $s['shield'],
            'sensor' => (int) round($s['sensor']),
            'structure' => $structure,
            'production' => $production,
            'status' => $op['status'],
        ];
    }

    /**
     * Schreibt das Stationslager bis $toMs fort (Förderung bis zur Lagergrenze, Gewinne abgerundet).
     * @return array<string, int>
     */
    public function settle(int $stationId, int $toMs): array
    {
        $station = $this->row($stationId);
        $stocks = $this->ledger->stocks('station', $stationId);
        $from = (int) $station['last_settled_at'];
        if ($toMs <= $from) {
            return $stocks;
        }
        $next = $this->advance($station, $stocks, $from, $toMs);
        $this->ledger->store((int) $station['world_id'], 'station', $stationId, $next, $stocks);
        $this->db->execute('UPDATE stations SET last_settled_at = ? WHERE id = ?', [$toMs, $stationId]);
        return $next;
    }

    /**
     * @param array<string, mixed> $station
     * @param array<string, int> $stocks
     * @return array<string, int>
     */
    private function advance(array $station, array $stocks, int $from, int $to): array
    {
        $stats = $this->stats($station, $this->modules((int) $station['id']));
        $cap = Units::toMilli($stats['storage']);
        foreach ($stats['production'] as $res => $perHour) {
            $have = $stocks[$res] ?? 0;
            if ($have >= $cap) {
                continue;
            }
            $gain = intdiv(Units::toMilli($perHour) * ($to - $from), 3_600_000);
            $stocks[$res] = min($cap, $have + $gain);
        }
        return $stocks;
    }

    /** @return array<string, int> Lager zu $nowMs ohne Schreibzugriff */
    public function projection(int $stationId, int $nowMs): array
    {
        $station = $this->row($stationId);
        $from = (int) $station['last_settled_at'];
        return $this->advance($station, $this->ledger->stocks('station', $stationId), $from, max($from, $nowMs));
    }

    /**
     * Weltlage aller Module (aus den gespeicherten Werten).
     * @param array<string, mixed> $m
     * @return array{r:list<list<int>>, t:array{0:float,1:float,2:float}}
     */
    private function transform(array $m): array
    {
        return [
            'r' => StationGeometry::fromEuler([(float) $m['rotation_x'], (float) $m['rotation_y'], (float) $m['rotation_z']]),
            't' => [(float) $m['position_x'], (float) $m['position_y'], (float) $m['position_z']],
        ];
    }

    /**
     * Freie Anschlusspunkte aller Module in Stationskoordinaten.
     * @param list<array<string, mixed>> $modules
     * @return list<array<string, mixed>>
     */
    public function freePoints(array $modules): array
    {
        $used = [];
        foreach ($modules as $m) {
            if ($m['parent_module_id'] !== null) {
                $used[(int) $m['parent_module_id'] . ':' . $m['connection_point_id']] = true;
                $used[(int) $m['id'] . ':' . $m['attach_point_id']] = true;
            }
        }
        $out = [];
        foreach ($modules as $m) {
            $tr = $this->transform($m);
            foreach ($this->content->stationModule((string) $m['module_definition_id'])['connection_points'] as $p) {
                if (isset($used[(int) $m['id'] . ':' . $p['id']])) {
                    continue;
                }
                $w = StationGeometry::pointWorld($tr['r'], $tr['t'], $p);
                $out[] = ['module_id' => (int) $m['id'], 'point_id' => (string) $p['id'], 'type' => $p['type'], 'pos' => $w['pos'], 'normal' => $w['normal']];
            }
        }
        return $out;
    }

    /**
     * Prüft die Platzierung eines neuen Moduls (ohne Schreibzugriff).
     * @param array<string, mixed> $station
     * @param list<array<string, mixed>> $modules
     * @return array{r:list<list<int>>, t:array{0:float,1:float,2:float}, euler:array{0:int,1:int,2:int}, attach:string}
     */
    public function placement(array $station, array $modules, string $defId, int $parentId, string $pointId, ?string $attachId, int $roll): array
    {
        if (!$this->content->hasStationModule($defId)) {
            throw new GameException('UNKNOWN_MODULE', 'Unbekanntes Stationsmodul.', 422);
        }
        $def = $this->content->stationModule($defId);
        if ($def['type'] === 'core') {
            throw new GameException('CORE_UNIQUE', 'Eine Station hat genau einen Kern.', 422);
        }
        if ($roll < 0 || $roll > 3) {
            throw new GameException('VALIDATION', 'Drehung muss 0 bis 3 Vierteldrehungen sein.', 422);
        }
        $byId = [];
        foreach ($modules as $m) {
            $byId[(int) $m['id']] = $m;
        }
        $parent = $byId[$parentId] ?? throw new GameException('INVALID_PARENT', 'Das Elternmodul gehört nicht zu dieser Station.', 422);
        $parentDef = $this->content->stationModule((string) $parent['module_definition_id']);
        $pp = null;
        foreach ($parentDef['connection_points'] as $p) {
            if ($p['id'] === $pointId) {
                $pp = $p;
            }
        }
        if ($pp === null) {
            throw new GameException('UNKNOWN_POINT', 'Diesen Anschlusspunkt gibt es am Elternmodul nicht.', 422);
        }
        foreach ($modules as $m) {
            if (((int) $m['parent_module_id'] === $parentId && $m['connection_point_id'] === $pointId)
                || ((int) $m['id'] === $parentId && $m['attach_point_id'] === $pointId)) {
                throw new GameException('POINT_OCCUPIED', 'Dieser Anschlusspunkt ist bereits belegt.', 409);
            }
        }
        $cp = null;
        foreach ($def['connection_points'] as $p) {
            if ($attachId === null || $p['id'] === $attachId) {
                $cp = $p;
                break;
            }
        }
        if ($cp === null) {
            throw new GameException('UNKNOWN_POINT', 'Diesen Anschlusspunkt hat das neue Modul nicht.', 422);
        }
        if ($cp['type'] !== $pp['type']) {
            throw new GameException('INCOMPATIBLE_CONNECTION', 'Die Anschlusstypen passen nicht zusammen.', 422);
        }
        $ptr = $this->transform($parent);
        $placed = StationGeometry::place($ptr['r'], $ptr['t'], $pp, $cp, $roll);
        $box = StationGeometry::aabb($placed['r'], $placed['t'], $def['dimensions']);
        $hits = [];
        foreach ($modules as $m) {
            $tr = $this->transform($m);
            if (StationGeometry::overlaps($box, StationGeometry::aabb($tr['r'], $tr['t'], $this->content->stationModule((string) $m['module_definition_id'])['dimensions']))) {
                $hits[] = (int) $m['id'];
            }
        }
        if ($hits !== []) {
            throw new GameException('COLLISION', 'Das Modul würde andere Module durchdringen.', 422, ['modules' => $hits]);
        }
        $slots = 0;
        foreach ($modules as $m) {
            $slots += (int) $this->content->stationModule((string) $m['module_definition_id'])['slots'];
        }
        $max = (int) $this->tier((int) $station['tier'])['slots'];
        if ($slots + (int) $def['slots'] > $max) {
            throw new GameException('SLOTS_EXCEEDED', sprintf('Nicht genug Modulplätze (%d von %d belegt, Modul braucht %d).', $slots, $max, (int) $def['slots']), 422);
        }
        $unmet = $this->unmet($defId, $this->colonies->technologyLevels((int) $station['empire_id']), (int) $station['tier'], (string) ($station['orbit_type'] ?? ''));
        if ($unmet !== []) {
            throw new GameException('REQUIREMENTS_NOT_MET', 'Voraussetzungen nicht erfüllt.', 422, ['unmet' => $unmet]);
        }
        return $placed + ['euler' => StationGeometry::toEuler($placed['r']), 'attach' => (string) $cp['id']];
    }

    // ================================================================== Bezahlen und Warteschlange

    /**
     * Zahler eines Auftrags: das Stationslager oder eine eigene Kolonie im selben Sternsystem.
     * @param array<string, mixed> $station
     * @return array{type:string, id:int, name:string}
     */
    private function payer(array $station, mixed $payer): array
    {
        if ($payer === null || $payer === 'station') {
            return ['type' => 'station', 'id' => (int) $station['id'], 'name' => 'Stationslager'];
        }
        $colonyId = is_array($payer) ? (int) ($payer['colony_id'] ?? 0) : (int) $payer;
        $row = $this->db->fetchOne(
            'SELECT c.id, c.name, b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.id = ? AND c.empire_id = ?',
            [$colonyId, (int) $station['empire_id']],
        );
        if ($row === null || (string) Coordinate::parse((string) $row['coord'])->systemCoord() !== (string) Coordinate::parse((string) $station['coord'])->systemCoord()) {
            throw new GameException('INVALID_PAYER', 'Bezahlen können nur die Station selbst oder eigene Kolonien im selben Sternsystem.', 422);
        }
        return ['type' => 'colony', 'id' => (int) $row['id'], 'name' => (string) $row['name']];
    }

    /**
     * @param array{type:string, id:int, name:string} $payer
     * @return array<string, int>
     */
    private function payerStocks(array $payer, int $nowMs): array
    {
        return $payer['type'] === 'station' ? $this->projection($payer['id'], $nowMs) : $this->colonies->projection($payer['id'], $nowMs)['stocks'];
    }

    /**
     * Mögliche Zahler mit Vorräten (für die Oberfläche).
     * @param array<string, mixed> $station
     * @return list<array<string, mixed>>
     */
    private function payers(array $station, int $nowMs): array
    {
        $out = [['type' => 'station', 'id' => (int) $station['id'], 'name' => 'Stationslager', 'stocks' => array_map(static fn (int $v) => Units::toUnits($v), $this->projection((int) $station['id'], $nowMs))]];
        $sys = (string) Coordinate::parse((string) $station['coord'])->systemCoord();
        foreach ($this->db->fetchAll(
            'SELECT c.id, c.name FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.empire_id = ? AND b.coord LIKE ? ORDER BY c.id',
            [(int) $station['empire_id'], $sys . '/%'],
        ) as $c) {
            $out[] = ['type' => 'colony', 'id' => (int) $c['id'], 'name' => $c['name'], 'stocks' => array_map(static fn (int $v) => Units::toUnits($v), $this->colonies->projection((int) $c['id'], $nowMs)['stocks'])];
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    public function pending(int $stationId): array
    {
        return $this->db->fetchAll("SELECT * FROM station_orders WHERE station_id = ? AND status = 'pending' ORDER BY start_at, id", [$stationId]);
    }

    /**
     * Gemeinsame Prüfung und Terminierung eines kostenpflichtigen Auftrags.
     * @param array<string, mixed> $station
     * @param array<string, int> $cost
     * @return array{payer:array{type:string,id:int,name:string}, start:int, finish:int, missing:array<string,float>}
     */
    private function schedule(array $station, array $cost, int $durationMs, mixed $payer, int $nowMs): array
    {
        $p = $this->payer($station, $payer);
        $pending = $this->pending((int) $station['id']);
        $max = (int) ($this->cfg()['queue_max'] ?? 3);
        if (count($pending) >= $max) {
            throw new GameException('QUEUE_FULL', "Die Bauwarteschlange der Station ist voll (maximal $max Aufträge).", 409);
        }
        $start = $nowMs;
        foreach ($pending as $o) {
            $start = max($start, (int) $o['finish_at']);
        }
        $have = $this->payerStocks($p, $nowMs);
        $missing = [];
        foreach ($cost as $res => $v) {
            if (($have[$res] ?? 0) < $v) {
                $missing[$res] = Units::toUnits($v - ($have[$res] ?? 0));
            }
        }
        return ['payer' => $p, 'start' => $start, 'finish' => $start + $durationMs, 'missing' => $missing];
    }

    /**
     * @param array<string, mixed> $station
     * @param array{payer:array{type:string,id:int,name:string}, start:int, finish:int, missing:array<string,float>} $s
     * @param array<string, int> $cost
     */
    private function enqueue(array $station, array $s, string $kind, ?int $moduleId, int $level, array $cost, int $nowMs): int
    {
        if ($s['missing'] !== []) {
            throw new GameException('INSUFFICIENT_RESOURCES', 'Nicht genügend Ressourcen beim Zahler.', 422, ['missing' => $s['missing']]);
        }
        $worldId = (int) $station['world_id'];
        if ($s['payer']['type'] === 'station') {
            $this->settle($s['payer']['id'], $nowMs);
        } else {
            $this->colonies->settle($s['payer']['id'], $nowMs);
        }
        $orderId = $this->db->insert('station_orders', [
            'world_id' => $worldId,
            'station_id' => (int) $station['id'],
            'kind' => $kind,
            'module_instance_id' => $moduleId,
            'target_level' => $level,
            'payer_type' => $s['payer']['type'],
            'payer_id' => $s['payer']['id'],
            'cost_json' => json_encode((object) $cost, JSON_THROW_ON_ERROR),
            'status' => 'pending',
            'start_at' => $s['start'],
            'finish_at' => $s['finish'],
            'created_at' => $nowMs,
        ]);
        if ($cost !== []) {
            $this->ledger->debit($worldId, $s['payer']['type'], $s['payer']['id'], $cost, 'station_order', 'station_order', $orderId, $nowMs);
        }
        $eventId = $this->events->schedule($worldId, self::EVENT, 'station_order', $orderId, $s['finish'], ['station_id' => (int) $station['id']], 100, 1, $nowMs);
        $this->db->execute('UPDATE station_orders SET event_id = ? WHERE id = ?', [$eventId, $orderId]);
        return $orderId;
    }

    // ================================================================== Schreiben

    /**
     * Vorschau eines Anbaus mit Kosten, Zeit, Zahler und Auswirkung auf die Kennwerte.
     * @param array<string, mixed> $in module_id, parent_id, point_id, attach_point_id?, roll?, payer?
     * @return array<string, mixed>
     */
    public function planModule(int $stationId, array $in, int $nowMs): array
    {
        $station = $this->row($stationId);
        $modules = $this->modules($stationId);
        $defId = (string) ($in['module_id'] ?? '');
        $placed = $this->placement($station, $modules, $defId, (int) ($in['parent_id'] ?? 0), (string) ($in['point_id'] ?? ''),
            isset($in['attach_point_id']) && is_string($in['attach_point_id']) ? $in['attach_point_id'] : null, (int) ($in['roll'] ?? 0));
        $cost = $this->levelCost($defId, 1);
        $s = $this->schedule($station, $cost, $this->levelMs($defId, 1, (int) $station['world_speed']), $in['payer'] ?? null, $nowMs);
        $before = $this->stats($station, $modules);
        $after = $this->stats($station, array_merge($modules, [[
            'id' => PHP_INT_MAX, 'module_definition_id' => $defId, 'module_level' => 1,
            'construction_status' => 'complete', 'operational_status' => 'online',
        ]]));
        $warnings = [];
        if ($after['energy']['unpowered'] > 0) {
            $warnings[] = sprintf('Energiemangel nach Fertigstellung: %s Einheiten Bedarf bleiben unversorgt, Module mit niedriger Priorität gehen offline.', number_format($after['energy']['unpowered'], 0, ',', '.'));
        }
        return [
            'module_id' => $defId,
            'name' => $this->content->stationModule($defId)['name'],
            'position' => $placed['t'],
            'rotation' => $placed['euler'],
            'attach_point_id' => $placed['attach'],
            'cost' => array_map(static fn (int $v) => Units::toUnits($v), $cost),
            'duration_ms' => $s['finish'] - $s['start'],
            'start_at' => $s['start'],
            'finish_at' => $s['finish'],
            'payer' => $s['payer'],
            'missing' => $s['missing'],
            'before' => $this->publicStats($before),
            'after' => $this->publicStats($after),
            'warnings' => $warnings,
            'can_build' => $s['missing'] === [],
        ];
    }

    /**
     * @param array<string, mixed> $in
     * @return array<string, mixed>
     */
    public function buildModule(int $stationId, array $in, int $nowMs): array
    {
        return $this->db->transaction(function () use ($stationId, $in, $nowMs): array {
            $plan = $this->planModule($stationId, $in, $nowMs);
            $station = $this->row($stationId);
            $this->settle($stationId, $nowMs);
            $moduleId = $this->db->insert('station_module_instances', [
                'station_id' => $stationId,
                'module_definition_id' => $plan['module_id'],
                'parent_module_id' => (int) $in['parent_id'],
                'connection_point_id' => (string) $in['point_id'],
                'attach_point_id' => $plan['attach_point_id'],
                'roll' => (int) ($in['roll'] ?? 0),
                'position_x' => $plan['position'][0], 'position_y' => $plan['position'][1], 'position_z' => $plan['position'][2],
                'rotation_x' => $plan['rotation'][0], 'rotation_y' => $plan['rotation'][1], 'rotation_z' => $plan['rotation'][2],
                'module_level' => 1,
                'construction_status' => 'building',
                'operational_status' => 'offline',
            ]);
            $s = $this->schedule($station, $this->levelCost($plan['module_id'], 1), (int) $plan['duration_ms'], $in['payer'] ?? null, $nowMs);
            $orderId = $this->enqueue($station, $s, 'build', $moduleId, 1, $this->levelCost($plan['module_id'], 1), $nowMs);
            $this->recompute($stationId);
            return ['order_id' => $orderId, 'module_instance_id' => $moduleId] + $plan;
        });
    }

    /** @return array<string, mixed> */
    public function upgradeModule(int $stationId, int $moduleId, mixed $payer, int $nowMs, bool $dryRun = false): array
    {
        $run = function () use ($stationId, $moduleId, $payer, $nowMs, $dryRun): array {
            $station = $this->row($stationId);
            $m = $this->module($stationId, $moduleId);
            $defId = (string) $m['module_definition_id'];
            $def = $this->content->stationModule($defId);
            if ($m['construction_status'] !== 'complete') {
                throw new GameException('MODULE_BUSY', 'Das Modul ist noch im Bau.', 409);
            }
            if ($this->db->fetchValue("SELECT 1 FROM station_orders WHERE module_instance_id = ? AND status = 'pending'", [$moduleId])) {
                throw new GameException('MODULE_BUSY', 'Für dieses Modul läuft bereits ein Auftrag.', 409);
            }
            $level = (int) $m['module_level'] + 1;
            if ($level > (int) $def['max_level']) {
                throw new GameException('MAX_LEVEL', 'Höchste Modulstufe erreicht.', 409);
            }
            $unmet = $this->unmet($defId, $this->colonies->technologyLevels((int) $station['empire_id']), (int) $station['tier'], (string) ($station['orbit_type'] ?? ''));
            if ($unmet !== []) {
                throw new GameException('REQUIREMENTS_NOT_MET', 'Voraussetzungen nicht erfüllt.', 422, ['unmet' => $unmet]);
            }
            $cost = $this->levelCost($defId, $level);
            $s = $this->schedule($station, $cost, $this->levelMs($defId, $level, (int) $station['world_speed']), $payer, $nowMs);
            $out = ['module_instance_id' => $moduleId, 'level' => $level, 'cost' => array_map(static fn (int $v) => Units::toUnits($v), $cost),
                'duration_ms' => $s['finish'] - $s['start'], 'finish_at' => $s['finish'], 'payer' => $s['payer'], 'missing' => $s['missing']];
            if ($dryRun) {
                return $out;
            }
            return ['order_id' => $this->enqueue($station, $s, 'upgrade', $moduleId, $level, $cost, $nowMs)] + $out;
        };
        return $dryRun ? $run() : $this->db->transaction($run);
    }

    /** @return array<string, mixed> */
    public function upgradeTier(int $stationId, mixed $payer, int $nowMs): array
    {
        return $this->db->transaction(function () use ($stationId, $payer, $nowMs): array {
            $station = $this->row($stationId);
            $info = $this->nextTier($station);
            if ($info === null) {
                throw new GameException('MAX_TIER', 'Höchste Ausbaustufe erreicht.', 409);
            }
            if ($info['busy']) {
                throw new GameException('MODULE_BUSY', 'Der Ausbau der Station läuft bereits.', 409);
            }
            if ($info['unmet'] !== []) {
                throw new GameException('REQUIREMENTS_NOT_MET', 'Voraussetzungen nicht erfüllt.', 422, ['unmet' => $info['unmet']]);
            }
            $cost = array_map(static fn ($v) => Units::toMilli((float) $v), $info['_cost']);
            $s = $this->schedule($station, $cost, $info['duration_ms'], $payer, $nowMs);
            $orderId = $this->enqueue($station, $s, 'tier', null, $info['tier'], $cost, $nowMs);
            return ['order_id' => $orderId, 'tier' => $info['tier'], 'finish_at' => $s['finish']];
        });
    }

    /**
     * @param array<string, mixed> $station
     * @return array<string, mixed>|null
     */
    private function nextTier(array $station): ?array
    {
        $t = (int) $station['tier'] + 1;
        if ($t > $this->maxTier()) {
            return null;
        }
        $def = $this->tier($t);
        $levels = $this->colonies->technologyLevels((int) $station['empire_id']);
        $unmet = [];
        if (($levels['station_engineering'] ?? 0) < $t) {
            $unmet[] = ['code' => 'REQUIRES_TECHNOLOGY', 'message' => sprintf('Forschung „%s“ Stufe %d erforderlich', $this->content->technology('station_engineering')['name'], $t)];
        }
        if ($this->db->fetchValue("SELECT 1 FROM station_module_instances WHERE station_id = ? AND module_definition_id = ? AND construction_status <> 'complete'", [(int) $station['id'], StationCatalog::core($this->content->stationModules())])) {
            $unmet[] = ['code' => 'CORE_BUILDING', 'message' => 'Der Stationskern ist noch im Bau'];
        }
        return [
            'tier' => $t,
            'name' => $def['name'],
            'slots' => (int) $def['slots'],
            'cost' => (array) $def['cost'],
            '_cost' => (array) $def['cost'],
            'duration_ms' => max(1000, (int) round((float) $def['time'] * 1000 / max(1, (int) $station['world_speed']))),
            'unmet' => $unmet,
            'busy' => (bool) $this->db->fetchValue("SELECT 1 FROM station_orders WHERE station_id = ? AND kind = 'tier' AND status = 'pending'", [(int) $station['id']]),
        ];
    }

    /** Ein- oder Ausschalten eines fertigen Moduls durch den Spieler. */
    public function toggle(int $stationId, int $moduleId, bool $enabled, int $nowMs): void
    {
        $this->db->transaction(function () use ($stationId, $moduleId, $enabled, $nowMs): void {
            $m = $this->module($stationId, $moduleId);
            if ($m['construction_status'] !== 'complete') {
                throw new GameException('MODULE_BUSY', 'Das Modul ist noch im Bau.', 409);
            }
            if ($this->content->stationModule((string) $m['module_definition_id'])['type'] === 'core') {
                throw new GameException('CORE_REQUIRED', 'Der Stationskern lässt sich nicht abschalten.', 422);
            }
            $this->settle($stationId, $nowMs);
            $this->db->execute('UPDATE station_module_instances SET operational_status = ? WHERE id = ?', [$enabled ? 'offline' : 'disabled', $moduleId]);
            $this->recompute($stationId);
        });
    }

    /**
     * Abbau eines fertigen Moduls ohne angebaute Module; Teilerstattung ins Stationslager.
     * @return array<string, mixed>
     */
    public function demolish(int $stationId, int $moduleId, int $nowMs): array
    {
        return $this->db->transaction(function () use ($stationId, $moduleId, $nowMs): array {
            $station = $this->row($stationId);
            $m = $this->module($stationId, $moduleId);
            $defId = (string) $m['module_definition_id'];
            if ($this->content->stationModule($defId)['type'] === 'core') {
                throw new GameException('CORE_REQUIRED', 'Der Stationskern kann nicht abgebaut werden.', 422);
            }
            if ($m['construction_status'] !== 'complete' || $this->db->fetchValue("SELECT 1 FROM station_orders WHERE module_instance_id = ? AND status = 'pending'", [$moduleId])) {
                throw new GameException('MODULE_BUSY', 'Für dieses Modul läuft ein Auftrag.', 409);
            }
            if ($this->db->fetchValue('SELECT 1 FROM station_module_instances WHERE parent_module_id = ?', [$moduleId])) {
                throw new GameException('HAS_CHILDREN', 'Zuerst die daran angebauten Module abbauen – die Station muss zusammenhängen.', 409);
            }
            $share = (float) ($this->cfg()['demolish_refund'] ?? 0.5);
            $refund = [];
            for ($l = 1; $l <= (int) $m['module_level']; $l++) {
                foreach ($this->levelCost($defId, $l) as $res => $v) {
                    $refund[$res] = ($refund[$res] ?? 0) + (int) floor($v * $share);
                }
            }
            $this->settle($stationId, $nowMs);
            $this->db->execute('DELETE FROM station_module_instances WHERE id = ?', [$moduleId]);
            $this->ledger->credit((int) $station['world_id'], 'station', $stationId, $refund, 'station_demolish', 'station_module', $moduleId, $nowMs);
            $this->recompute($stationId);
            return ['refund' => array_map(static fn (int $v) => Units::toUnits($v), $refund)];
        });
    }

    /**
     * Storniert den letzten Auftrag: unbegonnen voll, begonnen zu refund_in_progress an den Zahler.
     * @return array<string, mixed>
     */
    public function cancel(int $stationId, int $orderId, int $nowMs): array
    {
        return $this->db->transaction(function () use ($stationId, $orderId, $nowMs): array {
            $o = $this->db->fetchOne("SELECT * FROM station_orders WHERE id = ? AND station_id = ? AND status = 'pending'", [$orderId, $stationId]);
            if ($o === null) {
                throw new GameException('NOT_FOUND', 'Auftrag nicht gefunden oder bereits abgeschlossen.', 404);
            }
            if ($o['kind'] === 'core') {
                throw new GameException('CANCEL_ORDER', 'Der Bau des Stationskerns lässt sich nicht abbrechen.', 409);
            }
            $last = $this->db->fetchValue("SELECT id FROM station_orders WHERE station_id = ? AND status = 'pending' ORDER BY start_at DESC, id DESC LIMIT 1", [$stationId]);
            if ((int) $last !== $orderId) {
                throw new GameException('CANCEL_ORDER', 'Nur der letzte Auftrag der Warteschlange kann storniert werden.', 409);
            }
            $started = (int) $o['start_at'] <= $nowMs;
            $share = $started ? (float) $this->content->balance('refund_in_progress', 0.75) : (float) $this->content->balance('refund_queued', 1.0);
            $refund = [];
            foreach ((array) json_decode((string) $o['cost_json'], true) as $res => $v) {
                $refund[(string) $res] = (int) floor((int) $v * $share);
            }
            $this->db->execute("UPDATE station_orders SET status = 'cancelled', completed_at = ? WHERE id = ?", [$nowMs, $orderId]);
            if ($o['event_id'] !== null) {
                $this->events->cancel((int) $o['event_id'], $nowMs);
            }
            $this->settle($stationId, $nowMs);
            if ($o['kind'] === 'build' && $o['module_instance_id'] !== null) {
                $this->db->execute('DELETE FROM station_module_instances WHERE id = ?', [(int) $o['module_instance_id']]);
            }
            if ($refund !== [] && $o['payer_type'] !== 'none') {
                if ($o['payer_type'] === 'colony') {
                    $this->colonies->settle((int) $o['payer_id'], $nowMs);
                }
                $this->ledger->credit((int) $o['world_id'], (string) $o['payer_type'], (int) $o['payer_id'], $refund, 'station_refund', 'station_order', $orderId, $nowMs);
            }
            $this->recompute($stationId);
            return ['refund' => array_map(static fn (int $v) => Units::toUnits($v), $refund), 'in_progress' => $started];
        });
    }

    public function rename(int $stationId, string $name): void
    {
        $name = WorldService::text($name, 'name', 2, (int) ($this->cfg()['max_name_length'] ?? 40));
        $this->db->execute('UPDATE stations SET name = ? WHERE id = ?', [$name, $stationId]);
    }

    // ================================================================== Gründung (Flottenmission „construct“)

    /**
     * Prüft einen Bauplatz im Orbit eines Himmelskörpers.
     * @return array{type:string, name:?string}
     */
    public function checkSite(int $worldId, int $empireId, int $seed, Coordinate $c): array
    {
        try {
            $body = $this->universe->body($seed, $c);
        } catch (\InvalidArgumentException | \OutOfRangeException) {
            throw new GameException('INVALID_TARGET', 'Dieser Himmelskörper existiert nicht.', 422);
        }
        $colony = $this->db->fetchOne(
            'SELECT c.empire_id, c.name FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE b.world_id = ? AND b.coord = ?',
            [$worldId, (string) $c],
        );
        if ($colony !== null && (int) $colony['empire_id'] !== $empireId) {
            throw new GameException('INVALID_TARGET', 'Im Orbit fremder Kolonien dürfen keine Stationen errichtet werden.', 422);
        }
        if ($this->db->fetchValue('SELECT 1 FROM stations s JOIN celestial_bodies b ON b.id = s.orbit_body_id WHERE s.world_id = ? AND b.coord = ?', [$worldId, (string) $c])) {
            throw new GameException('STATION_EXISTS', 'Im Orbit dieses Himmelskörpers gibt es bereits eine Station.', 409);
        }
        return ['type' => (string) $body['type'], 'name' => $colony['name'] ?? null];
    }

    /**
     * Legt eine Station mit Kern im Bau an (bezahlt wurde beim Start der Mission).
     */
    public function found(int $worldId, int $empireId, Coordinate $c, string $name, int $at): int
    {
        $world = $this->db->fetchOne('SELECT seed, speed FROM worlds WHERE id = ?', [$worldId]) ?? throw new GameException('NOT_FOUND', 'Welt nicht gefunden.', 404);
        $this->checkSite($worldId, $empireId, (int) $world['seed'], $c);
        $bodyId = $this->worlds->ensureBody($worldId, $c, $this->universe->body((int) $world['seed'], $c));
        $species = (string) $this->db->fetchValue('SELECT species_id FROM empires WHERE id = ?', [$empireId]);
        $core = StationCatalog::core($this->content->stationModules());
        $stationId = $this->db->insert('stations', [
            'world_id' => $worldId,
            'empire_id' => $empireId,
            'coord' => (string) $c,
            'orbit_body_id' => $bodyId,
            'name' => WorldService::text($name, 'name', 2, (int) ($this->cfg()['max_name_length'] ?? 40)),
            'species_design' => $species,
            'tier' => 1,
            'core_definition_id' => $core,
            'structural_integrity' => 0,
            'created_at' => $at,
            'last_settled_at' => $at,
        ]);
        $moduleId = $this->db->insert('station_module_instances', [
            'station_id' => $stationId,
            'module_definition_id' => $core,
            'module_level' => 1,
            'construction_status' => 'building',
            'operational_status' => 'offline',
        ]);
        $finish = $at + $this->levelMs($core, 1, (int) $world['speed']);
        $orderId = $this->db->insert('station_orders', [
            'world_id' => $worldId, 'station_id' => $stationId, 'kind' => 'core', 'module_instance_id' => $moduleId,
            'target_level' => 1, 'payer_type' => 'none', 'payer_id' => null, 'cost_json' => '{}', 'status' => 'pending',
            'start_at' => $at, 'finish_at' => $finish, 'created_at' => $at,
        ]);
        $eventId = $this->events->schedule($worldId, self::EVENT, 'station_order', $orderId, $finish, ['station_id' => $stationId], 100, 1, $at);
        $this->db->execute('UPDATE station_orders SET event_id = ? WHERE id = ?', [$eventId, $orderId]);
        $this->worlds->discover($worldId, $empireId, (string) $c->systemCoord(), 3, $at);
        $this->recompute($stationId);
        return $stationId;
    }

    /** Vorgeschlagener Name: Systemname + „Station“. */
    public function defaultName(int $seed, Coordinate $c): string
    {
        $h = $this->universe->systemHeader($seed, $c->galaxy, (int) $c->sector, (int) $c->system);
        return mb_substr($h['name'] . '-Station P' . (int) $c->planet, 0, 40);
    }

    /** @return array<string, int> Bausatz für den Kern (Milli) */
    public function coreCost(): array
    {
        return $this->levelCost(StationCatalog::core($this->content->stationModules()), 1);
    }

    // ================================================================== Ereignisse

    public function handle(array $event): array
    {
        $o = $this->db->fetchOne('SELECT * FROM station_orders WHERE id = ?', [(int) $event['entity_id']]);
        if ($o === null || $o['status'] !== 'pending') {
            return ['skipped' => true];
        }
        $at = (int) $event['run_at'];
        $stationId = (int) $o['station_id'];
        $this->settle($stationId, $at);
        $station = $this->row($stationId);
        $title = '';
        $sensorBefore = $this->stats($station, $this->modules($stationId))['sensor'];
        switch ($o['kind']) {
            case 'core':
            case 'build':
                $this->db->execute("UPDATE station_module_instances SET construction_status = 'complete', operational_status = 'offline', built_at = ? WHERE id = ?", [$at, (int) $o['module_instance_id']]);
                $def = (string) $this->db->fetchValue('SELECT module_definition_id FROM station_module_instances WHERE id = ?', [(int) $o['module_instance_id']]);
                $title = $o['kind'] === 'core' ? sprintf('Station %s in Betrieb', $station['name']) : sprintf('%s fertiggestellt', $this->content->stationModule($def)['name']);
                break;
            case 'upgrade':
                $this->db->execute('UPDATE station_module_instances SET module_level = ? WHERE id = ?', [(int) $o['target_level'], (int) $o['module_instance_id']]);
                $def = (string) $this->db->fetchValue('SELECT module_definition_id FROM station_module_instances WHERE id = ?', [(int) $o['module_instance_id']]);
                $title = sprintf('%s auf Stufe %d', $this->content->stationModule($def)['name'], (int) $o['target_level']);
                break;
            case 'tier':
                $this->db->execute('UPDATE stations SET tier = ? WHERE id = ?', [(int) $o['target_level'], $stationId]);
                $title = sprintf('%s ist jetzt %s', $station['name'], $this->tier((int) $o['target_level'])['name']);
                break;
        }
        $this->db->execute("UPDATE station_orders SET status = 'completed', completed_at = ?, event_id = NULL WHERE id = ?", [$at, (int) $o['id']]);
        $this->recompute($stationId);
        $station = $this->row($stationId);
        $sensor = $this->stats($station, $this->modules($stationId))['sensor'];
        $found = $sensor > $sensorBefore ? $this->scan($station, $sensor, $at) : 0;
        $this->notifier->notify((int) $station['world_id'], (int) $station['empire_id'], 'station', $title,
            sprintf('%s (%s)%s', $station['name'], $station['coord'], $found > 0 ? sprintf(' – Sensoren erfassen %d neue Systeme.', $found) : ''),
            $at, ['station_id' => $stationId]);
        return ['order_id' => (int) $o['id'], 'completed' => true];
    }

    /**
     * Sensoren erfassen Nachbarsysteme (Detailstufe 1).
     * @param array<string, mixed> $station
     */
    private function scan(array $station, int $sensor, int $at): int
    {
        $c = Coordinate::parse((string) $station['coord']);
        $count = $sensor * (int) ($this->cfg()['sensor_neighbours_per_point'] ?? 1);
        $new = 0;
        foreach ($this->universe->neighbours((int) $station['world_seed'], $c->galaxy, (int) $c->sector, (int) $c->system, $count) as $n) {
            if (!$this->db->fetchValue("SELECT 1 FROM discovered_objects WHERE empire_id = ? AND object_type = 'system' AND coord = ?", [(int) $station['empire_id'], $n['coord']])) {
                $new++;
            }
            $this->worlds->discover((int) $station['world_id'], (int) $station['empire_id'], $n['coord'], 1, $at);
        }
        return $new;
    }

    /** Speichert Betriebszustand, Strukturpunkte und Konfigurations-Hash. */
    public function recompute(int $stationId): void
    {
        $station = $this->row($stationId);
        $modules = $this->modules($stationId);
        $stats = $this->stats($station, $modules);
        foreach ($modules as $m) {
            $st = $stats['status'][(int) $m['id']];
            $store = in_array($st, ['online', 'offline'], true) ? $st : ($st === 'disabled' ? 'disabled' : 'offline');
            if ($store !== $m['operational_status']) {
                $this->db->execute('UPDATE station_module_instances SET operational_status = ? WHERE id = ?', [$store, (int) $m['id']]);
            }
        }
        $this->db->execute('UPDATE stations SET structural_integrity = ?, config_hash = ? WHERE id = ?', [$stats['structure'], $this->hash($station, $this->modules($stationId)), $stationId]);
    }

    /**
     * Konfigurations-Hash für Vorschaubilder: ändert sich mit jedem sichtbaren Unterschied.
     * @param array<string, mixed> $station
     * @param list<array<string, mixed>> $modules
     */
    private function hash(array $station, array $modules): string
    {
        $parts = [(string) $station['species_design'], (string) $station['tier']];
        foreach ($modules as $m) {
            $parts[] = implode(',', [$m['module_definition_id'], $m['position_x'], $m['position_y'], $m['position_z'], $m['rotation_x'], $m['rotation_y'], $m['rotation_z'], $m['module_level'], $m['construction_status'], $m['operational_status']]);
        }
        return substr(hash('sha256', implode('|', $parts)), 0, 16);
    }

    // ================================================================== Ansichten

    /** @return array<string, mixed> */
    private function module(int $stationId, int $moduleId): array
    {
        return $this->db->fetchOne('SELECT * FROM station_module_instances WHERE id = ? AND station_id = ?', [$moduleId, $stationId])
            ?? throw new GameException('NOT_FOUND', 'Modul nicht gefunden.', 404);
    }

    /**
     * @param array<string, mixed> $stats
     * @return array<string, mixed>
     */
    private function publicStats(array $stats): array
    {
        unset($stats['status']);
        return $stats;
    }

    /**
     * Stationen eines Imperiums (Kurzform).
     * @return list<array<string, mixed>>
     */
    public function overview(int $empireId, int $nowMs): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT id FROM stations WHERE empire_id = ? ORDER BY id', [$empireId]) as $r) {
            $v = $this->view((int) $r['id'], $nowMs);
            unset($v['catalog'], $v['free_points'], $v['payers']);
            $out[] = $v;
        }
        return $out;
    }

    /**
     * Vollständige Ansicht für Editor und Liste (lesend).
     * @return array<string, mixed>
     */
    public function view(int $stationId, int $nowMs): array
    {
        $station = $this->row($stationId);
        $modules = $this->modules($stationId);
        $stats = $this->stats($station, $modules);
        $techLevels = $this->colonies->technologyLevels((int) $station['empire_id']);
        $orbitType = (string) ($station['orbit_type'] ?? '');
        $tier = (int) $station['tier'];
        $pending = $this->pending($stationId);
        $busy = [];
        foreach ($pending as $o) {
            if ($o['module_instance_id'] !== null) {
                $busy[(int) $o['module_instance_id']] = $o['kind'];
            }
        }
        $catalog = [];
        foreach ($this->content->stationModules() as $id => $def) {
            if ($def['type'] === 'core') {
                continue;
            }
            $unmet = $this->unmet((string) $id, $techLevels, $tier, $orbitType);
            $catalog[] = [
                'id' => $id, 'name' => $def['name'], 'description' => $def['description'], 'category' => $def['category'], 'type' => $def['type'],
                'tier' => (int) $def['tier'], 'slots' => (int) $def['slots'], 'energy' => (float) $def['energy'], 'structure' => (int) $def['structure'],
                'stats' => $def['stats'], 'produces' => $def['produces'] ?? [], 'orbit' => $def['orbit'] ?? null, 'max_level' => (int) $def['max_level'],
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), $this->levelCost((string) $id, 1)),
                'duration_ms' => $this->levelMs((string) $id, 1, (int) $station['world_speed']),
                'dimensions' => $def['dimensions'], 'connection_points' => $def['connection_points'], 'visual' => $def['visual'],
                'unmet' => $unmet, 'available' => $unmet === [],
            ];
        }
        $parents = [];
        foreach ($modules as $m) {
            if ($m['parent_module_id'] !== null) {
                $parents[(int) $m['parent_module_id']] = true;
            }
        }
        $next = $this->nextTier($station);
        if ($next !== null) {
            unset($next['_cost']);
        }
        return [
            'id' => $stationId,
            'name' => $station['name'],
            'coord' => $station['coord'],
            'orbit_type' => $orbitType,
            'species_design' => $station['species_design'],
            'color_primary' => $station['color_primary'],
            'color_secondary' => $station['color_secondary'],
            'tier' => $tier,
            'tier_name' => $this->tier($tier)['name'],
            'next_tier' => $next,
            'config_hash' => $station['config_hash'],
            'structural_integrity' => (int) $station['structural_integrity'],
            'stats' => $this->publicStats($stats),
            'stocks' => array_map(static fn (int $v) => Units::toUnits($v), $this->projection($stationId, $nowMs)),
            'modules' => array_map(function (array $m) use ($stats, $busy, $parents): array {
                $defId = (string) $m['module_definition_id'];
                $def = $this->content->stationModule($defId);
                $level = (int) $m['module_level'];
                return [
                    'id' => (int) $m['id'],
                    'module_id' => $defId,
                    'name' => $def['name'],
                    'category' => $def['category'],
                    'parent_id' => $m['parent_module_id'] === null ? null : (int) $m['parent_module_id'],
                    'point_id' => $m['connection_point_id'],
                    'attach_point_id' => $m['attach_point_id'],
                    'position' => [(float) $m['position_x'], (float) $m['position_y'], (float) $m['position_z']],
                    'rotation' => [(int) $m['rotation_x'], (int) $m['rotation_y'], (int) $m['rotation_z']],
                    'level' => $level,
                    'max_level' => (int) $def['max_level'],
                    'status' => $stats['status'][(int) $m['id']],
                    'busy' => $busy[(int) $m['id']] ?? null,
                    'energy' => $this->energy($defId, $level),
                    'next_energy' => $level < (int) $def['max_level'] ? $this->energy($defId, $level + 1) : null,
                    'stats' => array_map(fn ($k) => $this->stat($defId, $level, (string) $k), array_combine(array_keys((array) $def['stats']), array_keys((array) $def['stats']))),
                    'produces' => array_map(fn ($v) => round((float) $v * $this->levelFactor($level), 2), (array) ($def['produces'] ?? [])),
                    'upgrade_cost' => $level < (int) $def['max_level'] ? array_map(static fn (int $v) => Units::toUnits($v), $this->levelCost($defId, $level + 1)) : null,
                    'has_children' => isset($parents[(int) $m['id']]),
                    'visual' => $def['visual'],
                    'dimensions' => $def['dimensions'],
                ];
            }, $modules),
            'free_points' => $this->freePoints($modules),
            'queue' => array_map(fn (array $o): array => [
                'id' => (int) $o['id'],
                'kind' => $o['kind'],
                'module_instance_id' => $o['module_instance_id'] === null ? null : (int) $o['module_instance_id'],
                'target_level' => (int) $o['target_level'],
                'start_at' => (int) $o['start_at'],
                'finish_at' => (int) $o['finish_at'],
                'payer_type' => $o['payer_type'],
                'cost' => array_map(static fn (int $v) => Units::toUnits($v), (array) json_decode((string) $o['cost_json'], true)),
            ], $pending),
            'queue_max' => (int) ($this->cfg()['queue_max'] ?? 3),
            'payers' => $this->payers($station, $nowMs),
            'catalog' => $catalog,
            'created_at' => (int) $station['created_at'],
        ];
    }
}
