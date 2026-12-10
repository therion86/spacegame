<?php

declare(strict_types=1);

/*
 * Parameter des prozeduralen Universumsgenerators.
 * Änderungen an diesen Werten verändern generierte Objekte -> generator_version erhöhen.
 */
return [
    'generator_version' => 1,
    'galaxies' => 16,          // Galaxien je Universum
    'sector_grid' => 64,       // 64 × 64 Sektoren je Galaxie
    'max_systems_per_sector' => 20,
    'max_planets_per_system' => 12,
    'galaxy_types' => [
        'spiral' => 40, 'barred_spiral' => 25, 'elliptical' => 20, 'irregular' => 15,
    ],
    // Sternklassen (Gewichte bewusst zugunsten spielbarer Sterne verschoben, siehe docs/UNIVERSE_GENERATION.md)
    'star_classes' => [
        'O' => 1, 'B' => 3, 'A' => 6, 'F' => 12, 'G' => 20, 'K' => 26, 'M' => 28,
        'white_dwarf' => 2.5, 'neutron' => 1.0, 'black_hole' => 0.5,
    ],
    'binary_chance' => 0.12,
    'anomaly_chance' => 0.04,
];
