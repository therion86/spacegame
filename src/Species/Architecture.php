<?php

declare(strict_types=1);

namespace Aeternis\Species;

/**
 * Architektur einer Spezies (Schlüssel `architecture` in config/species): Bauform, Fahrzeugtyp und
 * Farben, aus denen der Client die sichtbaren Koloniegebäude zusammensetzt (docs/GRAPHICS.md).
 * Rein darstellend, ohne Einfluss auf die Wirtschaft.
 */
final class Architecture
{
    /** Bauformen und Fahrzeuge, die public/js/render/colonyKit.js zeichnen kann. */
    public const FORMS = ['block', 'bastion', 'blade', 'cube', 'depot', 'crystal'];
    public const VEHICLES = ['rover', 'crawler', 'glider', 'cube', 'hauler', 'shard'];
    /** Pflichtfarben: Wand, Sockel, Dach, Akzent, Glas, Leuchten, Fensterlicht, Platzbelag, Straße. */
    public const COLORS = ['wall', 'dark', 'roof', 'accent', 'glass', 'light', 'window', 'pad', 'road'];

    /** @param array<string, mixed> $a */
    public static function validate(string $species, array $a): void
    {
        if (!in_array($a['form'] ?? null, self::FORMS, true)) {
            throw new \RuntimeException("Spezies $species: unbekannte Bauform");
        }
        if (!in_array($a['vehicle'] ?? null, self::VEHICLES, true)) {
            throw new \RuntimeException("Spezies $species: unbekannter Fahrzeugtyp");
        }
        foreach (self::COLORS as $key) {
            if (!self::isColor($a[$key] ?? null)) {
                throw new \RuntimeException("Spezies $species: ungültige Architekturfarbe $key");
            }
        }
        // Rauchfarbe; null = raucharme Bauweise
        if (!array_key_exists('smoke', $a) || ($a['smoke'] !== null && !self::isColor($a['smoke']))) {
            throw new \RuntimeException("Spezies $species: ungültige Architekturfarbe smoke");
        }
    }

    private static function isColor(mixed $v): bool
    {
        return is_string($v) && preg_match('/^#[0-9a-f]{6}$/', $v) === 1;
    }
}
