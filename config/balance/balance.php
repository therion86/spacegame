<?php

declare(strict_types=1);

/*
 * Zentrale Balancing-Parameter. Alle Werte sind initiale Hypothesen (docs/BALANCING.md).
 */
return [
    'version' => 1,

    // Produktions- und Energiekurven
    'production_growth' => 1.10,
    'modifier_sum_min' => -0.90,
    'modifier_sum_max' => 3.00,

    // Lager
    'storage_base' => ['solid' => 12000, 'liquid' => 8000, 'gas' => 3000, 'exotic' => 50],
    'storage_factor' => 1.6,

    // Grundversorgung durch die Kolonieverwaltung (Einheiten/h, unabhängig von Energie).
    // Garantiert zusammen mit dem Heimatplanetenschutz eine minimale Produktionsfähigkeit.
    'hq_base_income' => ['metal' => 30, 'crystals' => 15, 'water' => 15, 'food' => 15],
    'hq_base_energy' => 20,
    'hq_speedup_per_level' => 0.10,

    // Bauwarteschlange
    'build_queue_max' => 5,
    // Forschung (Aeternis\Research): imperiumsweite Warteschlange
    'research' => [
        'queue_max' => 3,
        'lab_speedup' => 0.12,      // je Forschungslaborstufe im ganzen Imperium
    ],
    // Schiffbau (Aeternis\Ships): Warteschlange je Kolonie, Schiffe werden einzeln fertig
    'shipyard' => [
        'queue_max' => 5,
        'max_quantity' => 50,         // Schiffe je Auftrag
        'speedup_per_level' => 0.15,  // je Werftstufe über 1
    ],
    // Flotten und Missionen (Aeternis\Fleets\FleetService, docs/FLEETS.md)
    // Flugzeit = Lichtjahre / Überlichttempo des langsamsten Schiffs + Unterlichtstrecke (AE) / sublight_au_per_hour,
    // geteilt durch die Weltgeschwindigkeit. Der Faltantrieb springt erst außerhalb der Schwerkraftsenke eines
    // Sterns; im Heimat- und Zielsystem fliegen Schiffe unterlicht vom bzw. zum Orbit ihres Himmelskörpers.
    'fleets' => [
        'sublight_au_per_hour' => 6.0,
        'min_flight_seconds' => 60,       // auch Flüge im selben Orbit dauern mindestens so lange
        'max_name_length' => 40,
        'colonize_min_habitability' => 30, // Mindestbewohnbarkeit für Kolonieschiffe (Heimatwelt: 55)
        'colony_start_buildings' => ['colony_hq' => 1],
        'explore_neighbours_per_sensor' => 1, // zusätzlich entdeckte Nachbarsysteme je Sensorstufe
    ],
    // Raumstationen (Aeternis\Stations\StationService, docs/STATION_SYSTEM.md)
    // Ausbaustufe t verlangt Raumstationstechnik Stufe t. Modulplätze laut Spezifikation Abschnitt 18.
    'stations' => [
        'queue_max' => 3,
        'max_name_length' => 40,
        'demolish_refund' => 0.5,         // Anteil der Baukosten aller Stufen beim Abbau
        'sensor_neighbours_per_point' => 1, // erfasste Nachbarsysteme je Sensorpunkt der Station
        'tiers' => [
            1 => ['name' => 'Orbitaler Außenposten', 'slots' => 4],
            2 => ['name' => 'Kleine Raumstation', 'slots' => 8, 'cost' => ['metal' => 4000, 'crystals' => 2500, 'alloys' => 300], 'time' => 7200],
            3 => ['name' => 'Erweiterte Raumstation', 'slots' => 16, 'cost' => ['metal' => 10000, 'crystals' => 6000, 'alloys' => 800, 'microchips' => 100], 'time' => 14400],
            4 => ['name' => 'Orbitalkomplex', 'slots' => 24, 'cost' => ['metal' => 25000, 'crystals' => 15000, 'alloys' => 2000, 'microchips' => 300], 'time' => 28800],
            5 => ['name' => 'Sternenbasis', 'slots' => 40, 'cost' => ['metal' => 60000, 'crystals' => 35000, 'alloys' => 5000, 'microchips' => 800], 'time' => 57600],
            6 => ['name' => 'Megaraumstation', 'slots' => 64, 'cost' => ['metal' => 140000, 'crystals' => 80000, 'alloys' => 12000, 'microchips' => 2000], 'time' => 115200],
            7 => ['name' => 'Zitadelle', 'slots' => 96, 'cost' => ['metal' => 320000, 'crystals' => 180000, 'alloys' => 28000, 'microchips' => 5000], 'time' => 230400],
        ],
    ],
    'refund_queued' => 1.0,       // noch nicht begonnene Aufträge
    'refund_in_progress' => 0.75, // bereits laufender Auftrag

    // Neues Spiel
    'start_resources' => [
        'metal' => 2000, 'crystals' => 1400, 'water' => 1000, 'food' => 800,
        'deuterium' => 300, 'credits' => 5000,
    ],
    'start_buildings' => [
        'colony_hq' => 1, 'metal_mine' => 1, 'crystal_mine' => 1, 'solar_plant' => 1, 'water_extractor' => 1,
    ],
    'homeworld_min_habitability' => 55,
    'homeworld_min_fields' => 100,

    // Heimatplanetenschutz (docs/HOMEWORLD_PROTECTION.md)
    'homeworld' => [
        'protected_reserve_fraction' => 0.35, // Anteil eines Bestands, der nie geplündert werden kann
        'protected_reserve_min' => 2000,      // Mindestmenge je Ressource (Einheiten), die immer geschützt ist
        'max_loot_fraction' => 0.25,          // höchstens dieser Anteil des ungeschützten Bestands je Angriff
        'raid_protection_hours' => 12,        // Schutzzeit nach einem Überfall
        'min_infrastructure_levels' => [      // Diese Stufen können nie unterschritten werden
            'colony_hq' => 1, 'metal_mine' => 1, 'crystal_mine' => 1, 'solar_plant' => 1, 'water_extractor' => 1,
        ],
        'max_disruption_hours' => 6,          // maximale Dauer temporärer Produktionsstörungen
    ],

    // Simulation
    'simulation' => [
        'event_batch_size' => 200,
        'max_settlement_segments' => 64,
        'worker_tick_ms' => 1000,
        'lease_ttl_ms' => 15000,
    ],
    'speeds' => [1, 2, 5, 10, 100],

    // Sichtbare Entwicklung einer Kolonie (docs/GRAPHICS.md, docs/POPULATION.md).
    // Phase 1: aus der Summe aller Gebäudestufen; ab Phase 4 zusätzlich aus der Bevölkerung.
    // min_levels: Mindestsumme der Gebäudestufen für die Stufe. Zwischen zwei Stufen wächst
    // die Kolonie stufenlos (Städte, Felder, Lichter, Orbitalverkehr).
    'development' => [
        1 => ['min_levels' => 0, 'name' => 'Kleiner Außenposten'],
        2 => ['min_levels' => 10, 'name' => 'Forschungs- oder Bergbaukolonie'],
        3 => ['min_levels' => 22, 'name' => 'Wachsende Siedlung'],
        4 => ['min_levels' => 45, 'name' => 'Planetare Stadt'],
        5 => ['min_levels' => 80, 'name' => 'Industrielle Metropole'],
        6 => ['min_levels' => 130, 'name' => 'Hochentwickelte Zivilisation'],
        7 => ['min_levels' => 200, 'name' => 'Megastadtwelt'],
        8 => ['min_levels' => 300, 'name' => 'Ökumenopolis'],
    ],
];
