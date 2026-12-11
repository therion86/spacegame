<?php

declare(strict_types=1);

namespace Aeternis\Application;

use Aeternis\Domain\GameException;
use Aeternis\GameEngine\Content;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Research\VisibleInfrastructure;
use Aeternis\Species\Habitability;
use Aeternis\Universe\Coordinate;
use Aeternis\Universe\UniverseGenerator;

/**
 * Lesender Zugriff auf das Universum mit Fog of War und Besitzinformationen.
 *
 * Vor der Gründung (Weltstatus "setup") steht dem Spieler eine vollständige
 * Fernerkundung zur Verfügung, damit der Heimatplanet frei gewählt werden kann.
 * Danach sind Planetendetails nur für entdeckte Systeme sichtbar.
 */
final class UniverseService
{
    public function __construct(
        private readonly Database $db,
        private readonly Content $content,
        private readonly UniverseGenerator $gen,
    ) {
    }

    /**
     * @param array<string, mixed> $world
     * @return list<array<string, mixed>>
     */
    public function galaxies(array $world): array
    {
        return $this->gen->galaxies((int) $world['seed']);
    }

    /**
     * @param array<string, mixed> $world
     * @param array<string, mixed> $empire
     * @return array<string, mixed>
     */
    public function galaxyMap(array $world, array $empire, int $g): array
    {
        $this->assertGalaxy($g);
        $seed = (int) $world['seed'];
        $own = [];
        foreach ($this->db->fetchAll(
            'SELECT b.sector, COUNT(*) AS n FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id
              WHERE c.empire_id = ? AND b.galaxy = ? GROUP BY b.sector',
            [(int) $empire['id'], $g],
        ) as $r) {
            $own[(int) $r['sector']] = (int) $r['n'];
        }
        $explored = [];
        foreach ($this->db->fetchAll(
            "SELECT coord FROM discovered_objects WHERE empire_id = ? AND object_type = 'system' AND coord LIKE ?",
            [(int) $empire['id'], sprintf('G-%03d/%%', $g)],
        ) as $r) {
            $c = Coordinate::parse((string) $r['coord']);
            $explored[(int) $c->sector] = ($explored[(int) $c->sector] ?? 0) + 1;
        }
        return [
            'galaxy' => $this->gen->galaxy($seed, $g),
            'grid' => $this->gen->grid(),
            'ly_per_sector' => UniverseGenerator::LY_PER_SECTOR,
            'counts' => $this->gen->sectorCounts($seed, $g),
            'own_sectors' => $own,
            'explored_sectors' => $explored,
        ];
    }

    /**
     * @param array<string, mixed> $world
     * @param array<string, mixed> $empire
     * @return array<string, mixed>
     */
    public function sector(array $world, array $empire, int $g, int $sector): array
    {
        $this->assertGalaxy($g);
        $grid = $this->gen->grid();
        if ($sector < 0 || $sector >= $grid * $grid) {
            throw new GameException('NOT_FOUND', 'Sektor existiert nicht.', 404);
        }
        $seed = (int) $world['seed'];
        $setup = $world['status'] === 'setup';
        $species = $this->content->speciesDef((string) $empire['species_id']);
        $discovered = $this->discoveredSystems((int) $empire['id']);
        $occupied = $this->occupiedSystems((int) $world['id']);
        $systems = [];
        foreach ($this->gen->sectorSystems($seed, $g, $sector) as $sys) {
            $known = $setup || isset($discovered[$sys['coord']]);
            $entry = [
                'coord' => $sys['coord'],
                'name' => $known ? $sys['name'] : null,
                'position' => $sys['position'],
                'star' => ['class' => $sys['star']['class'], 'color' => $sys['star']['color'], 'luminosity' => $sys['star']['luminosity']],
                'binary' => $sys['companion'] !== null,
                'nebula' => $sys['nebula'],
                'known' => $known,
                'planet_count' => $known ? $sys['planet_count'] : null,
                'colonized' => $known ? ($occupied[$sys['coord']] ?? 0) : null,
            ];
            if ($setup) {
                $occupiedBodies ??= $this->colonizedBodies((int) $world['id']);
                $full = $this->gen->system($seed, $g, $sector, (int) $sys['system']);
                $suitable = 0;
                foreach ($full['bodies'] as $b) {
                    if ($this->homeworldEligible($species, $b, Habitability::evaluate($species, $b)) && !isset($occupiedBodies[$b['coord']])) {
                        $suitable++;
                    }
                }
                $entry['suitable_count'] = $suitable;
            }
            $systems[] = $entry;
        }
        return [
            'coord' => (string) new Coordinate($g, $sector),
            'galaxy' => $g,
            'sector' => $sector,
            'grid' => $grid,
            'x' => $sector % $grid,
            'y' => intdiv($sector, $grid),
            'density' => round($this->gen->sectorDensity($seed, $g, $sector), 3),
            'systems' => $systems,
        ];
    }

    /**
     * @param array<string, mixed> $world
     * @param array<string, mixed> $empire
     * @return array<string, mixed>
     */
    public function system(array $world, array $empire, string $coord): array
    {
        try {
            $c = Coordinate::parse($coord);
            if ($c->sector === null || $c->system === null) {
                throw new \InvalidArgumentException();
            }
            $this->assertGalaxy($c->galaxy);
            $seed = (int) $world['seed'];
            $sys = $this->gen->system($seed, $c->galaxy, $c->sector, $c->system);
        } catch (\InvalidArgumentException | \OutOfRangeException) {
            throw new GameException('NOT_FOUND', 'Sonnensystem existiert nicht.', 404);
        }
        $setup = $world['status'] === 'setup';
        $known = $setup || isset($this->discoveredSystems((int) $empire['id'])[$sys['coord']]);
        $species = $this->content->speciesDef((string) $empire['species_id']);
        $neighbours = $this->gen->neighbours($seed, $c->galaxy, $c->sector, $c->system, 6);

        $result = [
            'coord' => $sys['coord'],
            'name' => $known ? $sys['name'] : 'Unbekanntes System',
            'known' => $known,
            'star' => $sys['star'],
            'companion' => $sys['companion'],
            'position' => $sys['position'],
            'nebula' => $sys['nebula'],
            'anomaly' => $known ? $sys['anomaly'] : null,
            'habitable_zone_au' => $sys['habitable_zone_au'],
            'frost_line_au' => $sys['frost_line_au'],
            'neighbours' => $neighbours,
            'bodies' => [],
        ];
        if (!$known) {
            return $result;
        }
        $owners = [];
        foreach ($this->db->fetchAll(
            'SELECT b.coord, c.id AS colony_id, c.name AS colony_name, c.is_homeworld, c.development_stage, e.id AS empire_id, e.name AS empire_name, e.color_primary, e.species_id
               FROM celestial_bodies b JOIN colonies c ON c.body_id = b.id JOIN empires e ON e.id = c.empire_id
              WHERE b.world_id = ? AND b.coord LIKE ?',
            [(int) $world['id'], $sys['coord'] . '/%'],
        ) as $r) {
            $owners[$r['coord']] = $r;
        }
        // Sichtbare Infrastruktur je Imperium (Satelliten, Flugverkehr): von außen beobachtbar
        $techLevels = [];
        $empireIds = array_values(array_unique(array_map(static fn (array $o): int => (int) $o['empire_id'], $owners)));
        if ($empireIds !== []) {
            foreach ($this->db->fetchAll(
                'SELECT empire_id, technology_id, level FROM empire_technologies WHERE empire_id IN (' . implode(',', array_fill(0, count($empireIds), '?')) . ')',
                $empireIds,
            ) as $r) {
                $techLevels[(int) $r['empire_id']][(string) $r['technology_id']] = (int) $r['level'];
            }
        }
        foreach ($sys['bodies'] as $b) {
            $hab = Habitability::evaluate($species, $b);
            $owner = $owners[$b['coord']] ?? null;
            $b['habitability'] = $hab;
            $b['owner'] = $owner === null ? null : [
                'empire_id' => (int) $owner['empire_id'],
                'empire_name' => $owner['empire_name'],
                'species_id' => $owner['species_id'],
                'color' => $owner['color_primary'],
                'colony_id' => (int) $owner['colony_id'] === 0 ? null : ((int) $owner['empire_id'] === (int) $empire['id'] ? (int) $owner['colony_id'] : null),
                'colony_name' => $owner['colony_name'],
                'is_homeworld' => (int) $owner['is_homeworld'] === 1,
                'development_stage' => (int) $owner['development_stage'],
                'orbital' => VisibleInfrastructure::fromLevels($this->content->technologies(), $techLevels[(int) $owner['empire_id']] ?? []),
            ];
            $b['homeworld_eligible'] = $setup && $owner === null && $this->homeworldEligible($species, $b, $hab);
            foreach ($b['moons'] as $i => $m) {
                $b['moons'][$i]['habitability'] = Habitability::evaluate($species, $m);
            }
            $result['bodies'][] = $b;
        }
        return $result;
    }

    /**
     * Einheitliche Regel für die freie Heimatweltwahl (identisch mit WorldService::foundHomeworld).
     * @param array<string, mixed> $species
     * @param array<string, mixed> $body
     * @param array{score:int} $hab
     */
    private function homeworldEligible(array $species, array $body, array $hab): bool
    {
        return (bool) ($body['colonizable'] ?? false)
            && $hab['score'] >= (int) $this->content->balance('homeworld_min_habitability', 55)
            && (int) ($body['fields'] ?? 0) >= (int) $this->content->balance('homeworld_min_fields', 100);
    }

    /** @return array<string, true> */
    private function discoveredSystems(int $empireId): array
    {
        $out = [];
        foreach ($this->db->fetchAll("SELECT coord FROM discovered_objects WHERE empire_id = ? AND object_type = 'system'", [$empireId]) as $r) {
            $out[$r['coord']] = true;
        }
        return $out;
    }

    /** @return array<string, int> */
    private function occupiedSystems(int $worldId): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT b.galaxy, b.sector, b.system, COUNT(*) AS n FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.world_id = ? GROUP BY b.galaxy, b.sector, b.system', [$worldId]) as $r) {
            $out[(string) new Coordinate((int) $r['galaxy'], (int) $r['sector'], (int) $r['system'])] = (int) $r['n'];
        }
        return $out;
    }

    /** @return array<string, true> Koordinaten besiedelter Himmelskörper */
    private function colonizedBodies(int $worldId): array
    {
        $out = [];
        foreach ($this->db->fetchAll('SELECT b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.world_id = ?', [$worldId]) as $r) {
            $out[(string) $r['coord']] = true;
        }
        return $out;
    }

    private function assertGalaxy(int $g): void
    {
        if ($g < 1 || $g > $this->gen->galaxyCount()) {
            throw new GameException('NOT_FOUND', 'Galaxie existiert nicht.', 404);
        }
    }
}
