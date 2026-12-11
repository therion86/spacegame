<?php

declare(strict_types=1);

namespace Aeternis\Research;

/**
 * Strukturprüfung des Technologiebaums (Spezifikation Abschnitt 15):
 * gerichteter azyklischer Graph, keine unbekannten Verweise, keine unerreichbaren Technologien.
 *
 * Erreichbarkeit wird als Fixpunkt über Technologien und Gebäude bestimmt: Ein Gebäude ist
 * erreichbar, wenn alle verlangten Gebäude- und Technologiestufen erreichbar sind; eine Technologie
 * ebenso. So fallen auch Kreise über Gebäude (Gebäude braucht Technologie braucht Gebäude) auf.
 */
final class TechTree
{
    /** Sichtbare Infrastruktur, die Technologien auf den Planeten zeigen dürfen (Schlüssel `visual`). */
    public const VISUALS = ['satellites', 'air_traffic'];

    /**
     * @param array<string, array<string, mixed>> $technologies
     * @param array<string, array<string, mixed>> $buildings
     * @param array<string, array<string, mixed>> $resources
     */
    public static function validate(array $technologies, array $buildings, array $resources): void
    {
        foreach ($technologies as $id => $t) {
            foreach (['name', 'area', 'description', 'cost', 'cost_factor', 'time', 'time_factor', 'max_level', 'tier'] as $key) {
                if (!array_key_exists($key, $t)) {
                    throw new \RuntimeException("Technologie $id: Feld $key fehlt");
                }
            }
            if ((int) $t['max_level'] < 1) {
                throw new \RuntimeException("Technologie $id: max_level muss ≥ 1 sein");
            }
            if (isset($t['visual']) && !in_array($t['visual'], self::VISUALS, true)) {
                throw new \RuntimeException("Technologie $id: unbekannte Darstellung {$t['visual']}");
            }
            foreach (array_keys((array) $t['cost']) as $res) {
                if (!isset($resources[$res])) {
                    throw new \RuntimeException("Technologie $id referenziert unbekannte Ressource $res");
                }
            }
            foreach ((array) ($t['requires']['technologies'] ?? []) as $req => $lvl) {
                if (!isset($technologies[$req])) {
                    throw new \RuntimeException("Technologie $id benötigt unbekannte Technologie $req");
                }
                if ((int) $lvl > (int) $technologies[$req]['max_level']) {
                    throw new \RuntimeException("Technologie $id verlangt $req Stufe $lvl, maximal möglich ist {$technologies[$req]['max_level']}");
                }
                if ((int) $technologies[$req]['tier'] >= (int) $t['tier']) {
                    throw new \RuntimeException("Technologie $id muss in einer späteren Spalte (tier) stehen als $req");
                }
            }
            foreach ((array) ($t['requires']['buildings'] ?? []) as $req => $lvl) {
                if (!isset($buildings[$req])) {
                    throw new \RuntimeException("Technologie $id benötigt unbekanntes Gebäude $req");
                }
                if ((int) $lvl > (int) $buildings[$req]['max_level']) {
                    throw new \RuntimeException("Technologie $id verlangt $req Stufe $lvl, maximal möglich ist {$buildings[$req]['max_level']}");
                }
            }
        }
        foreach ($buildings as $id => $b) {
            foreach ((array) ($b['requires']['technologies'] ?? []) as $tech) {
                if (!isset($technologies[$tech])) {
                    throw new \RuntimeException("Gebäude $id benötigt unbekannte Technologie $tech");
                }
            }
        }

        // Zyklen im reinen Technologiegraphen (DFS)
        $state = [];
        foreach (array_keys($technologies) as $id) {
            self::visit((string) $id, $technologies, $state);
        }

        // Erreichbarkeit (Fixpunkt über Gebäude und Technologien)
        $techOk = [];
        $buildOk = [];
        do {
            $changed = false;
            foreach ($buildings as $id => $b) {
                if (isset($buildOk[$id])) {
                    continue;
                }
                $ok = true;
                foreach (array_keys((array) ($b['requires']['buildings'] ?? [])) as $req) {
                    $ok = $ok && isset($buildOk[$req]);
                }
                foreach ((array) ($b['requires']['technologies'] ?? []) as $req) {
                    $ok = $ok && isset($techOk[$req]);
                }
                if ($ok) {
                    $buildOk[$id] = true;
                    $changed = true;
                }
            }
            foreach ($technologies as $id => $t) {
                if (isset($techOk[$id])) {
                    continue;
                }
                $ok = true;
                foreach (array_keys((array) ($t['requires']['technologies'] ?? [])) as $req) {
                    $ok = $ok && isset($techOk[$req]);
                }
                foreach (array_keys((array) ($t['requires']['buildings'] ?? [])) as $req) {
                    $ok = $ok && isset($buildOk[$req]);
                }
                if ($ok) {
                    $techOk[$id] = true;
                    $changed = true;
                }
            }
        } while ($changed);

        $unreachable = array_diff(array_keys($technologies), array_keys($techOk));
        if ($unreachable !== []) {
            throw new \RuntimeException('Unerreichbare Technologien: ' . implode(', ', $unreachable));
        }
        $lockedBuildings = array_diff(array_keys($buildings), array_keys($buildOk));
        if ($lockedBuildings !== []) {
            throw new \RuntimeException('Unerreichbare Gebäude: ' . implode(', ', $lockedBuildings));
        }
    }

    /**
     * @param array<string, array<string, mixed>> $technologies
     * @param array<string, int> $state 1 = in Bearbeitung, 2 = fertig
     */
    private static function visit(string $id, array $technologies, array &$state): void
    {
        $s = $state[$id] ?? 0;
        if ($s === 1) {
            throw new \RuntimeException("Zirkuläre Technologievoraussetzung bei $id");
        }
        if ($s === 2) {
            return;
        }
        $state[$id] = 1;
        foreach (array_keys((array) ($technologies[$id]['requires']['technologies'] ?? [])) as $req) {
            self::visit((string) $req, $technologies, $state);
        }
        $state[$id] = 2;
    }
}
