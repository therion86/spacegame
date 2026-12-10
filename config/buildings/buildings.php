<?php

declare(strict_types=1);

/*
 * Gebäudedefinitionen (datengetrieben).
 *
 * Formeln (zentral in Aeternis\Buildings\BuildingRules, Parameter in config/balance):
 *   Kosten(L)      = cost × cost_factor^(L-1)
 *   Bauzeit(L)     = time × time_factor^(L-1) / (1 + hq_speedup × (HQ-Stufe − 1)) / Weltgeschwindigkeit
 *   Ertrag(L)      = basis × L × growth^(L-1)            (growth = balance.production_growth, Standard 1,1)
 *   Energie(L)     = basis × L × growth^(L-1)
 *   Lager(L)       = storage_base[klasse] × storage_factor^L   (Lagergebäude)
 *
 * produces/consumes: Einheiten pro Stunde bei Stufe 1 und Weltgeschwindigkeit 1.
 * energy: > 0 erzeugt, < 0 verbraucht.
 * modifier: Speziesmodifikator, der auf produces wirkt.
 * planet_factor: deposit:<res> | solar | geothermal | atmosphere – Multiplikator aus Planet-DNA.
 * fields: belegte Gebäudefläche je Stufe.
 * requires.technologies: Technologien aus config/technologies, die das Imperium erforscht haben muss.
 */
return [
    'version' => 1,
    'buildings' => [
        'colony_hq' => [
            'name' => 'Kolonieverwaltung', 'category' => 'development',
            'description' => 'Verwaltungszentrum der Kolonie. Liefert eine Grundversorgung und beschleunigt alle Bauvorhaben.',
            'cost' => ['metal' => 200, 'crystals' => 120], 'cost_factor' => 1.9,
            'time' => 90, 'time_factor' => 1.7,
            'energy' => 0, 'fields' => 1, 'max_level' => 20,
            'requires' => ['buildings' => [], 'technologies' => []],
            'effects' => ['build_speed' => 0.10],
            'asset' => 'hq',
        ],
        'metal_mine' => [
            'name' => 'Metallmine', 'category' => 'extraction',
            'description' => 'Fördert Erze aus der Planetenkruste. Ertrag abhängig vom Metallvorkommen.',
            'cost' => ['metal' => 60, 'crystals' => 15], 'cost_factor' => 1.5,
            'time' => 30, 'time_factor' => 1.45,
            'produces' => ['metal' => 40], 'energy' => -10, 'modifier' => 'mining_output',
            'planet_factor' => 'deposit:metal', 'fields' => 1, 'max_level' => 40,
            'requires' => ['buildings' => [], 'technologies' => []],
            'asset' => 'mine',
        ],
        'crystal_mine' => [
            'name' => 'Kristallmine', 'category' => 'extraction',
            'description' => 'Baut kristalline Lagerstätten ab.',
            'cost' => ['metal' => 48, 'crystals' => 24], 'cost_factor' => 1.6,
            'time' => 40, 'time_factor' => 1.45,
            'produces' => ['crystals' => 25], 'energy' => -10, 'modifier' => 'mining_output',
            'planet_factor' => 'deposit:crystals', 'fields' => 1, 'max_level' => 40,
            'requires' => ['buildings' => [], 'technologies' => []],
            'asset' => 'crystalmine',
        ],
        'water_extractor' => [
            'name' => 'Wasserförderanlage', 'category' => 'extraction',
            'description' => 'Gewinnt Wasser aus Ozeanen, Eis oder Grundwasserschichten.',
            'cost' => ['metal' => 70, 'crystals' => 30], 'cost_factor' => 1.5,
            'time' => 35, 'time_factor' => 1.45,
            'produces' => ['water' => 30], 'energy' => -8, 'modifier' => 'mining_output',
            'planet_factor' => 'deposit:water', 'fields' => 1, 'max_level' => 40,
            'requires' => ['buildings' => [], 'technologies' => []],
            'asset' => 'pump',
        ],
        'gas_extractor' => [
            'name' => 'Gasförderanlage', 'category' => 'extraction',
            'description' => 'Filtert Edelgase aus der Atmosphäre. Benötigt eine Atmosphäre.',
            'cost' => ['metal' => 180, 'crystals' => 110], 'cost_factor' => 1.6,
            'time' => 120, 'time_factor' => 1.5,
            'produces' => ['noble_gases' => 8], 'energy' => -12, 'modifier' => 'mining_output',
            'planet_factor' => 'deposit:noble_gases', 'fields' => 1, 'max_level' => 30,
            'requires' => ['buildings' => ['colony_hq' => 2], 'technologies' => [], 'planet' => ['min_deposit' => ['noble_gases' => 0.05]]],
            'asset' => 'gas',
        ],
        'rare_earth_refinery' => [
            'name' => 'Raffinerie für seltene Erden', 'category' => 'extraction',
            'description' => 'Trennt Lanthanoide aus Erzschlämmen. Energieintensiv.',
            'cost' => ['metal' => 400, 'crystals' => 260], 'cost_factor' => 1.65,
            'time' => 300, 'time_factor' => 1.5,
            'produces' => ['rare_earths' => 6], 'energy' => -18, 'modifier' => 'mining_output',
            'planet_factor' => 'deposit:rare_earths', 'fields' => 1, 'max_level' => 30,
            'requires' => ['buildings' => ['metal_mine' => 3, 'crystal_mine' => 3], 'technologies' => [], 'planet' => ['min_deposit' => ['rare_earths' => 0.05]]],
            'asset' => 'refinery',
        ],
        'solar_plant' => [
            'name' => 'Solarkraftwerk', 'category' => 'energy',
            'description' => 'Wandelt Sternenlicht in Energie. Ertrag abhängig von Sternleuchtkraft und Orbit.',
            'cost' => ['metal' => 75, 'crystals' => 30], 'cost_factor' => 1.5,
            'time' => 30, 'time_factor' => 1.45,
            'energy' => 22, 'planet_factor' => 'solar', 'modifier' => 'energy_output',
            'fields' => 1, 'max_level' => 40,
            'requires' => ['buildings' => [], 'technologies' => []],
            'asset' => 'solar',
        ],
        'geothermal_plant' => [
            'name' => 'Geothermiekraftwerk', 'category' => 'energy',
            'description' => 'Nutzt die innere Wärme geologisch aktiver Planeten.',
            'cost' => ['metal' => 220, 'crystals' => 90], 'cost_factor' => 1.55,
            'time' => 150, 'time_factor' => 1.5,
            'energy' => 34, 'planet_factor' => 'geothermal', 'modifier' => 'energy_output',
            'fields' => 1, 'max_level' => 30,
            'requires' => ['buildings' => ['colony_hq' => 2], 'technologies' => [], 'planet' => ['min_geology' => 0.25]],
            'asset' => 'geothermal',
        ],
        'fusion_plant' => [
            'name' => 'Fusionskraftwerk', 'category' => 'energy',
            'description' => 'Verschmilzt Deuterium zu Helium. Sehr hohe Leistung, verbraucht Deuterium.',
            'cost' => ['metal' => 900, 'crystals' => 450, 'deuterium' => 200], 'cost_factor' => 1.8,
            'time' => 900, 'time_factor' => 1.55,
            'consumes' => ['deuterium' => 10], 'energy' => 120, 'modifier' => 'energy_output',
            'fields' => 1, 'max_level' => 25,
            'requires' => ['buildings' => ['deuterium_synthesizer' => 5], 'technologies' => ['fusion_power']],
            'asset' => 'fusion',
        ],
        'deuterium_synthesizer' => [
            'name' => 'Deuterium-Synthetisierer', 'category' => 'industry',
            'description' => 'Reichert Deuterium aus Wasser an. Verbraucht Wasser und Energie.',
            'cost' => ['metal' => 225, 'crystals' => 75], 'cost_factor' => 1.5,
            'time' => 90, 'time_factor' => 1.45,
            'consumes' => ['water' => 20], 'produces' => ['deuterium' => 10], 'energy' => -14, 'modifier' => 'industry_output',
            'fields' => 1, 'max_level' => 40,
            'requires' => ['buildings' => ['water_extractor' => 2], 'technologies' => []],
            'asset' => 'synth',
        ],
        'hydroponic_farm' => [
            'name' => 'Hydroponikfarm', 'category' => 'population',
            'description' => 'Erzeugt Nahrung in geschlossenen Nährlösungskreisläufen.',
            'cost' => ['metal' => 90, 'crystals' => 50], 'cost_factor' => 1.5,
            'time' => 60, 'time_factor' => 1.45,
            'consumes' => ['water' => 10], 'produces' => ['food' => 25], 'energy' => -6, 'modifier' => 'agriculture_output',
            'fields' => 1, 'max_level' => 40,
            'requires' => ['buildings' => ['water_extractor' => 1], 'technologies' => []],
            'asset' => 'farm',
        ],
        'alloy_works' => [
            'name' => 'Legierungswerk', 'category' => 'industry',
            'description' => 'Verarbeitet Metall zu hochfesten Legierungen.',
            'cost' => ['metal' => 500, 'crystals' => 200], 'cost_factor' => 1.6,
            'time' => 240, 'time_factor' => 1.5,
            'consumes' => ['metal' => 40], 'produces' => ['alloys' => 10], 'energy' => -16, 'modifier' => 'industry_output',
            'fields' => 1, 'max_level' => 30,
            'requires' => ['buildings' => ['metal_mine' => 5], 'technologies' => []],
            'asset' => 'foundry',
        ],
        'chip_factory' => [
            'name' => 'Chipfabrik', 'category' => 'industry',
            'description' => 'Fertigt Mikrochips aus Kristallen und seltenen Erden.',
            'cost' => ['metal' => 600, 'crystals' => 600, 'rare_earths' => 40], 'cost_factor' => 1.65,
            'time' => 420, 'time_factor' => 1.5,
            'consumes' => ['crystals' => 20, 'rare_earths' => 4], 'produces' => ['microchips' => 4], 'energy' => -20, 'modifier' => 'industry_output',
            'fields' => 1, 'max_level' => 30,
            'requires' => ['buildings' => ['crystal_mine' => 5, 'rare_earth_refinery' => 1], 'technologies' => []],
            'asset' => 'chipfab',
        ],
        'research_lab' => [
            'name' => 'Forschungslabor', 'category' => 'research',
            'description' => 'Erzeugt Forschungspunkte für den Technologiebaum. Jede Laborstufe im Imperium beschleunigt alle Forschungsprojekte.',
            'cost' => ['metal' => 200, 'crystals' => 400], 'cost_factor' => 1.6,
            'time' => 180, 'time_factor' => 1.5,
            'produces' => ['research_points' => 8], 'energy' => -12, 'modifier' => 'research_output',
            'fields' => 1, 'max_level' => 30,
            'requires' => ['buildings' => ['colony_hq' => 2], 'technologies' => []],
            'asset' => 'lab',
        ],
        'shipyard' => [
            'name' => 'Orbitalwerft', 'category' => 'shipbuilding',
            'description' => 'Montagedock im Orbit. Baut Raumschiffe; jede Stufe beschleunigt den Schiffbau und erlaubt größere Schiffe.',
            'cost' => ['metal' => 500, 'crystals' => 300], 'cost_factor' => 1.75,
            'time' => 360, 'time_factor' => 1.55,
            'energy' => -15, 'fields' => 1, 'max_level' => 15,
            'requires' => ['buildings' => ['colony_hq' => 3], 'technologies' => ['space_engineering']],
            'asset' => 'shipyard',
        ],
        'warehouse' => [
            'name' => 'Lagerhaus', 'category' => 'logistics',
            'description' => 'Erhöht die Lagergrenze für Feststoffe (Metall, Kristalle, Nahrung, verarbeitete Güter).',
            'cost' => ['metal' => 250, 'crystals' => 60], 'cost_factor' => 1.7,
            'time' => 75, 'time_factor' => 1.5,
            'energy' => 0, 'storage' => ['solid' => true],
            'fields' => 1, 'max_level' => 25,
            'requires' => ['buildings' => [], 'technologies' => []],
            'asset' => 'warehouse',
        ],
        'tank_farm' => [
            'name' => 'Tanklager', 'category' => 'logistics',
            'description' => 'Erhöht die Lagergrenze für Flüssigkeiten und Gase.',
            'cost' => ['metal' => 220, 'crystals' => 120], 'cost_factor' => 1.7,
            'time' => 75, 'time_factor' => 1.5,
            'energy' => 0, 'storage' => ['liquid' => true, 'gas' => true],
            'fields' => 1, 'max_level' => 25,
            'requires' => ['buildings' => [], 'technologies' => []],
            'asset' => 'tanks',
        ],
    ],
];
