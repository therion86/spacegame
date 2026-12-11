<?php

declare(strict_types=1);

namespace Aeternis\Stations;

/**
 * Prüfung der Stationsmodule aus config/station_modules beim Laden (Projektregel 2).
 * Fehler sind Konfigurationsfehler und brechen den Start ab.
 */
final class StationCatalog
{
    public const CATEGORIES = ['structure', 'energy', 'logistics', 'defense', 'industry', 'research'];
    public const TYPES = ['core', 'connector', 'generator', 'dock', 'storage', 'weapon', 'shield', 'extractor', 'sensor'];
    public const CONNECTION_TYPES = ['standard'];
    public const STATS = ['storage', 'docking', 'defense', 'shield', 'sensor'];
    public const BODY_TYPES = ['terran', 'desert', 'ice', 'ocean', 'volcanic', 'toxic', 'crystal', 'barren', 'gas_giant', 'ice_giant', 'super_earth', 'dwarf', 'asteroid_belt'];

    /**
     * Priorität bei Energiemangel (Spezifikation Abschnitt 20): kleinere Zahl = wird zuletzt abgeschaltet.
     * Struktur hält die Station zusammen, Verteidigung vor Logistik, Industrie und Forschung zuletzt.
     */
    public const PRIORITY = ['structure' => 0, 'defense' => 1, 'logistics' => 2, 'industry' => 3, 'research' => 4, 'energy' => 5];

    /**
     * @param array<string, array<string, mixed>> $modules
     * @param array<string, array<string, mixed>> $technologies
     * @param array<string, array<string, mixed>> $resources
     * @param array<string, mixed> $balance stations-Block aus config/balance
     */
    public static function validate(array $modules, array $technologies, array $resources, array $balance): void
    {
        $tiers = (array) ($balance['tiers'] ?? []);
        $cores = 0;
        foreach ($modules as $id => $m) {
            $fail = static fn (string $msg) => throw new \RuntimeException("Stationsmodul $id: $msg");
            foreach (['name', 'description', 'category', 'type', 'tier', 'cost', 'build_time', 'max_level', 'energy', 'slots', 'structure', 'dimensions', 'connection_points', 'requires', 'visual'] as $k) {
                if (!array_key_exists($k, $m)) {
                    $fail("Feld $k fehlt");
                }
            }
            if (!in_array($m['category'], self::CATEGORIES, true)) {
                $fail('unbekannte Kategorie ' . $m['category']);
            }
            if (!in_array($m['type'], self::TYPES, true)) {
                $fail('unbekannter Typ ' . $m['type']);
            }
            if ($m['type'] === 'core') {
                $cores++;
            }
            if ((int) $m['tier'] < 1 || !isset($tiers[(int) $m['tier']])) {
                $fail('Stufe außerhalb der Ausbaustufen');
            }
            if ((int) $m['max_level'] < 1 || (int) $m['build_time'] < 1 || (int) $m['slots'] < 0) {
                $fail('max_level, build_time oder slots ungültig');
            }
            foreach (array_merge(array_keys((array) $m['cost']), array_keys((array) ($m['produces'] ?? []))) as $res) {
                if (!isset($resources[$res])) {
                    $fail("unbekannte Ressource $res");
                }
            }
            foreach (array_keys((array) $m['stats']) as $stat) {
                if (!in_array($stat, self::STATS, true)) {
                    $fail("unbekannter Kennwert $stat");
                }
            }
            foreach ((array) ($m['orbit'] ?? []) as $type) {
                if (!in_array($type, self::BODY_TYPES, true)) {
                    $fail("unbekannter Körpertyp $type");
                }
            }
            foreach ((array) ($m['requires']['technologies'] ?? []) as $tech => $lvl) {
                if (!isset($technologies[$tech])) {
                    $fail("unbekannte Technologie $tech");
                }
                if ((int) $lvl < 1 || (int) $lvl > (int) $technologies[$tech]['max_level']) {
                    $fail("Technologiestufe $tech $lvl außerhalb des Bereichs");
                }
            }
            $dims = (array) $m['dimensions'];
            if (count($dims) !== 3 || min($dims) <= 0) {
                $fail('dimensions muss drei positive Werte haben');
            }
            $points = (array) $m['connection_points'];
            if ($points === []) {
                $fail('mindestens ein Anschlusspunkt nötig');
            }
            $ids = [];
            foreach ($points as $p) {
                $pid = (string) $p['id'];
                if (isset($ids[$pid])) {
                    $fail("Anschlusspunkt $pid doppelt");
                }
                $ids[$pid] = true;
                if (!in_array($p['type'], self::CONNECTION_TYPES, true)) {
                    $fail("Anschlusspunkt $pid: unbekannter Typ");
                }
                $n = array_map('intval', (array) $p['normal']);
                $axis = array_keys(array_filter($n, static fn (int $v) => $v !== 0));
                if (count($axis) !== 1 || abs($n[$axis[0]]) !== 1) {
                    $fail("Anschlusspunkt $pid: Normale muss eine Achse sein");
                }
                $a = $axis[0];
                if (abs((float) $p['pos'][$a] - $n[$a] * (float) $dims[$a] / 2) > 1e-6) {
                    $fail("Anschlusspunkt $pid liegt nicht auf der Oberfläche");
                }
            }
        }
        if ($cores !== 1) {
            throw new \RuntimeException('Es muss genau einen Stationskern geben.');
        }
        $prev = 0;
        for ($t = 1; $t <= count($tiers); $t++) {
            $tier = (array) ($tiers[$t] ?? throw new \RuntimeException("Ausbaustufe $t fehlt"));
            if ((int) $tier['slots'] <= $prev) {
                throw new \RuntimeException("Ausbaustufe $t: Modulplätze müssen steigen");
            }
            $prev = (int) $tier['slots'];
            foreach (array_keys((array) ($tier['cost'] ?? [])) as $res) {
                if (!isset($resources[$res])) {
                    throw new \RuntimeException("Ausbaustufe $t: unbekannte Ressource $res");
                }
            }
            if ($t > 1 && (!isset($tier['cost']) || (int) ($tier['time'] ?? 0) < 1)) {
                throw new \RuntimeException("Ausbaustufe $t: Kosten und Dauer fehlen");
            }
        }
        if (isset($technologies['station_engineering']) && (int) $technologies['station_engineering']['max_level'] < count($tiers)) {
            throw new \RuntimeException('Raumstationstechnik braucht so viele Stufen wie es Ausbaustufen gibt.');
        }
    }

    /**
     * ID des Stationskerns.
     * @param array<string, array<string, mixed>> $modules
     */
    public static function core(array $modules): string
    {
        foreach ($modules as $id => $m) {
            if ($m['type'] === 'core') {
                return (string) $id;
            }
        }
        throw new \RuntimeException('Kein Stationskern definiert.');
    }
}
