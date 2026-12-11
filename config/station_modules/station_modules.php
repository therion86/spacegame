<?php

declare(strict_types=1);

/*
 * Raumstationsmodule (Spezifikation Abschnitte 18–20, docs/STATION_SYSTEM.md).
 *
 * Geometrie: Jedes Modul ist ein achsenparalleler Quader `dimensions` [x, y, z] um seinen lokalen Ursprung.
 * connection_points: Anschlusspunkte auf der Oberfläche (pos, Normale entlang einer Achse, type).
 * Beim Anbau wird ein Anschlusspunkt des neuen Moduls (`attach`, Standard: erster Punkt) an einen freien Punkt
 * des Elternmoduls gesetzt (Normalen entgegengesetzt), Drehung in 90°-Schritten um die Anschlussachse.
 *
 * Felder:
 *   category     structure | energy | logistics | defense | industry | research (Priorität bei Energiemangel)
 *   type         core | connector | generator | dock | storage | weapon | shield | extractor | sensor
 *   tier         Mindest-Ausbaustufe der Station
 *   cost/build_time  Stufe 1 (Sekunden bei Weltgeschwindigkeit 1); Stufe L: × cost_factor^(L-1) bzw. × time_factor^(L-1)
 *   energy       + Erzeugung / − Verbrauch je Stufe 1; Stufe L: × (1 + level_gain × (L-1))
 *   slots        belegte Modulplätze
 *   stats        storage (Lagerkapazität je Ressource), docking, defense (Schaden je Sekunde), shield, sensor
 *                – skaliert wie energy
 *   produces     Ressourcen je Stunde (Stufe 1, skaliert wie energy), nur im Betrieb
 *   orbit        erlaubte Körpertypen im Orbit (nur für Förderanlagen)
 *   requires     technologies {id: Stufe}
 *   visual.shape Netzgenerator im Client (public/js/render/station.js)
 */
return [
    'version' => 2,
    'level_gain' => 0.5,
    'modules' => [
        // ------------------------------------------------------------ Struktur
        'core_outpost' => [
            'name' => 'Außenposten-Kern', 'category' => 'structure', 'type' => 'core', 'tier' => 1,
            'description' => 'Druckkörper mit Kommandobrücke, Lebenserhaltung, kleinem Reaktor und Lager. Wird vom Konstruktionsschiff errichtet.',
            'cost' => ['metal' => 3000, 'crystals' => 1500, 'deuterium' => 300, 'alloys' => 200], 'build_time' => 3600,
            'cost_factor' => 1.0, 'time_factor' => 1.0, 'max_level' => 1,
            'energy' => 12, 'slots' => 0, 'structure' => 4000,
            'stats' => ['storage' => 3000, 'docking' => 1],
            'dimensions' => [6, 6, 6],
            'connection_points' => [
                ['id' => 'px', 'pos' => [3, 0, 0], 'normal' => [1, 0, 0], 'type' => 'standard'],
                ['id' => 'nx', 'pos' => [-3, 0, 0], 'normal' => [-1, 0, 0], 'type' => 'standard'],
                ['id' => 'pz', 'pos' => [0, 0, 3], 'normal' => [0, 0, 1], 'type' => 'standard'],
                ['id' => 'nz', 'pos' => [0, 0, -3], 'normal' => [0, 0, -1], 'type' => 'standard'],
                ['id' => 'py', 'pos' => [0, 3, 0], 'normal' => [0, 1, 0], 'type' => 'standard'],
                ['id' => 'ny', 'pos' => [0, -3, 0], 'normal' => [0, -1, 0], 'type' => 'standard'],
            ],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'core'],
        ],
        'corridor' => [
            'name' => 'Verbindungskorridor', 'category' => 'structure', 'type' => 'connector', 'tier' => 1,
            'description' => 'Druckröhre mit Versorgungsleitungen. Verlängert die Station und bietet seitliche Anschlüsse.',
            'cost' => ['metal' => 300, 'crystals' => 60], 'build_time' => 600,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 3,
            'energy' => -1, 'slots' => 1, 'structure' => 600,
            'stats' => [],
            'dimensions' => [2, 2, 8],
            'connection_points' => [
                ['id' => 'in', 'pos' => [0, 0, -4], 'normal' => [0, 0, -1], 'type' => 'standard'],
                ['id' => 'out', 'pos' => [0, 0, 4], 'normal' => [0, 0, 1], 'type' => 'standard'],
                ['id' => 'px', 'pos' => [1, 0, 0], 'normal' => [1, 0, 0], 'type' => 'standard'],
                ['id' => 'nx', 'pos' => [-1, 0, 0], 'normal' => [-1, 0, 0], 'type' => 'standard'],
            ],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'corridor'],
        ],
        'junction' => [
            'name' => 'Zentralknoten', 'category' => 'structure', 'type' => 'connector', 'tier' => 2,
            'description' => 'Kugelförmiger Verteiler mit sechs Anschlüssen. Herz verzweigter Stationen.',
            'cost' => ['metal' => 700, 'crystals' => 250, 'alloys' => 40], 'build_time' => 1200,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 3,
            'energy' => -1, 'slots' => 1, 'structure' => 1400,
            'stats' => ['storage' => 500],
            'dimensions' => [4, 4, 4],
            'connection_points' => [
                ['id' => 'in', 'pos' => [0, 0, -2], 'normal' => [0, 0, -1], 'type' => 'standard'],
                ['id' => 'out', 'pos' => [0, 0, 2], 'normal' => [0, 0, 1], 'type' => 'standard'],
                ['id' => 'px', 'pos' => [2, 0, 0], 'normal' => [1, 0, 0], 'type' => 'standard'],
                ['id' => 'nx', 'pos' => [-2, 0, 0], 'normal' => [-1, 0, 0], 'type' => 'standard'],
                ['id' => 'py', 'pos' => [0, 2, 0], 'normal' => [0, 1, 0], 'type' => 'standard'],
                ['id' => 'ny', 'pos' => [0, -2, 0], 'normal' => [0, -1, 0], 'type' => 'standard'],
            ],
            'requires' => ['technologies' => ['station_engineering' => 2]],
            'visual' => ['shape' => 'junction'],
        ],
        'truss' => [
            'name' => 'Erweiterungsträger', 'category' => 'structure', 'type' => 'connector', 'tier' => 2,
            'description' => 'Langer Gitterträger ohne Druckkabine. Trägt Paneele und Anlagen weit vom Kern weg.',
            'cost' => ['metal' => 500, 'alloys' => 30], 'build_time' => 900,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 3,
            'energy' => 0, 'slots' => 1, 'structure' => 900,
            'stats' => [],
            'dimensions' => [1.5, 1.5, 16],
            'connection_points' => [
                ['id' => 'in', 'pos' => [0, 0, -8], 'normal' => [0, 0, -1], 'type' => 'standard'],
                ['id' => 'out', 'pos' => [0, 0, 8], 'normal' => [0, 0, 1], 'type' => 'standard'],
                ['id' => 'px', 'pos' => [0.75, 0, 0], 'normal' => [1, 0, 0], 'type' => 'standard'],
                ['id' => 'nx', 'pos' => [-0.75, 0, 0], 'normal' => [-1, 0, 0], 'type' => 'standard'],
                ['id' => 'py', 'pos' => [0, 0.75, 0], 'normal' => [0, 1, 0], 'type' => 'standard'],
                ['id' => 'ny', 'pos' => [0, -0.75, 0], 'normal' => [0, -1, 0], 'type' => 'standard'],
            ],
            'requires' => ['technologies' => ['station_engineering' => 2]],
            'visual' => ['shape' => 'truss'],
        ],
        // ------------------------------------------------------------ Energie
        'solar_small' => [
            'name' => 'Kleine Solarpaneele', 'category' => 'energy', 'type' => 'generator', 'tier' => 1,
            'description' => 'Ausklappbare Photovoltaikflügel. Günstig, aber flächenhungrig.',
            'cost' => ['metal' => 200, 'crystals' => 180], 'build_time' => 900,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => 25, 'slots' => 1, 'structure' => 200,
            'stats' => [],
            'dimensions' => [12, 0.3, 4],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -2], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'solar'],
        ],
        'solar_large' => [
            'name' => 'Große Solarkollektoren', 'category' => 'energy', 'type' => 'generator', 'tier' => 2,
            'description' => 'Doppelte Kollektorflügel mit Nachführung. Viel Energie pro Modulplatz.',
            'cost' => ['metal' => 600, 'crystals' => 700, 'alloys' => 50], 'build_time' => 2400,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => 70, 'slots' => 1, 'structure' => 400,
            'stats' => [],
            'dimensions' => [24, 0.4, 8],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -4], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 2]],
            'visual' => ['shape' => 'solar'],
        ],
        'fission_reactor' => [
            'name' => 'Kernreaktor', 'category' => 'energy', 'type' => 'generator', 'tier' => 2,
            'description' => 'Abgeschirmter Spaltreaktor mit Kühlrippen. Kompakt und unabhängig vom Sternenlicht.',
            'cost' => ['metal' => 1500, 'crystals' => 600, 'alloys' => 120], 'build_time' => 3600,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => 120, 'slots' => 2, 'structure' => 1200,
            'stats' => [],
            'dimensions' => [5, 5, 6],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -3], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 2, 'energy_engineering' => 3]],
            'visual' => ['shape' => 'reactor'],
        ],
        'fusion_reactor' => [
            'name' => 'Fusionsreaktor', 'category' => 'energy', 'type' => 'generator', 'tier' => 3,
            'description' => 'Magnetisch eingeschlossenes Plasma im Torus. Versorgt ganze Orbitalkomplexe.',
            'cost' => ['metal' => 3500, 'crystals' => 2000, 'alloys' => 400, 'deuterium' => 500], 'build_time' => 7200,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => 320, 'slots' => 3, 'structure' => 2000,
            'stats' => [],
            'dimensions' => [8, 8, 8],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -4], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 3, 'fusion_power' => 1]],
            'visual' => ['shape' => 'fusion'],
        ],
        // ------------------------------------------------------------ Logistik
        'docking_arm' => [
            'name' => 'Andockarm', 'category' => 'logistics', 'type' => 'dock', 'tier' => 1,
            'description' => 'Ausfahrbarer Arm mit Klammern und Positionslichtern für zwei Schiffe.',
            'cost' => ['metal' => 600, 'crystals' => 200], 'build_time' => 1800,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 3,
            'energy' => -4, 'slots' => 1, 'structure' => 800,
            'stats' => ['docking' => 2],
            'dimensions' => [2, 2, 10],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -5], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'dock'],
        ],
        'storage_container' => [
            'name' => 'Lagercontainer', 'category' => 'logistics', 'type' => 'storage', 'tier' => 1,
            'description' => 'Gestapelte Normcontainer an einem Rahmen. Erhöht die Lagerkapazität für jeden Rohstoff.',
            'cost' => ['metal' => 500, 'crystals' => 100], 'build_time' => 1200,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => -1, 'slots' => 1, 'structure' => 700,
            'stats' => ['storage' => 5000],
            'dimensions' => [6, 6, 8],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -4], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'container'],
        ],
        'large_storage' => [
            'name' => 'Großraumlager', 'category' => 'logistics', 'type' => 'storage', 'tier' => 3,
            'description' => 'Druckfeste Kugeltanks und Schüttgutsilos für große Vorräte.',
            'cost' => ['metal' => 2000, 'crystals' => 500, 'alloys' => 150], 'build_time' => 3600,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => -3, 'slots' => 2, 'structure' => 1600,
            'stats' => ['storage' => 20000],
            'dimensions' => [10, 10, 10],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -5], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 3]],
            'visual' => ['shape' => 'tanks'],
        ],
        // ------------------------------------------------------------ Verteidigung
        'laser_turret' => [
            'name' => 'Laserturm', 'category' => 'defense', 'type' => 'weapon', 'tier' => 1,
            'description' => 'Drehbarer Geschützturm mit gekühltem Laseremitter. Wächst mit jeder Stufe zu einer Doppelbatterie.',
            'cost' => ['metal' => 800, 'crystals' => 500], 'build_time' => 2400,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => -8, 'slots' => 1, 'structure' => 700,
            'stats' => ['defense' => 60],
            'dimensions' => [3, 3, 3],
            'connection_points' => [['id' => 'in', 'pos' => [0, -1.5, 0], 'normal' => [0, -1, 0], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'turret'],
        ],
        'shield_generator' => [
            'name' => 'Schildgenerator', 'category' => 'defense', 'type' => 'shield', 'tier' => 2,
            'description' => 'Projiziert ein Energiefeld um die Station. Hoher Energiebedarf.',
            'cost' => ['metal' => 1200, 'crystals' => 1500, 'alloys' => 100], 'build_time' => 3600,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => -20, 'slots' => 1, 'structure' => 600,
            'stats' => ['shield' => 800],
            'dimensions' => [4, 4, 4],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -2], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 2]],
            'visual' => ['shape' => 'shield'],
        ],
        // ------------------------------------------------------------ Industrie
        'ore_extractor' => [
            'name' => 'Erzabbauanlage', 'category' => 'industry', 'type' => 'extractor', 'tier' => 1,
            'description' => 'Fangarme und Bohrdrohnen bauen Erz aus Asteroiden oder dem Gestein des Orbitkörpers ab. Nur im Orbit fester, luftarmer Körper.',
            'cost' => ['metal' => 900, 'crystals' => 300], 'build_time' => 2400,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => -10, 'slots' => 1, 'structure' => 900,
            'stats' => [],
            'produces' => ['metal' => 40],
            'orbit' => ['asteroid_belt', 'barren', 'dwarf', 'volcanic', 'ice'],
            'dimensions' => [4, 4, 10],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -5], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'extractor'],
        ],
        'gas_collector' => [
            'name' => 'Gassammler', 'category' => 'industry', 'type' => 'extractor', 'tier' => 1,
            'description' => 'Schöpftrichter tauchen in die obere Atmosphäre eines Gasriesen und gewinnen Deuterium.',
            'cost' => ['metal' => 800, 'crystals' => 400], 'build_time' => 2400,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => -10, 'slots' => 1, 'structure' => 800,
            'stats' => [],
            'produces' => ['deuterium' => 25],
            'orbit' => ['gas_giant', 'ice_giant'],
            'dimensions' => [5, 5, 10],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -5], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'collector'],
        ],
        // ------------------------------------------------------------ Forschung und Kommunikation
        'sensor_array' => [
            'name' => 'Radaranlage', 'category' => 'research', 'type' => 'sensor', 'tier' => 1,
            'description' => 'Schüssel und Antennenmast. Bei Fertigstellung und jeder Aufwertung werden Nachbarsysteme in Sensorreichweite erfasst.',
            'cost' => ['metal' => 400, 'crystals' => 600], 'build_time' => 1800,
            'cost_factor' => 1.6, 'time_factor' => 1.4, 'max_level' => 5,
            'energy' => -6, 'slots' => 1, 'structure' => 300,
            'stats' => ['sensor' => 2],
            'dimensions' => [3, 3, 6],
            'connection_points' => [['id' => 'in', 'pos' => [0, 0, -3], 'normal' => [0, 0, -1], 'type' => 'standard']],
            'requires' => ['technologies' => ['station_engineering' => 1]],
            'visual' => ['shape' => 'sensor'],
        ],
    ],
];
