<?php

declare(strict_types=1);

/*
 * Vorkonfigurierte Schiffstypen (Spezifikation Abschnitt 16; der modulare Schiffseditor folgt in Phase 5).
 *
 * Formeln (Aeternis\Ships\ShipyardService, Parameter in config/balance → shipyard):
 *   Kosten je Schiff  = cost × (1 + ship_cost)                      (Spezies- und Technologiemodifikator)
 *   Bauzeit je Schiff = time / (1 + speedup_per_level × (Werftstufe − 1)) / (1 + ship_build_speed) / Weltgeschwindigkeit
 *
 * class:          civil | military
 * role:           probe | scout | transport | colony | construction – Einsatzzweck für die Flottenmissionen (Phase 2, Schritt 4 ff.)
 * time:           Sekunden je Schiff bei Weltgeschwindigkeit 1
 * stats:          hull/armor/shield (Punkte), weapon (Schaden je Salve), weapon_type, fire_rate (Salven je Runde),
 *                 accuracy/evasion (0–1), speed (Lichtjahre je Stunde, Überlichtflug), range (Lichtjahre ohne Nachtanken),
 *                 sensor (Sektoren), stealth (0–1), fuel (Deuterium je Lichtjahr), cargo (Einheiten), crew (Personen)
 * requires:       technologies {id: Stufe}; shipyard_level: Mindeststufe der Orbitalwerft der bauenden Kolonie
 * visual:         Darstellungsparameter der Silhouette (public/js/ui/shipArt.js), eingefärbt mit den Imperiumsfarben
 *
 * Unterhalt und Besatzungsbedarf werden mit den Flotten bzw. der Bevölkerung (Phase 4) abgerechnet und erst dann angezeigt.
 */
return [
    'version' => 1,
    'ships' => [
        'probe' => [
            'name' => 'Erkundungssonde', 'class' => 'civil', 'role' => 'probe',
            'description' => 'Unbemannte Sonde mit Weitbereichssensoren. Schnell, billig und unbewaffnet – erkundet fremde Systeme.',
            'cost' => ['metal' => 120, 'crystals' => 240, 'deuterium' => 40],
            'time' => 120,
            'stats' => [
                'hull' => 20, 'armor' => 0, 'shield' => 0, 'weapon' => 0, 'weapon_type' => null, 'fire_rate' => 0,
                'accuracy' => 0.0, 'evasion' => 0.8, 'speed' => 60, 'range' => 400, 'sensor' => 3, 'stealth' => 0.3,
                'fuel' => 0.05, 'cargo' => 5, 'crew' => 0,
            ],
            'requires' => ['technologies' => ['space_engineering' => 1]],
            'shipyard_level' => 1,
            'visual' => ['shape' => 'probe', 'length' => 0.35],
        ],
        'small_transport' => [
            'name' => 'Leichter Frachter', 'class' => 'civil', 'role' => 'transport',
            'description' => 'Robuster Frachter für Ressourcentransporte zwischen eigenen Kolonien.',
            'cost' => ['metal' => 900, 'crystals' => 400, 'deuterium' => 80],
            'time' => 480,
            'stats' => [
                'hull' => 300, 'armor' => 30, 'shield' => 10, 'weapon' => 0, 'weapon_type' => null, 'fire_rate' => 0,
                'accuracy' => 0.0, 'evasion' => 0.15, 'speed' => 25, 'range' => 300, 'sensor' => 1, 'stealth' => 0.0,
                'fuel' => 0.2, 'cargo' => 5000, 'crew' => 6,
            ],
            'requires' => ['technologies' => ['space_engineering' => 1]],
            'shipyard_level' => 2,
            'visual' => ['shape' => 'freighter', 'length' => 0.6],
        ],
        'scout' => [
            'name' => 'Aufklärer', 'class' => 'civil', 'role' => 'scout',
            'description' => 'Bemanntes Erkundungsschiff mit großer Reichweite und leichter Selbstverteidigung.',
            'cost' => ['metal' => 600, 'crystals' => 420, 'deuterium' => 120],
            'time' => 360,
            'stats' => [
                'hull' => 120, 'armor' => 10, 'shield' => 20, 'weapon' => 5, 'weapon_type' => 'laser', 'fire_rate' => 1,
                'accuracy' => 0.6, 'evasion' => 0.5, 'speed' => 45, 'range' => 700, 'sensor' => 5, 'stealth' => 0.2,
                'fuel' => 0.12, 'cargo' => 50, 'crew' => 4,
            ],
            'requires' => ['technologies' => ['space_engineering' => 2]],
            'shipyard_level' => 2,
            'visual' => ['shape' => 'scout', 'length' => 0.5],
        ],
        'construction_ship' => [
            'name' => 'Konstruktionsschiff', 'class' => 'civil', 'role' => 'construction',
            'description' => 'Schwimmende Fabrik mit Kränen und Fertigungsmodulen. Errichtet später Raumstationen und Außenposten.',
            'cost' => ['metal' => 2500, 'crystals' => 1200, 'alloys' => 300, 'microchips' => 40],
            'time' => 2400,
            'stats' => [
                'hull' => 600, 'armor' => 50, 'shield' => 30, 'weapon' => 0, 'weapon_type' => null, 'fire_rate' => 0,
                'accuracy' => 0.0, 'evasion' => 0.05, 'speed' => 15, 'range' => 250, 'sensor' => 1, 'stealth' => 0.0,
                'fuel' => 0.35, 'cargo' => 1500, 'crew' => 30,
            ],
            'requires' => ['technologies' => ['space_engineering' => 2, 'industrial_processes' => 1]],
            'shipyard_level' => 3,
            'visual' => ['shape' => 'constructor', 'length' => 0.8],
        ],
        'colony_ship' => [
            'name' => 'Kolonieschiff', 'class' => 'civil', 'role' => 'colony',
            'description' => 'Trägt Siedler, Saatgut und Fertigbauteile für eine neue Kolonie. Wird bei der Gründung verbraucht.',
            'cost' => ['metal' => 4000, 'crystals' => 2500, 'water' => 1000, 'food' => 1500, 'deuterium' => 600, 'alloys' => 200],
            'time' => 3600,
            'stats' => [
                'hull' => 800, 'armor' => 60, 'shield' => 40, 'weapon' => 0, 'weapon_type' => null, 'fire_rate' => 0,
                'accuracy' => 0.0, 'evasion' => 0.05, 'speed' => 12, 'range' => 250, 'sensor' => 1, 'stealth' => 0.0,
                'fuel' => 0.5, 'cargo' => 2500, 'crew' => 50,
            ],
            'requires' => ['technologies' => ['space_engineering' => 2, 'colonization' => 1]],
            'shipyard_level' => 4,
            'visual' => ['shape' => 'colony', 'length' => 1.0],
        ],
    ],
];
