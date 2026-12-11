<?php

declare(strict_types=1);

namespace Aeternis\Fleets;

use Aeternis\Application\Notifier;
use Aeternis\Application\WorldService;
use Aeternis\Domain\Colony\ColonyOwnershipService;
use Aeternis\Domain\Colony\ColonyService;
use Aeternis\Domain\GameException;
use Aeternis\Economy\ResourceLedger;
use Aeternis\Economy\Units;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\EventHandler;
use Aeternis\Simulation\EventQueue;
use Aeternis\Stations\StationService;
use Aeternis\Species\Habitability;
use Aeternis\Universe\Coordinate;
use Aeternis\Universe\UniverseGenerator;

/**
 * Flotten und Flottenmissionen (Spezifikation Abschnitt 17, docs/FLEETS.md).
 *
 *  - Eine Flotte entsteht aus Schiffen im Hangar einer eigenen Kolonie; die Schiffe verlassen dabei den Hangar.
 *    Jedes Schiff ist damit genau einmal vorhanden: im Hangar oder in genau einer Flotte.
 *  - Flotten im Orbit (docked) können umbenannt, aufgeteilt, zusammengeführt und aufgelöst werden.
 *    Eine Flotte im Flug (in_flight) hat genau eine aktive Mission und ist gesperrt.
 *  - Missionen: Erkunden, Transportieren, Stationieren, Kolonisieren; jede laufende Mission kann
 *    zurückgerufen werden. Zustände: outbound → returning → completed (bzw. failed).
 *  - Der langsamste Schiffstyp bestimmt das Tempo, der kleinste Aktionsradius die Reichweite.
 *  - Treibstoff (Deuterium) wird beim Start für alle Überlichtetappen gebucht, Fracht beim Start geladen.
 */
final class FleetService implements EventHandler
{
    public const EVENT_ARRIVE = 'fleet.arrive';
    public const EVENT_RETURN = 'fleet.return';
    public const MISSIONS = ['explore', 'transport', 'station', 'colonize', 'construct'];
    /** Missionen, nach denen die Flotte zum Start zurückkehrt (zwei Überlichtetappen). */
    private const ROUND_TRIP = ['explore', 'transport'];
    private const FUEL = 'deuterium';

    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly UniverseGenerator $universe,
        private readonly ColonyService $colonies,
        private readonly ResourceLedger $ledger,
        private readonly EventQueue $events,
        private readonly Notifier $notifier,
        private readonly ColonyOwnershipService $ownership,
        private readonly WorldService $worlds,
        private readonly StationService $stations,
    ) {
    }

    // ================================================================== Regeln

    /** @return array<string, mixed> */
    private function cfg(): array
    {
        return (array) $this->content->balance('fleets', []);
    }

    /**
     * Kennwerte eines Verbands.
     * @param array<string, int> $units {ship_id: Anzahl}
     * @return array{ships:int, speed:float, range:float, capacity:float, fuel_per_ly:float, sensor:int, colony_ships:int, construction_ships:int}
     */
    public function stats(array $units): array
    {
        $speed = INF;
        $range = INF;
        $capacity = 0.0;
        $fuel = 0.0;
        $sensor = 0;
        $ships = 0;
        $colony = 0;
        $construction = 0;
        foreach ($units as $shipId => $count) {
            if ($count <= 0) {
                continue;
            }
            $def = $this->content->ship($shipId);
            $s = $def['stats'];
            $speed = min($speed, (float) $s['speed']);
            $range = min($range, (float) $s['range']);
            $capacity += (float) $s['cargo'] * $count;
            $fuel += (float) $s['fuel'] * $count;
            $sensor = max($sensor, (int) $s['sensor']);
            $ships += $count;
            if ($def['role'] === 'colony') {
                $colony += $count;
            }
            if ($def['role'] === 'construction') {
                $construction += $count;
            }
        }
        return [
            'ships' => $ships,
            'speed' => $ships > 0 ? $speed : 0.0,
            'range' => $ships > 0 ? $range : 0.0,
            'capacity' => $capacity,
            'fuel_per_ly' => $fuel,
            'sensor' => $sensor,
            'colony_ships' => $colony,
            'construction_ships' => $construction,
        ];
    }

    /**
     * Frachtraumbedarf in Einheiten: Menge × Volumen des Rohstoffs (config/resources).
     * @param array<string, int> $milli
     */
    public function cargoVolume(array $milli): float
    {
        $v = 0.0;
        foreach ($milli as $res => $amount) {
            $v += Units::toUnits($amount) * (float) $this->content->resource($res)['volume'];
        }
        return $v;
    }

    public function transportable(string $resourceId): bool
    {
        if (!$this->content->hasResource($resourceId)) {
            return false;
        }
        $def = $this->content->resource($resourceId);
        return (bool) $def['tradeable'] && $def['storage'] !== 'none' && $def['category'] !== 'currency';
    }

    /**
     * Flugstrecke zwischen zwei Koordinaten derselben Galaxie.
     * @return array{ly:float, au:float, ms:int}
     */
    public function travel(int $seed, Coordinate $from, Coordinate $to, float $speedLyPerHour, int $worldSpeed): array
    {
        if ($from->galaxy !== $to->galaxy) {
            throw new GameException('OUT_OF_RANGE', 'Flüge in andere Galaxien erfordern Sprungtore (spätere Phase).', 422);
        }
        [$posA, $auA] = $this->locate($seed, $from);
        [$posB, $auB] = $this->locate($seed, $to);
        $sameSystem = (string) $from->systemCoord() === (string) $to->systemCoord();
        $ly = $sameSystem ? 0.0 : $this->universe->distanceLy($posA, $posB);
        $au = $sameSystem ? abs($auA - $auB) : $auA + $auB;
        $cfg = $this->cfg();
        $hours = ($ly > 0 ? $ly / max(0.001, $speedLyPerHour) : 0.0) + $au / max(0.001, (float) ($cfg['sublight_au_per_hour'] ?? 6.0));
        $minMs = (int) ($cfg['min_flight_seconds'] ?? 60) * 1000;
        $ms = max((int) round($minMs / max(1, $worldSpeed)), (int) round($hours * 3_600_000 / max(1, $worldSpeed)));
        return ['ly' => round($ly, 2), 'au' => round($au, 3), 'ms' => $ms];
    }

    /** @return array{0: array{x: float, y: float}, 1: float} Systemposition (Sektoreinheiten) und Bahnradius in AE */
    private function locate(int $seed, Coordinate $c): array
    {
        if ($c->sector === null || $c->system === null) {
            throw new GameException('INVALID_TARGET', 'Das Ziel muss ein Sonnensystem oder ein Himmelskörper sein.', 422);
        }
        try {
            $header = $this->universe->systemHeader($seed, $c->galaxy, $c->sector, $c->system);
            $au = $c->planet === null ? 0.0 : (float) $this->universe->body($seed, new Coordinate($c->galaxy, $c->sector, $c->system, $c->planet))['orbit_au'];
        } catch (\InvalidArgumentException | \OutOfRangeException) {
            throw new GameException('INVALID_TARGET', 'Dieses Ziel existiert nicht.', 422);
        }
        return [$header['position'], $au];
    }

    // ================================================================== Lesen

    /** @return array<string, mixed> */
    public function fleet(int $fleetId): array
    {
        $f = $this->db->fetchOne('SELECT f.*, w.seed AS world_seed, w.speed AS world_speed FROM fleets f JOIN worlds w ON w.id = f.world_id WHERE f.id = ?', [$fleetId]);
        if ($f === null) {
            throw new GameException('NOT_FOUND', 'Flotte nicht gefunden.', 404);
        }
        return $f;
    }

    /** @return array<string, int> */
    public function units(int $fleetId): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT ship_id, count FROM fleet_units WHERE fleet_id = ? ORDER BY ship_id', [$fleetId]) as $r) {
            $out[(string) $r['ship_id']] = (int) $r['count'];
        }
        return $out;
    }

    /** @return array<string, int> Fracht in Milli-Einheiten */
    public function cargo(int $fleetId): array
    {
        return array_filter($this->ledger->stocks('fleet', $fleetId), static fn (int $v) => $v > 0);
    }

    /**
     * Alle Flotten eines Imperiums mit Kennwerten, aktiver Mission und den Hangars der Kolonien.
     * @return array<string, mixed>
     */
    public function overview(int $empireId): array
    {
        $fleets = [];
        foreach ($this->db->fetchAll('SELECT f.*, w.seed AS world_seed, w.speed AS world_speed FROM fleets f JOIN worlds w ON w.id = f.world_id WHERE f.empire_id = ? ORDER BY f.id', [$empireId]) as $f) {
            $fleets[] = $this->describe($f);
        }
        $hangars = [];
        foreach ($this->db->fetchAll(
            'SELECT c.id, c.name, b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.empire_id = ? ORDER BY c.is_homeworld DESC, c.id',
            [$empireId],
        ) as $c) {
            $ships = [];
            foreach ($this->db->fetchAll('SELECT ship_id, count FROM ship_inventories WHERE colony_id = ? AND count > 0 ORDER BY ship_id', [(int) $c['id']]) as $r) {
                $ships[(string) $r['ship_id']] = (int) $r['count'];
            }
            $hangars[] = ['colony_id' => (int) $c['id'], 'colony_name' => $c['name'], 'coord' => $c['coord'], 'ships' => $ships];
        }
        $log = array_map(fn (array $m): array => $this->describeMission($m), $this->db->fetchAll(
            "SELECT * FROM fleet_missions WHERE empire_id = ? AND state IN ('completed','failed') ORDER BY completed_at DESC, id DESC LIMIT 10",
            [$empireId],
        ));
        return [
            'fleets' => $fleets,
            'hangars' => $hangars,
            'recent_missions' => $log,
            'missions' => self::MISSIONS,
            'transportable' => array_values(array_filter(array_keys($this->content->resources()), fn (string $r) => $this->transportable($r))),
        ];
    }

    /**
     * @param array<string, mixed> $f Flottenzeile
     * @return array<string, mixed>
     */
    private function describe(array $f): array
    {
        $id = (int) $f['id'];
        $units = $this->units($id);
        $stats = $this->stats($units);
        $cargo = $this->cargo($id);
        $colonyName = $f['colony_id'] !== null ? $this->db->fetchValue('SELECT name FROM colonies WHERE id = ?', [(int) $f['colony_id']]) : null;
        $mission = $this->db->fetchOne("SELECT * FROM fleet_missions WHERE fleet_id = ? AND state IN ('outbound','returning')", [$id]);
        return [
            'id' => $id,
            'name' => $f['name'],
            'status' => $f['status'],
            'location' => $f['location_coord'],
            'colony_id' => $f['colony_id'] === null ? null : (int) $f['colony_id'],
            'colony_name' => $colonyName,
            'units' => array_map(fn (string $sid, int $n) => ['ship_id' => $sid, 'name' => $this->content->ship($sid)['name'], 'role' => $this->content->ship($sid)['role'], 'count' => $n], array_keys($units), $units),
            'ships' => $stats['ships'],
            'speed' => $stats['speed'],
            'range' => $stats['range'],
            'capacity' => $stats['capacity'],
            'fuel_per_ly' => round($stats['fuel_per_ly'], 4),
            'sensor' => $stats['sensor'],
            'cargo' => array_map(static fn (int $v) => Units::toUnits($v), $cargo),
            'cargo_volume' => round($this->cargoVolume($cargo), 2),
            'mission' => $mission === null ? null : $this->describeMission($mission),
        ];
    }

    /**
     * @param array<string, mixed> $m
     * @return array<string, mixed>
     */
    private function describeMission(array $m): array
    {
        return [
            'id' => (int) $m['id'],
            'fleet_id' => $m['fleet_id'] === null ? null : (int) $m['fleet_id'],
            'mission' => $m['mission'],
            'state' => $m['state'],
            'origin' => $m['origin_coord'],
            'target' => $m['target_coord'],
            'distance_ly' => (float) $m['distance_ly'],
            'depart_at' => (int) $m['depart_at'],
            'arrive_at' => (int) $m['arrive_at'],
            'return_at' => $m['return_at'] === null ? null : (int) $m['return_at'],
            'fuel' => array_map(static fn (int $v) => Units::toUnits($v), (array) json_decode((string) $m['fuel_json'], true)),
            'cargo' => array_map(static fn (int $v) => Units::toUnits($v), (array) json_decode((string) $m['cargo_json'], true)),
            'result' => $m['result_json'] === null ? null : json_decode((string) $m['result_json'], true),
            'completed_at' => $m['completed_at'] === null ? null : (int) $m['completed_at'],
        ];
    }

    // ================================================================== Flotten verwalten

    /**
     * Bildet eine Flotte aus Schiffen im Hangar einer eigenen Kolonie.
     * @param array<array-key, mixed> $ships {ship_id: Anzahl}
     */
    public function create(int $colonyId, string $name, array $ships, int $nowMs): int
    {
        $name = $this->name($name);
        $units = $this->shipSelection($ships);
        return $this->db->transaction(function () use ($colonyId, $name, $units, $nowMs): int {
            $row = $this->colonies->row($colonyId);
            $this->takeFromHangar($colonyId, $units);
            $fleetId = $this->db->insert('fleets', [
                'world_id' => (int) $row['world_id'],
                'empire_id' => (int) $row['empire_id'],
                'name' => $name,
                'status' => 'docked',
                'location_coord' => $row['coord'],
                'colony_id' => $colonyId,
                'created_at' => $nowMs,
            ]);
            $this->addUnits($fleetId, $units);
            return $fleetId;
        });
    }

    public function rename(int $fleetId, string $name): void
    {
        $name = $this->name($name);
        $this->db->transaction(function () use ($fleetId, $name): void {
            $this->fleet($fleetId);
            $this->db->execute('UPDATE fleets SET name = ? WHERE id = ?', [$name, $fleetId]);
        });
    }

    /**
     * Teilt Schiffe in eine neue Flotte am selben Ort ab. Die Fracht bleibt in der bisherigen Flotte.
     * @param array<array-key, mixed> $ships
     */
    public function split(int $fleetId, array $ships, string $name, int $nowMs): int
    {
        $name = $this->name($name);
        $take = $this->shipSelection($ships);
        return $this->db->transaction(function () use ($fleetId, $take, $name, $nowMs): int {
            $f = $this->docked($fleetId);
            $units = $this->units($fleetId);
            $rest = $units;
            foreach ($take as $sid => $n) {
                if (($units[$sid] ?? 0) < $n) {
                    throw new GameException('NOT_ENOUGH_SHIPS', 'So viele Schiffe dieses Typs hat die Flotte nicht.', 422, ['ship_id' => $sid]);
                }
                $rest[$sid] -= $n;
            }
            $rest = array_filter($rest, static fn (int $n) => $n > 0);
            if ($rest === []) {
                throw new GameException('NOT_ENOUGH_SHIPS', 'Mindestens ein Schiff muss in der bisherigen Flotte bleiben.', 422);
            }
            if ($this->cargoVolume($this->cargo($fleetId)) > $this->stats($rest)['capacity'] + 1e-9) {
                throw new GameException('CARGO_EXCEEDS_CAPACITY', 'Die verbleibenden Schiffe können die Fracht nicht aufnehmen. Fracht zuerst entladen.', 422);
            }
            foreach ($take as $sid => $n) {
                $this->removeUnits($fleetId, $sid, $n);
            }
            $newId = $this->db->insert('fleets', [
                'world_id' => (int) $f['world_id'], 'empire_id' => (int) $f['empire_id'], 'name' => $name, 'status' => 'docked',
                'location_coord' => $f['location_coord'], 'colony_id' => $f['colony_id'], 'created_at' => $nowMs,
            ]);
            $this->addUnits($newId, $take);
            return $newId;
        });
    }

    /** Führt $otherId in $fleetId zusammen (beide im Orbit desselben Himmelskörpers). */
    public function merge(int $fleetId, int $otherId, int $nowMs): void
    {
        if ($fleetId === $otherId) {
            throw new GameException('VALIDATION', 'Eine Flotte kann nicht mit sich selbst zusammengeführt werden.', 422);
        }
        $this->db->transaction(function () use ($fleetId, $otherId, $nowMs): void {
            $a = $this->docked($fleetId);
            $b = $this->docked($otherId);
            if ((int) $a['empire_id'] !== (int) $b['empire_id'] || $a['location_coord'] !== $b['location_coord']) {
                throw new GameException('NOT_SAME_LOCATION', 'Nur Flotten im selben Orbit können zusammengeführt werden.', 422);
            }
            $this->addUnits($fleetId, $this->units($otherId));
            $cargo = $this->cargo($otherId);
            $this->ledger->debit((int) $a['world_id'], 'fleet', $otherId, $cargo, 'fleet_merge', 'fleet', $fleetId, $nowMs);
            $this->ledger->credit((int) $a['world_id'], 'fleet', $fleetId, $cargo, 'fleet_merge', 'fleet', $otherId, $nowMs);
            $this->deleteFleet($otherId);
        });
    }

    /** Löst eine Flotte an einer eigenen Kolonie auf: Schiffe in den Hangar, Fracht ins Lager. */
    public function dissolve(int $fleetId, int $nowMs): void
    {
        $this->db->transaction(function () use ($fleetId, $nowMs): void {
            $f = $this->docked($fleetId);
            $colonyId = $this->ownColonyOf($f);
            if ($colonyId === null) {
                throw new GameException('NOT_AT_COLONY', 'Flotten lassen sich nur im Orbit einer eigenen Kolonie auflösen.', 422);
            }
            foreach ($this->units($fleetId) as $sid => $n) {
                $this->db->execute(
                    'INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, ?, ?) ON CONFLICT (colony_id, ship_id) DO UPDATE SET count = count + excluded.count',
                    [$colonyId, $sid, $n],
                );
            }
            $this->unload($f, $colonyId, $nowMs, 'fleet_dissolve');
            $this->deleteFleet($fleetId);
        });
    }

    // ================================================================== Missionen

    /**
     * Missionsplanung (ohne Schreibzugriff): alle Angaben, die vor dem Start angezeigt werden müssen.
     * @param array<array-key, mixed> $cargo {resource_id: Einheiten} – beim Start aus der Kolonie zu ladende Fracht
     * @return array<string, mixed>
     */
    public function plan(int $fleetId, string $mission, string $target, array $cargo, int $nowMs, ?string $colonyName = null): array
    {
        if (!in_array($mission, self::MISSIONS, true)) {
            throw new GameException('UNKNOWN_MISSION', 'Unbekannte Mission.', 422);
        }
        $f = $this->fleet($fleetId);
        if ($f['status'] !== 'docked') {
            throw new GameException('FLEET_BUSY', 'Die Flotte ist bereits unterwegs.', 409);
        }
        $seed = (int) $f['world_seed'];
        $empireId = (int) $f['empire_id'];
        $units = $this->units($fleetId);
        $stats = $this->stats($units);
        try {
            $to = Coordinate::parse($target);
            $from = Coordinate::parse((string) $f['location_coord']);
        } catch (\InvalidArgumentException) {
            throw new GameException('INVALID_TARGET', 'Ungültige Zielkoordinate.', 422);
        }
        if ($to->galaxy !== $from->galaxy) {
            throw new GameException('OUT_OF_RANGE', 'Flüge in andere Galaxien erfordern Sprungtore (spätere Phase).', 422);
        }
        if ($to->moon !== null) {
            throw new GameException('INVALID_TARGET', 'Monde sind als Missionsziel noch nicht vorgesehen.', 422);
        }
        if ($mission === 'explore') {
            $to = $to->systemCoord();
        } elseif ($to->planet === null) {
            throw new GameException('INVALID_TARGET', 'Für diese Mission muss ein Himmelskörper gewählt werden.', 422);
        }
        $risks = [];
        $targetInfo = ['coord' => (string) $to];
        $known = $this->isDiscovered($empireId, (string) $to->systemCoord());
        $targetColony = null;

        switch ($mission) {
            case 'explore':
                $this->locate($seed, $to);
                $header = $this->universe->systemHeader($seed, $to->galaxy, (int) $to->sector, (int) $to->system);
                $targetInfo['name'] = $known ? $header['name'] : 'Unbekanntes System';
                if (!$known) {
                    $risks[] = ['level' => 'warning', 'text' => 'Unerforschtes System: Gefahren sind unbekannt.'];
                }
                break;
            case 'transport':
            case 'station':
                $targetColony = $this->db->fetchOne(
                    'SELECT c.id, c.name FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.world_id = ? AND c.empire_id = ? AND b.coord = ?',
                    [(int) $f['world_id'], $empireId, (string) $to],
                );
                if ($targetColony === null) {
                    throw new GameException('INVALID_TARGET', 'Ziel muss eine eigene Kolonie sein.', 422);
                }
                if ((string) $to === (string) $from) {
                    throw new GameException('INVALID_TARGET', 'Die Flotte befindet sich bereits dort.', 422);
                }
                $targetInfo['name'] = $targetColony['name'];
                $targetInfo['colony_id'] = (int) $targetColony['id'];
                break;
            case 'colonize':
                if ($stats['colony_ships'] < 1) {
                    throw new GameException('NO_COLONY_SHIP', 'Für eine Kolonisierung braucht die Flotte ein Kolonieschiff.', 422);
                }
                if (!$known) {
                    throw new GameException('UNKNOWN_TARGET', 'Das Zielsystem ist noch nicht erkundet.', 422);
                }
                $body = $this->colonizable($f, $to);
                $targetInfo['name'] = $colonyName !== null && trim($colonyName) !== '' ? $this->colonyName($colonyName) : $this->defaultColonyName($seed, $to);
                $targetInfo['habitability'] = $body['habitability'];
                $targetInfo['fields'] = $body['fields'];
                $targetInfo['type'] = $body['type'];
                $risks[] = ['level' => 'info', 'text' => 'Wird das Ziel vor der Ankunft besiedelt, kehrt die Flotte unverrichteter Dinge zurück.'];
                break;
            case 'construct':
                if ($stats['construction_ships'] < 1) {
                    throw new GameException('NO_CONSTRUCTION_SHIP', 'Für den Stationsbau braucht die Flotte ein Konstruktionsschiff.', 422);
                }
                if (!$known) {
                    throw new GameException('UNKNOWN_TARGET', 'Das Zielsystem ist noch nicht erkundet.', 422);
                }
                if (($this->colonies->technologyLevels($empireId)['station_engineering'] ?? 0) < 1) {
                    throw new GameException('REQUIREMENTS_NOT_MET', sprintf('Forschung „%s“ erforderlich.', $this->content->technology('station_engineering')['name']), 422);
                }
                $site = $this->stations->checkSite((int) $f['world_id'], $empireId, $seed, $to);
                $targetInfo['name'] = $colonyName !== null && trim($colonyName) !== '' ? $this->name($colonyName) : $this->stations->defaultName($seed, $to);
                $targetInfo['type'] = $site['type'];
                $targetInfo['kit'] = array_map(static fn (int $v) => Units::toUnits($v), $this->stations->coreCost());
                $risks[] = ['level' => 'info', 'text' => 'Das Konstruktionsschiff wird zum Stationskern. Der Bausatz wird beim Start aus der Kolonie bezahlt.'];
                break;
        }

        $trip = $this->travel($seed, $from, $to, $stats['speed'], (int) $f['world_speed']);
        if ($trip['ly'] > $stats['range'] + 1e-9) {
            throw new GameException('OUT_OF_RANGE', sprintf('Ziel außer Reichweite (%.1f Lj, Reichweite %.0f Lj).', $trip['ly'], $stats['range']), 422);
        }
        if ($trip['ly'] > 0.8 * $stats['range']) {
            $risks[] = ['level' => 'warning', 'text' => 'Ziel nahe an der Reichweitengrenze der Flotte.'];
        }
        $roundTrip = in_array($mission, self::ROUND_TRIP, true);
        $legs = $roundTrip ? 2 : 1;
        $fuel = (int) ceil($stats['fuel_per_ly'] * $trip['ly'] * $legs * Units::SCALE);
        $fuelMilli = $fuel > 0 ? [self::FUEL => $fuel] : [];

        // Fracht: aus der Startkolonie geladen; vorhandene Fracht bleibt an Bord
        $load = $this->cargoSelection($cargo);
        $originColony = $this->ownColonyOf($f);
        if ($load !== [] && $originColony === null) {
            throw new GameException('NOT_AT_COLONY', 'Fracht lässt sich nur im Orbit einer eigenen Kolonie laden.', 422);
        }
        $kit = $mission === 'construct' ? $this->stations->coreCost() : [];
        if ($kit !== [] && $originColony === null) {
            throw new GameException('NOT_AT_COLONY', 'Der Bausatz für den Stationskern wird im Orbit einer eigenen Kolonie geladen.', 422);
        }
        if ($load !== [] && !in_array($mission, ['transport', 'colonize', 'station', 'construct'], true)) {
            throw new GameException('VALIDATION', 'Diese Mission nimmt keine Fracht mit.', 422);
        }
        $aboard = $this->cargo($fleetId);
        $total = $aboard;
        foreach ($load as $res => $v) {
            $total[$res] = ($total[$res] ?? 0) + $v;
        }
        $volume = $this->cargoVolume($total);
        if ($volume > $stats['capacity'] + 1e-9) {
            throw new GameException('CARGO_EXCEEDS_CAPACITY', sprintf('Die Fracht braucht %.0f Einheiten Frachtraum, die Flotte hat %.0f.', $volume, $stats['capacity']), 422);
        }
        if ($mission === 'transport' && $total === []) {
            throw new GameException('NOTHING_TO_TRANSPORT', 'Es ist keine Fracht geladen.', 422);
        }

        // Verfügbarkeit von Treibstoff und Fracht (ohne Buchung)
        $fuelSource = $originColony !== null ? 'colony' : 'fleet';
        $have = $originColony !== null ? $this->colonies->projection($originColony, $nowMs)['stocks'] : $aboard;
        $need = $load;
        foreach ([$fuelMilli, $kit] as $extra) {
            foreach ($extra as $res => $v) {
                $need[$res] = ($need[$res] ?? 0) + $v;
            }
        }
        $missing = [];
        foreach ($need as $res => $v) {
            $available = (int) ($have[$res] ?? 0);
            if ($available < $v) {
                $missing[$res] = Units::toUnits($v - $available);
            }
        }
        if ($missing !== []) {
            $risks[] = ['level' => 'error', 'text' => 'Nicht genügend Treibstoff oder Fracht vorrätig.'];
        }
        if ($risks === [] || array_filter($risks, static fn ($r) => $r['level'] !== 'info') === []) {
            $risks[] = ['level' => 'info', 'text' => 'Keine bekannten Gefahren auf dieser Route.'];
        }

        $arrive = $nowMs + $trip['ms'];
        return [
            'fleet_id' => $fleetId,
            'mission' => $mission,
            'origin' => (string) $from,
            'origin_colony_id' => $originColony,
            'target' => $targetInfo,
            'distance_ly' => $trip['ly'],
            'sublight_au' => $trip['au'],
            'flight_ms' => $trip['ms'],
            'depart_at' => $nowMs,
            'arrive_at' => $arrive,
            'return_at' => $roundTrip ? $arrive + $trip['ms'] : null,
            'fuel' => array_map(static fn (int $v) => Units::toUnits($v), $fuelMilli),
            'fuel_source' => $fuelSource,
            'composition' => array_map(fn (string $sid, int $n) => ['ship_id' => $sid, 'name' => $this->content->ship($sid)['name'], 'count' => $n], array_keys($units), $units),
            'speed' => $stats['speed'],
            'range' => $stats['range'],
            'capacity' => $stats['capacity'],
            'cargo' => array_map(static fn (int $v) => Units::toUnits($v), $total),
            'cargo_volume' => round($volume, 2),
            'missing' => $missing,
            'risks' => $risks,
            'can_launch' => $missing === [],
            // intern für launch()
            '_fuel' => $fuelMilli,
            '_load' => $load,
            '_kit' => $kit,
            '_target' => (string) $to,
        ];
    }

    /**
     * Startet eine Mission.
     * @param array<array-key, mixed> $cargo
     * @return array<string, mixed> Planung der gestarteten Mission samt mission_id
     */
    public function launch(int $fleetId, string $mission, string $target, array $cargo, int $nowMs, ?string $colonyName = null): array
    {
        return $this->db->transaction(function () use ($fleetId, $mission, $target, $cargo, $nowMs, $colonyName): array {
            $plan = $this->plan($fleetId, $mission, $target, $cargo, $nowMs, $colonyName);
            $f = $this->fleet($fleetId);
            $worldId = (int) $f['world_id'];
            $colonyId = $plan['origin_colony_id'];
            if ($colonyId !== null) {
                $this->colonies->settle($colonyId, $nowMs);
                $this->ledger->debit($worldId, 'colony', $colonyId, $plan['_fuel'], 'fleet_fuel', 'fleet', $fleetId, $nowMs);
                if ($plan['_load'] !== []) {
                    $this->ledger->debit($worldId, 'colony', $colonyId, $plan['_load'], 'fleet_load', 'fleet', $fleetId, $nowMs);
                    $this->ledger->credit($worldId, 'fleet', $fleetId, $plan['_load'], 'fleet_load', 'colony', $colonyId, $nowMs);
                }
                if ($plan['_kit'] !== []) {
                    $this->ledger->debit($worldId, 'colony', $colonyId, $plan['_kit'], 'station_kit', 'fleet', $fleetId, $nowMs);
                }
            } else {
                $this->ledger->debit($worldId, 'fleet', $fleetId, $plan['_fuel'], 'fleet_fuel', 'fleet', $fleetId, $nowMs);
            }
            $params = match ($mission) {
                'colonize' => ['colony_name' => $plan['target']['name']],
                'construct' => ['station_name' => $plan['target']['name'], 'kit' => $plan['_kit']],
                default => [],
            };
            $missionId = $this->db->insert('fleet_missions', [
                'world_id' => $worldId,
                'empire_id' => (int) $f['empire_id'],
                'fleet_id' => $fleetId,
                'mission' => $mission,
                'state' => 'outbound',
                'origin_coord' => $plan['origin'],
                'origin_colony_id' => $colonyId,
                'target_coord' => $plan['_target'],
                'distance_ly' => $plan['distance_ly'],
                'depart_at' => $nowMs,
                'arrive_at' => $plan['arrive_at'],
                'return_at' => $plan['return_at'],
                'fuel_json' => json_encode((object) $plan['_fuel'], JSON_THROW_ON_ERROR),
                'cargo_json' => json_encode((object) $plan['_load'], JSON_THROW_ON_ERROR),
                'params_json' => json_encode((object) $params, JSON_THROW_ON_ERROR),
                'created_at' => $nowMs,
            ]);
            $this->db->execute("UPDATE fleets SET status = 'in_flight', location_coord = NULL, colony_id = NULL WHERE id = ?", [$fleetId]);
            $eventId = $this->events->schedule($worldId, self::EVENT_ARRIVE, 'fleet_mission', $missionId, $plan['arrive_at'], ['fleet_id' => $fleetId], 100, 1, $nowMs);
            $this->db->execute('UPDATE fleet_missions SET event_id = ? WHERE id = ?', [$eventId, $missionId]);
            return ['mission_id' => $missionId] + array_filter($plan, static fn ($k) => !str_starts_with((string) $k, '_'), ARRAY_FILTER_USE_KEY);
        });
    }

    /**
     * Rückruf einer Mission auf dem Hinflug: Die Flotte kehrt um und braucht für den Rückweg
     * so lange wie bis zur Umkehr. Verbrauchter Treibstoff wird nicht erstattet.
     * @return array<string, mixed>
     */
    public function recall(int $fleetId, int $nowMs): array
    {
        return $this->db->transaction(function () use ($fleetId, $nowMs): array {
            $m = $this->db->fetchOne("SELECT * FROM fleet_missions WHERE fleet_id = ? AND state = 'outbound'", [$fleetId]);
            if ($m === null || (int) $m['arrive_at'] <= $nowMs) {
                throw new GameException('NOT_RECALLABLE', 'Nur Flotten auf dem Hinflug können zurückgerufen werden.', 409);
            }
            $returnAt = $nowMs + max(1, $nowMs - (int) $m['depart_at']);
            if ($m['event_id'] !== null) {
                $this->events->cancel((int) $m['event_id'], $nowMs);
            }
            $eventId = $this->events->schedule((int) $m['world_id'], self::EVENT_RETURN, 'fleet_mission', (int) $m['id'], $returnAt, ['fleet_id' => $fleetId], 100, 1, $nowMs);
            $this->db->execute(
                "UPDATE fleet_missions SET state = 'returning', return_at = ?, event_id = ?, result_json = ? WHERE id = ?",
                [$returnAt, $eventId, json_encode(['recalled_at' => $nowMs], JSON_THROW_ON_ERROR), (int) $m['id']],
            );
            return ['mission_id' => (int) $m['id'], 'return_at' => $returnAt];
        });
    }

    // ================================================================== Ereignisse

    public function handle(array $event): array
    {
        $m = $this->db->fetchOne('SELECT * FROM fleet_missions WHERE id = ?', [(int) $event['entity_id']]);
        if ($m === null) {
            return ['skipped' => true];
        }
        $at = (int) $event['run_at'];
        return match ((string) $event['event_type']) {
            self::EVENT_ARRIVE => $m['state'] === 'outbound' ? $this->arrive($m, $at) : ['skipped' => true],
            self::EVENT_RETURN => $m['state'] === 'returning' ? $this->returnHome($m, $at) : ['skipped' => true],
            default => ['skipped' => true],
        };
    }

    /**
     * @param array<string, mixed> $m
     * @return array<string, mixed>
     */
    private function arrive(array $m, int $at): array
    {
        $fleetId = (int) $m['fleet_id'];
        $f = $this->fleet($fleetId);
        $worldId = (int) $m['world_id'];
        $empireId = (int) $m['empire_id'];
        $target = Coordinate::parse((string) $m['target_coord']);
        switch ($m['mission']) {
            case 'explore':
                $found = $this->explore($f, $target, $at);
                $sys = $this->universe->system((int) $f['world_seed'], $target->galaxy, (int) $target->sector, (int) $target->system);
                $result = ['system' => (string) $target, 'name' => $sys['name'], 'bodies' => count($sys['bodies']), 'new_systems' => $found];
                $this->notifier->notify($worldId, $empireId, 'fleet', sprintf('Erkundung: %s', $sys['name']),
                    sprintf('%s hat %s (%s) erkundet: %d Himmelskörper. %d weitere Systeme in Sensorreichweite erfasst.', $f['name'], $sys['name'], (string) $target, count($sys['bodies']), $found),
                    $at, ['fleet_id' => $fleetId, 'coord' => (string) $target]);
                return $this->startReturn($m, $at, $result);
            case 'transport':
                $colonyId = $this->ownColonyAt($worldId, $empireId, (string) $target);
                if ($colonyId === null) {
                    $this->notifier->notify($worldId, $empireId, 'fleet', 'Transport nicht zugestellt', sprintf('%s fand bei %s keine eigene Kolonie vor und bringt die Fracht zurück.', $f['name'], (string) $target), $at, ['fleet_id' => $fleetId]);
                    return $this->startReturn($m, $at, ['delivered' => false, 'reason' => 'NO_COLONY']);
                }
                $delivered = $this->unload($f, $colonyId, $at, 'fleet_delivery');
                $this->notifier->notify($worldId, $empireId, 'fleet', 'Transport zugestellt',
                    sprintf('%s hat %s an %s geliefert.', $f['name'], $this->describeAmounts($delivered), (string) $this->db->fetchValue('SELECT name FROM colonies WHERE id = ?', [$colonyId])),
                    $at, ['fleet_id' => $fleetId, 'colony_id' => $colonyId]);
                return $this->startReturn($m, $at, ['delivered' => array_map(static fn (int $v) => Units::toUnits($v), $delivered)]);
            case 'station':
                $colonyId = $this->ownColonyAt($worldId, $empireId, (string) $target);
                $this->dock($fleetId, (string) $target, $colonyId);
                if ($colonyId !== null) {
                    $this->unload($this->fleet($fleetId), $colonyId, $at, 'fleet_delivery');
                }
                $this->finish($m, $at, 'completed', ['docked_at' => (string) $target, 'colony_id' => $colonyId]);
                $this->notifier->notify($worldId, $empireId, 'fleet', sprintf('%s stationiert', $f['name']), sprintf('Die Flotte ist bei %s eingetroffen.', (string) $target), $at, ['fleet_id' => $fleetId]);
                return ['mission_id' => (int) $m['id'], 'stationed' => true];
            case 'colonize':
                return $this->colonize($m, $f, $target, $at);
            case 'construct':
                return $this->construct($m, $f, $target, $at);
        }
        return ['skipped' => true];
    }

    /**
     * Stationsbau am Ziel: Ein Konstruktionsschiff wird zum Kern, die Fracht ins Stationslager.
     * Scheitert der Bau (Platz inzwischen belegt), kehrt die Flotte mit dem Bausatz zurück.
     * @param array<string, mixed> $m
     * @param array<string, mixed> $f
     * @return array<string, mixed>
     */
    private function construct(array $m, array $f, Coordinate $target, int $at): array
    {
        $fleetId = (int) $f['id'];
        $worldId = (int) $m['world_id'];
        $empireId = (int) $m['empire_id'];
        $params = (array) json_decode((string) $m['params_json'], true);
        $builder = null;
        foreach ($this->units($fleetId) as $sid => $n) {
            if ($this->content->ship($sid)['role'] === 'construction') {
                $builder = $sid;
                break;
            }
        }
        try {
            if ($builder === null) {
                throw new GameException('NO_CONSTRUCTION_SHIP', 'Kein Konstruktionsschiff mehr in der Flotte.', 422);
            }
            $name = (string) ($params['station_name'] ?? $this->stations->defaultName((int) $f['world_seed'], $target));
            $stationId = $this->stations->found($worldId, $empireId, $target, $name, $at);
        } catch (GameException $e) {
            $this->returnKit($m, $fleetId, $at);
            $this->notifier->notify($worldId, $empireId, 'fleet', 'Stationsbau gescheitert', sprintf('%s: %s Die Flotte kehrt mit dem Bausatz zurück.', $f['name'], $e->getMessage()), $at, ['fleet_id' => $fleetId, 'coord' => (string) $target]);
            return $this->startReturn($m, $at, ['constructed' => false, 'kit_returned' => true, 'reason' => $e->errorCode, 'message' => $e->getMessage()]);
        }
        $this->removeUnits($fleetId, $builder, 1);
        // Mitgebrachte Fracht wird der Grundstock der Station
        $cargo = $this->cargo($fleetId);
        if ($cargo !== []) {
            $this->ledger->debit($worldId, 'fleet', $fleetId, $cargo, 'station_founding', 'station', $stationId, $at);
            $this->ledger->credit($worldId, 'station', $stationId, $cargo, 'station_founding', 'fleet', $fleetId, $at);
        }
        $this->dock($fleetId, (string) $target, $this->ownColonyAt($worldId, $empireId, (string) $target));
        $this->finish($m, $at, 'completed', ['constructed' => true, 'station_id' => $stationId, 'name' => $name]);
        if ($this->units($fleetId) === []) {
            $this->deleteFleet($fleetId);
        }
        $this->notifier->notify($worldId, $empireId, 'station', sprintf('Bau von %s begonnen', $name),
            sprintf('Das Konstruktionsschiff errichtet bei %s den Stationskern.%s', (string) $target, $cargo !== [] ? ' Eingelagert: ' . $this->describeAmounts($cargo) . '.' : ''),
            $at, ['station_id' => $stationId, 'coord' => (string) $target]);
        return ['mission_id' => (int) $m['id'], 'station_id' => $stationId];
    }

    /**
     * Legt den bezahlten Bausatz eines nicht errichteten Stationskerns als Fracht in die Flotte (einmalig).
     * @param array<string, mixed> $m
     */
    private function returnKit(array $m, int $fleetId, int $at): void
    {
        $kit = array_map('intval', (array) (((array) json_decode((string) $m['params_json'], true))['kit'] ?? []));
        if ($kit !== []) {
            $this->ledger->credit((int) $m['world_id'], 'fleet', $fleetId, $kit, 'station_kit_return', 'fleet_mission', (int) $m['id'], $at);
        }
    }

    /**
     * @param array<string, mixed> $m
     * @param array<string, mixed> $f
     * @return array<string, mixed>
     */
    private function colonize(array $m, array $f, Coordinate $target, int $at): array
    {
        $fleetId = (int) $f['id'];
        $worldId = (int) $m['world_id'];
        $empireId = (int) $m['empire_id'];
        $params = (array) json_decode((string) $m['params_json'], true);
        try {
            if ($this->stats($this->units($fleetId))['colony_ships'] < 1) {
                throw new GameException('NO_COLONY_SHIP', 'Kein Kolonieschiff mehr in der Flotte.', 422);
            }
            $this->colonizable($f, $target);
            $name = (string) ($params['colony_name'] ?? $this->defaultColonyName((int) $f['world_seed'], $target));
            $bodyId = $this->worlds->ensureBody($worldId, $target, $this->universe->body((int) $f['world_seed'], $target));
            $colonyId = $this->ownership->establish($worldId, $empireId, $bodyId, $name, $at);
        } catch (GameException $e) {
            $this->notifier->notify($worldId, $empireId, 'fleet', 'Kolonisierung gescheitert', sprintf('%s: %s Die Flotte kehrt zurück.', $f['name'], $e->getMessage()), $at, ['fleet_id' => $fleetId, 'coord' => (string) $target]);
            return $this->startReturn($m, $at, ['colonized' => false, 'reason' => $e->errorCode, 'message' => $e->getMessage()]);
        }
        foreach ((array) ($this->cfg()['colony_start_buildings'] ?? []) as $b => $lvl) {
            $this->db->insert('building_instances', ['colony_id' => $colonyId, 'building_id' => (string) $b, 'level' => (int) $lvl, 'enabled' => 1]);
        }
        // Ein Kolonieschiff wird verbraucht; Fracht der Flotte wird der Grundstock der neuen Kolonie
        $colonyShip = null;
        foreach ($this->units($fleetId) as $sid => $n) {
            if ($this->content->ship($sid)['role'] === 'colony') {
                $colonyShip = $sid;
                break;
            }
        }
        $this->removeUnits($fleetId, (string) $colonyShip, 1);
        $this->worlds->discover($worldId, $empireId, (string) $target->systemCoord(), 3, $at);
        $this->dock($fleetId, (string) $target, $colonyId);
        $delivered = $this->unload($this->fleet($fleetId), $colonyId, $at, 'colony_founding');
        $this->finish($m, $at, 'completed', ['colonized' => true, 'colony_id' => $colonyId, 'name' => $name]);
        if ($this->units($fleetId) === []) {
            $this->deleteFleet($fleetId);
        }
        $this->notifier->notify($worldId, $empireId, 'colony', sprintf('Kolonie %s gegründet', $name),
            sprintf('Das Kolonieschiff ist bei %s gelandet.%s', (string) $target, $delivered !== [] ? ' Mitgebrachte Vorräte: ' . $this->describeAmounts($delivered) . '.' : ''),
            $at, ['colony_id' => $colonyId, 'coord' => (string) $target]);
        return ['mission_id' => (int) $m['id'], 'colony_id' => $colonyId];
    }

    /**
     * Umkehr am Ziel: Rückflug dauert so lange wie der Hinflug.
     * @param array<string, mixed> $m
     * @param array<string, mixed> $result
     * @return array<string, mixed>
     */
    private function startReturn(array $m, int $at, array $result): array
    {
        $returnAt = $at + max(1, (int) $m['arrive_at'] - (int) $m['depart_at']);
        $eventId = $this->events->schedule((int) $m['world_id'], self::EVENT_RETURN, 'fleet_mission', (int) $m['id'], $returnAt, ['fleet_id' => (int) $m['fleet_id']], 100, 1, $at);
        $this->db->execute(
            "UPDATE fleet_missions SET state = 'returning', return_at = ?, event_id = ?, result_json = ? WHERE id = ?",
            [$returnAt, $eventId, json_encode($result, JSON_THROW_ON_ERROR), (int) $m['id']],
        );
        return ['mission_id' => (int) $m['id'], 'returning' => true, 'return_at' => $returnAt];
    }

    /**
     * @param array<string, mixed> $m
     * @return array<string, mixed>
     */
    private function returnHome(array $m, int $at): array
    {
        $fleetId = (int) $m['fleet_id'];
        $worldId = (int) $m['world_id'];
        $empireId = (int) $m['empire_id'];
        $origin = (string) $m['origin_coord'];
        $colonyId = $this->ownColonyAt($worldId, $empireId, $origin);
        $this->dock($fleetId, $origin, $colonyId);
        $result = (array) json_decode((string) ($m['result_json'] ?? '{}'), true);
        // Zurückgerufener Stationsbau: Bausatz kommt mit zurück
        if ($m['mission'] === 'construct' && !($result['kit_returned'] ?? false)) {
            $this->returnKit($m, $fleetId, $at);
            $result['kit_returned'] = true;
        }
        $f = $this->fleet($fleetId);
        if ($colonyId !== null) {
            $this->unload($f, $colonyId, $at, 'fleet_return');
        }
        $failed = ($result['colonized'] ?? null) === false || ($result['constructed'] ?? null) === false;
        $this->finish($m, $at, $failed ? 'failed' : 'completed', $result + ['returned_at' => $at]);
        $this->notifier->notify($worldId, $empireId, 'fleet', sprintf('%s zurückgekehrt', $f['name']), sprintf('Die Flotte ist wieder bei %s.', $origin), $at, ['fleet_id' => $fleetId]);
        return ['mission_id' => (int) $m['id'], 'returned' => true];
    }

    /**
     * @param array<string, mixed> $m
     * @param array<string, mixed> $result
     */
    private function finish(array $m, int $at, string $state, array $result): void
    {
        $this->db->execute(
            'UPDATE fleet_missions SET state = ?, completed_at = ?, event_id = NULL, result_json = ? WHERE id = ?',
            [$state, $at, json_encode($result, JSON_THROW_ON_ERROR), (int) $m['id']],
        );
    }

    /**
     * Erkundung: Zielsystem vollständig, dazu die nächsten Nachbarsysteme je nach Sensorstärke.
     * @param array<string, mixed> $f
     * @return int Anzahl neu erfasster Nachbarsysteme
     */
    private function explore(array $f, Coordinate $system, int $at): int
    {
        $worldId = (int) $f['world_id'];
        $empireId = (int) $f['empire_id'];
        $this->worlds->discover($worldId, $empireId, (string) $system, 3, $at);
        $sensor = $this->stats($this->units((int) $f['id']))['sensor'];
        $count = $sensor * (int) ($this->cfg()['explore_neighbours_per_sensor'] ?? 1);
        $new = 0;
        if ($count > 0) {
            foreach ($this->universe->neighbours((int) $f['world_seed'], $system->galaxy, (int) $system->sector, (int) $system->system, $count) as $n) {
                if (!$this->isDiscovered($empireId, $n['coord'])) {
                    $new++;
                }
                $this->worlds->discover($worldId, $empireId, $n['coord'], 1, $at);
            }
        }
        return $new;
    }

    // ================================================================== Hilfen

    /**
     * Prüft ein Kolonisierungsziel.
     * @param array<string, mixed> $f
     * @return array{habitability:int, fields:int, type:string}
     */
    private function colonizable(array $f, Coordinate $to): array
    {
        try {
            $body = $this->universe->body((int) $f['world_seed'], $to);
        } catch (\InvalidArgumentException | \OutOfRangeException) {
            throw new GameException('INVALID_TARGET', 'Dieser Himmelskörper existiert nicht.', 422);
        }
        if (!$body['colonizable'] || $body['type'] === 'asteroid_belt') {
            throw new GameException('UNSUITABLE_PLANET', 'Dieser Himmelskörper lässt sich nicht besiedeln.', 422);
        }
        $occupied = $this->db->fetchValue('SELECT 1 FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE b.world_id = ? AND b.coord = ?', [(int) $f['world_id'], (string) $to]);
        if ($occupied) {
            throw new GameException('ALREADY_COLONIZED', 'Dieser Planet ist bereits besiedelt.', 409);
        }
        $species = $this->content->speciesDef((string) $this->db->fetchValue('SELECT species_id FROM empires WHERE id = ?', [(int) $f['empire_id']]));
        $hab = Habitability::evaluate($species, $body);
        $min = (int) ($this->cfg()['colonize_min_habitability'] ?? 30);
        if ($hab['score'] < $min) {
            throw new GameException('UNSUITABLE_PLANET', sprintf('Bewohnbarkeit %d %% – für eine Kolonie sind mindestens %d %% nötig.', $hab['score'], $min), 422);
        }
        return ['habitability' => $hab['score'], 'fields' => (int) $body['fields'], 'type' => (string) $body['type']];
    }

    private function defaultColonyName(int $seed, Coordinate $c): string
    {
        $header = $this->universe->systemHeader($seed, $c->galaxy, (int) $c->sector, (int) $c->system);
        return mb_substr($header['name'] . ' ' . self::roman((int) $c->planet), 0, 40);
    }

    private static function roman(int $n): string
    {
        $map = ['X' => 10, 'IX' => 9, 'V' => 5, 'IV' => 4, 'I' => 1];
        $out = '';
        foreach ($map as $sym => $val) {
            while ($n >= $val) {
                $out .= $sym;
                $n -= $val;
            }
        }
        return $out;
    }

    private function isDiscovered(int $empireId, string $systemCoord): bool
    {
        return (bool) $this->db->fetchValue("SELECT 1 FROM discovered_objects WHERE empire_id = ? AND object_type = 'system' AND coord = ?", [$empireId, $systemCoord]);
    }

    /** @param array<string, mixed> $f */
    private function ownColonyOf(array $f): ?int
    {
        if ($f['status'] !== 'docked' || $f['location_coord'] === null) {
            return null;
        }
        return $this->ownColonyAt((int) $f['world_id'], (int) $f['empire_id'], (string) $f['location_coord']);
    }

    private function ownColonyAt(int $worldId, int $empireId, string $coord): ?int
    {
        $id = $this->db->fetchValue(
            'SELECT c.id FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.world_id = ? AND c.empire_id = ? AND b.coord = ?',
            [$worldId, $empireId, $coord],
        );
        return $id === null ? null : (int) $id;
    }

    /** @return array<string, mixed> */
    private function docked(int $fleetId): array
    {
        $f = $this->fleet($fleetId);
        if ($f['status'] !== 'docked') {
            throw new GameException('FLEET_BUSY', 'Die Flotte ist unterwegs und kann gerade nicht verändert werden.', 409);
        }
        return $f;
    }

    private function dock(int $fleetId, string $coord, ?int $colonyId): void
    {
        $this->db->execute("UPDATE fleets SET status = 'docked', location_coord = ?, colony_id = ? WHERE id = ?", [$coord, $colonyId, $fleetId]);
    }

    /**
     * Entlädt die gesamte Fracht in eine Kolonie (nach Fortschreibung ihrer Bestände).
     * @param array<string, mixed> $f
     * @return array<string, int> entladene Mengen (Milli)
     */
    private function unload(array $f, int $colonyId, int $at, string $reason): array
    {
        $cargo = $this->cargo((int) $f['id']);
        if ($cargo === []) {
            return [];
        }
        $this->colonies->settle($colonyId, $at);
        $this->ledger->debit((int) $f['world_id'], 'fleet', (int) $f['id'], $cargo, $reason, 'colony', $colonyId, $at);
        $this->ledger->credit((int) $f['world_id'], 'colony', $colonyId, $cargo, $reason, 'fleet', (int) $f['id'], $at);
        return $cargo;
    }

    private function deleteFleet(int $fleetId): void
    {
        $this->db->execute("DELETE FROM resource_balances WHERE holder_type = 'fleet' AND holder_id = ?", [$fleetId]);
        $this->db->execute('DELETE FROM fleets WHERE id = ?', [$fleetId]);
    }

    /** @param array<string, int> $units */
    private function takeFromHangar(int $colonyId, array $units): void
    {
        foreach ($units as $sid => $n) {
            $changed = $this->db->execute('UPDATE ship_inventories SET count = count - ? WHERE colony_id = ? AND ship_id = ? AND count >= ?', [$n, $colonyId, $sid, $n]);
            if ($changed !== 1) {
                throw new GameException('NOT_ENOUGH_SHIPS', sprintf('Im Hangar liegen nicht genug Schiffe vom Typ %s.', $this->content->ship($sid)['name']), 422, ['ship_id' => $sid]);
            }
        }
        $this->db->execute('DELETE FROM ship_inventories WHERE colony_id = ? AND count = 0', [$colonyId]);
    }

    /** @param array<string, int> $units */
    private function addUnits(int $fleetId, array $units): void
    {
        foreach ($units as $sid => $n) {
            $this->db->execute(
                'INSERT INTO fleet_units (fleet_id, ship_id, count) VALUES (?, ?, ?) ON CONFLICT (fleet_id, ship_id) DO UPDATE SET count = count + excluded.count',
                [$fleetId, $sid, $n],
            );
        }
    }

    /** Entfernt $n Schiffe eines Typs; der Eintrag verschwindet, wenn keines übrig bleibt (count ≥ 1). */
    private function removeUnits(int $fleetId, string $shipId, int $n): void
    {
        $this->db->execute('DELETE FROM fleet_units WHERE fleet_id = ? AND ship_id = ? AND count <= ?', [$fleetId, $shipId, $n]);
        $this->db->execute('UPDATE fleet_units SET count = count - ? WHERE fleet_id = ? AND ship_id = ?', [$n, $fleetId, $shipId]);
    }

    /**
     * @param array<array-key, mixed> $ships
     * @return array<string, int>
     */
    private function shipSelection(array $ships): array
    {
        $out = [];
        foreach ($ships as $sid => $n) {
            if (!is_string($sid) || !$this->content->hasShip($sid)) {
                throw new GameException('UNKNOWN_SHIP', 'Unbekannter Schiffstyp.', 422);
            }
            if (!is_int($n) || $n < 0 || $n > 100_000) {
                throw new GameException('INVALID_QUANTITY', 'Anzahl muss eine ganze Zahl ≥ 0 sein.', 422, ['ship_id' => $sid]);
            }
            if ($n > 0) {
                $out[$sid] = $n;
            }
        }
        if ($out === []) {
            throw new GameException('NO_SHIPS', 'Bitte mindestens ein Schiff auswählen.', 422);
        }
        ksort($out);
        return $out;
    }

    /**
     * @param array<array-key, mixed> $cargo {resource_id: Einheiten}
     * @return array<string, int> Milli-Einheiten
     */
    private function cargoSelection(array $cargo): array
    {
        $out = [];
        foreach ($cargo as $res => $amount) {
            if (!is_string($res) || !$this->transportable($res)) {
                throw new GameException('INVALID_CARGO', 'Dieser Rohstoff lässt sich nicht transportieren.', 422, ['resource' => $res]);
            }
            if ((!is_int($amount) && !is_float($amount)) || $amount < 0 || $amount > 1e9) {
                throw new GameException('INVALID_CARGO', 'Frachtmengen müssen Zahlen ≥ 0 sein.', 422, ['resource' => $res]);
            }
            $milli = (int) floor((float) $amount * Units::SCALE);
            if ($milli > 0) {
                $out[$res] = $milli;
            }
        }
        return $out;
    }

    private function name(string $name): string
    {
        return WorldService::text($name, 'name', 2, (int) ($this->cfg()['max_name_length'] ?? 40));
    }

    private function colonyName(string $name): string
    {
        return WorldService::text($name, 'colony_name', 2, 40);
    }

    /** @param array<string, int> $milli */
    private function describeAmounts(array $milli): string
    {
        $parts = [];
        foreach ($milli as $res => $v) {
            $parts[] = sprintf('%s %s', number_format(Units::toUnits($v), 0, ',', '.'), $this->content->resource($res)['name']);
        }
        return $parts === [] ? 'nichts' : implode(', ', $parts);
    }
}
