<?php

declare(strict_types=1);

/*
 * Raumstationsmodule – Datenmodell-Vorbereitung für Phase 3.
 * Die vollständige Moduldefinition (Abschnitt 19) wird mit dem Stationseditor ergänzt.
 * connection_points: lokale Anschlusspunkte (Position, Normale, Anschlusstyp).
 */
return [
    'version' => 1,
    'modules' => [
        'core_outpost' => [
            'name' => 'Außenposten-Kern', 'category' => 'structure', 'type' => 'core', 'tier' => 1,
            'cost' => ['metal' => 4000, 'crystals' => 2000, 'alloys' => 400], 'build_time' => 7200,
            'energy' => 10, 'slots' => 0, 'structure' => 4000,
            'dimensions' => [6, 6, 6],
            'connection_points' => [
                ['id' => 'px', 'pos' => [3, 0, 0], 'normal' => [1, 0, 0], 'type' => 'standard'],
                ['id' => 'nx', 'pos' => [-3, 0, 0], 'normal' => [-1, 0, 0], 'type' => 'standard'],
                ['id' => 'pz', 'pos' => [0, 0, 3], 'normal' => [0, 0, 1], 'type' => 'standard'],
                ['id' => 'nz', 'pos' => [0, 0, -3], 'normal' => [0, 0, -1], 'type' => 'standard'],
            ],
            'phase' => 3,
        ],
        'corridor' => [
            'name' => 'Verbindungskorridor', 'category' => 'structure', 'type' => 'connector', 'tier' => 1,
            'cost' => ['metal' => 300, 'crystals' => 60], 'build_time' => 600,
            'energy' => -1, 'slots' => 1, 'structure' => 600,
            'dimensions' => [2, 2, 8],
            'connection_points' => [
                ['id' => 'in', 'pos' => [0, 0, -4], 'normal' => [0, 0, -1], 'type' => 'standard'],
                ['id' => 'out', 'pos' => [0, 0, 4], 'normal' => [0, 0, 1], 'type' => 'standard'],
            ],
            'phase' => 3,
        ],
        'solar_small' => [
            'name' => 'Kleine Solarpaneele', 'category' => 'energy', 'type' => 'generator', 'tier' => 1,
            'cost' => ['metal' => 200, 'crystals' => 180], 'build_time' => 900,
            'energy' => 25, 'slots' => 1, 'structure' => 200,
            'dimensions' => [12, 0.3, 4],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -2], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'phase' => 3,
        ],
        'docking_arm' => [
            'name' => 'Andockarm', 'category' => 'logistics', 'type' => 'dock', 'tier' => 1,
            'cost' => ['metal' => 600, 'crystals' => 200], 'build_time' => 1800,
            'energy' => -4, 'slots' => 1, 'structure' => 800, 'docking' => 2,
            'dimensions' => [2, 2, 10],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -5], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'phase' => 3,
        ],
        'laser_turret' => [
            'name' => 'Laserturm', 'category' => 'defense', 'type' => 'weapon', 'tier' => 1,
            'cost' => ['metal' => 800, 'crystals' => 500], 'build_time' => 2400,
            'energy' => -8, 'slots' => 1, 'structure' => 700, 'weapon' => ['type' => 'laser', 'damage' => 60, 'rate' => 1.0],
            'dimensions' => [3, 3, 3],
            'connection_points' => [['id' => 'in', 'pos' => [0, -1.5, 0], 'normal' => [0, -1, 0], 'type' => 'standard']],
            'phase' => 3,
        ],
    ],
];
