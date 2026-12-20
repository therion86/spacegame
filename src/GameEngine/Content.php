<?php

declare(strict_types=1);

namespace Aeternis\GameEngine;

/**
 * Zentrale, unveränderliche Sicht auf alle datengetriebenen Spielinhalte aus config/.
 * Gemeinsam genutzt von API (PHP-FPM) und Worker – Spielregeln existieren nur einmal.
 */
final class Content
{
    /** @var array<string, array<string, mixed>> */
    private array $resources;
    /** @var array<string, array<string, mixed>> */
    private array $buildings;
    /** @var array<string, array<string, mixed>> */
    private array $species;
    /** @var array<string, array<string, mixed>> */
    private array $technologies;
    /** @var array<string, array<string, mixed>> */
    private array $ships;
    /** @var array<string, mixed> */
    private array $balance;
    /** @var array<string, mixed> */
    private array $universe;
    /** @var array<string, array<string, mixed>> */
    private array $stationModules;
    private float $stationLevelGain;
    /** @var array<string, int> */
    private array $versions;

    public function __construct(string $configDir)
    {
        $load = static function (string $file) use ($configDir): array {
            $path = rtrim($configDir, '/\\') . '/' . $file;
            $data = require $path;
            if (!is_array($data)) {
                throw new \RuntimeException("Ungültige Konfiguration: $file");
            }
            return $data;
        };
        $r = $load('resources/resources.php');
        $b = $load('buildings/buildings.php');
        $s = $load('species/species.php');
        $m = $load('station_modules/station_modules.php');
        $t = $load('technologies/technologies.php');
        $sh = $load('ships/ships.php');
        $this->ships = $sh['ships'];
        $this->technologies = $t['technologies'];
        $this->resources = $r['resources'];
        $this->buildings = $b['buildings'];
        $this->species = $s['species'];
        $this->stationModules = $m['modules'];
        $this->stationLevelGain = (float) ($m['level_gain'] ?? 0.5);
        $this->balance = $load('balance/balance.php');
        $this->universe = $load('balance/universe.php');
        $this->versions = [
            'resources' => (int) $r['version'],
            'buildings' => (int) $b['version'],
            'species' => (int) $s['version'],
            'station_modules' => (int) $m['version'],
            'technologies' => (int) $t['version'],
            'ships' => (int) $sh['version'],
            'balance' => (int) $this->balance['version'],
            'universe' => (int) $this->universe['generator_version'],
        ];
        $this->validate();
    }

    /** @return array<string, array<string, mixed>> */
    public function resources(): array
    {
        return $this->resources;
    }

    /** @return array<string, mixed> */
    public function resource(string $id): array
    {
        return $this->resources[$id] ?? throw new \OutOfBoundsException("Unbekannte Ressource: $id");
    }

    public function hasResource(string $id): bool
    {
        return isset($this->resources[$id]);
    }

    /** @return array<string, array<string, mixed>> */
    public function buildings(): array
    {
        return $this->buildings;
    }

    /** @return array<string, mixed> */
    public function building(string $id): array
    {
        return $this->buildings[$id] ?? throw new \OutOfBoundsException("Unbekanntes Gebäude: $id");
    }

    public function hasBuilding(string $id): bool
    {
        return isset($this->buildings[$id]);
    }

    /** @return array<string, array<string, mixed>> */
    public function technologies(): array
    {
        return $this->technologies;
    }

    /** @return array<string, mixed> */
    public function technology(string $id): array
    {
        return $this->technologies[$id] ?? throw new \OutOfBoundsException("Unbekannte Technologie: $id");
    }

    public function hasTechnology(string $id): bool
    {
        return isset($this->technologies[$id]);
    }

    /** @return array<string, array<string, mixed>> */
    public function ships(): array
    {
        return $this->ships;
    }

    /** @return array<string, mixed> */
    public function ship(string $id): array
    {
        return $this->ships[$id] ?? throw new \OutOfBoundsException("Unbekannter Schiffstyp: $id");
    }

    public function hasShip(string $id): bool
    {
        return isset($this->ships[$id]);
    }

    /** @return array<string, array<string, mixed>> */
    public function species(): array
    {
        return $this->species;
    }

    /** @return array<string, mixed> */
    public function speciesDef(string $id): array
    {
        return $this->species[$id] ?? throw new \OutOfBoundsException("Unbekannte Spezies: $id");
    }

    /** @return array<string, array<string, mixed>> */
    public function stationModules(): array
    {
        return $this->stationModules;
    }

    /** @return array<string, mixed> */
    public function stationModule(string $id): array
    {
        return $this->stationModules[$id] ?? throw new \OutOfBoundsException("Unbekanntes Stationsmodul: $id");
    }

    public function hasStationModule(string $id): bool
    {
        return isset($this->stationModules[$id]);
    }

    /** Zuwachs der Modulwerte je Stufe über 1 (Faktor 1 + gain × (Stufe − 1)). */
    public function stationLevelGain(): float
    {
        return $this->stationLevelGain;
    }

    public function balance(string $key, mixed $default = null): mixed
    {
        return $this->balance[$key] ?? $default;
    }

    /** @return array<string, mixed> */
    public function universeConfig(): array
    {
        return $this->universe;
    }

    /** @return array<string, int> */
    public function versions(): array
    {
        return $this->versions;
    }

    /** Konsistenzprüfung der Inhaltsdefinitionen (fehlende Referenzen, Zyklen). */
    private function validate(): void
    {
        foreach ($this->buildings as $id => $b) {
            foreach (['produces', 'consumes', 'cost'] as $k) {
                foreach (array_keys($b[$k] ?? []) as $res) {
                    if (!isset($this->resources[$res])) {
                        throw new \RuntimeException("Gebäude $id referenziert unbekannte Ressource $res");
                    }
                }
            }
            foreach (array_keys($b['requires']['buildings'] ?? []) as $req) {
                if (!isset($this->buildings[$req])) {
                    throw new \RuntimeException("Gebäude $id benötigt unbekanntes Gebäude $req");
                }
            }
        }
        // Zyklusprüfung im Gebäudevoraussetzungsgraphen (DFS)
        $state = [];
        foreach (array_keys($this->buildings) as $id) {
            $this->visitRequirements((string) $id, $state);
        }
        // Technologiebaum: DAG, Verweise, Erreichbarkeit (auch über Gebäude)
        \Aeternis\Research\TechTree::validate($this->technologies, $this->buildings, $this->resources);
        \Aeternis\Ships\ShipCatalog::validate($this->ships, $this->technologies, $this->buildings, $this->resources);
        foreach ($this->species as $id => $sp) {
            \Aeternis\Species\Architecture::validate((string) $id, (array) ($sp['architecture'] ?? []));
            \Aeternis\Species\TownNames::validate((string) $id, (array) ($sp['town_names'] ?? []));
        }
        \Aeternis\Stations\StationCatalog::validate($this->stationModules, $this->technologies, $this->resources, (array) ($this->balance['stations'] ?? []));
    }

    /** @param array<string, int> $state 1 = in Bearbeitung, 2 = fertig */
    private function visitRequirements(string $id, array &$state): void
    {
        $s = $state[$id] ?? 0;
        if ($s === 1) {
            throw new \RuntimeException("Zirkuläre Gebäudevoraussetzung bei $id");
        }
        if ($s === 2) {
            return;
        }
        $state[$id] = 1;
        foreach (array_keys($this->buildings[$id]['requires']['buildings'] ?? []) as $req) {
            $this->visitRequirements((string) $req, $state);
        }
        $state[$id] = 2;
    }
}
