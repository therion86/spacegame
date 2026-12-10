<?php

declare(strict_types=1);

namespace Aeternis\Ships;

/**
 * Strukturprüfung der Schiffstypen aus config/ships (beim Laden von Content):
 * Pflichtfelder, bekannte Ressourcen und Technologien, erreichbare Technologie- und Werftstufen.
 */
final class ShipCatalog
{
    public const CLASSES = ['civil', 'military'];
    public const ROLES = ['probe', 'scout', 'transport', 'colony', 'construction'];
    public const STATS = ['hull', 'armor', 'shield', 'weapon', 'weapon_type', 'fire_rate', 'accuracy', 'evasion', 'speed', 'range', 'sensor', 'stealth', 'fuel', 'cargo', 'crew'];
    public const SHIPYARD = 'shipyard';

    /**
     * @param array<string, array<string, mixed>> $ships
     * @param array<string, array<string, mixed>> $technologies
     * @param array<string, array<string, mixed>> $buildings
     * @param array<string, array<string, mixed>> $resources
     */
    public static function validate(array $ships, array $technologies, array $buildings, array $resources): void
    {
        if ($ships !== [] && !isset($buildings[self::SHIPYARD])) {
            throw new \RuntimeException('Schiffstypen benötigen das Gebäude ' . self::SHIPYARD);
        }
        foreach ($ships as $id => $s) {
            if (!preg_match('/^[a-z][a-z0-9_]{1,39}$/', (string) $id)) {
                throw new \RuntimeException("Schiffstyp $id: ungültige ID");
            }
            foreach (['name', 'class', 'role', 'description', 'cost', 'time', 'stats', 'requires', 'shipyard_level', 'visual'] as $key) {
                if (!array_key_exists($key, $s)) {
                    throw new \RuntimeException("Schiffstyp $id: Feld $key fehlt");
                }
            }
            if (!in_array($s['class'], self::CLASSES, true) || !in_array($s['role'], self::ROLES, true)) {
                throw new \RuntimeException("Schiffstyp $id: unbekannte Klasse oder Rolle");
            }
            if ((float) $s['time'] <= 0 || (array) $s['cost'] === []) {
                throw new \RuntimeException("Schiffstyp $id: Bauzeit und Kosten müssen positiv sein");
            }
            foreach ((array) $s['cost'] as $res => $amount) {
                if (!isset($resources[$res])) {
                    throw new \RuntimeException("Schiffstyp $id referenziert unbekannte Ressource $res");
                }
                if ((float) $amount <= 0) {
                    throw new \RuntimeException("Schiffstyp $id: Kosten für $res müssen positiv sein");
                }
            }
            foreach (self::STATS as $stat) {
                if (!array_key_exists($stat, (array) $s['stats'])) {
                    throw new \RuntimeException("Schiffstyp $id: Kennwert $stat fehlt");
                }
            }
            if ((float) $s['stats']['speed'] <= 0) {
                throw new \RuntimeException("Schiffstyp $id: Geschwindigkeit muss positiv sein");
            }
            foreach ((array) ($s['requires']['technologies'] ?? []) as $tech => $lvl) {
                if (!isset($technologies[$tech])) {
                    throw new \RuntimeException("Schiffstyp $id benötigt unbekannte Technologie $tech");
                }
                if ((int) $lvl < 1 || (int) $lvl > (int) $technologies[$tech]['max_level']) {
                    throw new \RuntimeException("Schiffstyp $id verlangt $tech Stufe $lvl, maximal möglich ist {$technologies[$tech]['max_level']}");
                }
            }
            $yard = (int) $s['shipyard_level'];
            if ($yard < 1 || $yard > (int) $buildings[self::SHIPYARD]['max_level']) {
                throw new \RuntimeException("Schiffstyp $id: Werftstufe $yard ist nicht erreichbar");
            }
        }
    }
}
