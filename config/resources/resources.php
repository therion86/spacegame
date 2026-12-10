<?php

declare(strict_types=1);

/*
 * Ressourcendefinitionen.
 *  category:  base | processed | capacity | currency
 *  storage:   solid | liquid | gas | exotic | none   (bestimmt die Lagergrenze)
 *  rarity:    1 (häufig) … 5 (extrem selten)
 *  base_price: Credits pro Einheit (Referenzwert für spätere Märkte)
 *  volume:    Transportvolumen pro Einheit
 *  phase:     Entwicklungsphase, ab der die Ressource aktiv im Spiel verwendet wird
 */
return [
    'version' => 1,
    'resources' => [
        // Basisressourcen
        'metal'       => ['name' => 'Metall',          'category' => 'base', 'storage' => 'solid',  'rarity' => 1, 'base_price' => 1.0,  'volume' => 1.0, 'tradeable' => true, 'phase' => 1, 'icon' => 'metal',
                          'description' => 'Eisen-, Nickel- und Titanerze. Grundlage nahezu jeder Konstruktion.'],
        'crystals'    => ['name' => 'Kristalle',       'category' => 'base', 'storage' => 'solid',  'rarity' => 2, 'base_price' => 1.6,  'volume' => 0.8, 'tradeable' => true, 'phase' => 1, 'icon' => 'crystal',
                          'description' => 'Silikat- und Quarzkristalle für Elektronik, Optik und Energiesysteme.'],
        'water'       => ['name' => 'Wasser',          'category' => 'base', 'storage' => 'liquid', 'rarity' => 1, 'base_price' => 0.6,  'volume' => 1.0, 'tradeable' => true, 'phase' => 1, 'icon' => 'water',
                          'description' => 'Lebensgrundlage und Ausgangsstoff für Deuterium.'],
        'food'        => ['name' => 'Nahrung',         'category' => 'base', 'storage' => 'solid',  'rarity' => 1, 'base_price' => 0.9,  'volume' => 1.0, 'tradeable' => true, 'phase' => 1, 'icon' => 'food',
                          'description' => 'Versorgung biologischer Bevölkerung.'],
        'deuterium'   => ['name' => 'Deuterium',       'category' => 'base', 'storage' => 'liquid', 'rarity' => 2, 'base_price' => 2.2,  'volume' => 1.2, 'tradeable' => true, 'phase' => 1, 'icon' => 'deuterium',
                          'description' => 'Schwerer Wasserstoff aus Wasser. Brennstoff für Fusion und Antriebe.'],
        'noble_gases' => ['name' => 'Edelgase',        'category' => 'base', 'storage' => 'gas',    'rarity' => 3, 'base_price' => 3.0,  'volume' => 1.5, 'tradeable' => true, 'phase' => 1, 'icon' => 'gas',
                          'description' => 'Xenon, Argon und Helium-3 aus Atmosphären und Gasriesen.'],
        'biomass'     => ['name' => 'Biomasse',        'category' => 'base', 'storage' => 'solid',  'rarity' => 2, 'base_price' => 1.1,  'volume' => 1.3, 'tradeable' => true, 'phase' => 4, 'icon' => 'biomass',
                          'description' => 'Organisches Material aus Ökosystemen und Bioreaktoren.'],
        'rare_earths' => ['name' => 'Seltene Erden',   'category' => 'base', 'storage' => 'solid',  'rarity' => 4, 'base_price' => 6.0,  'volume' => 0.5, 'tradeable' => true, 'phase' => 1, 'icon' => 'rare',
                          'description' => 'Neodym, Yttrium und exotische Lanthanoide für Hochtechnologie.'],
        // Verarbeitete Ressourcen
        'alloys'      => ['name' => 'Legierungen',     'category' => 'processed', 'storage' => 'solid',  'rarity' => 2, 'base_price' => 4.0,  'volume' => 0.8, 'tradeable' => true, 'phase' => 1, 'icon' => 'alloy',
                          'description' => 'Hochfeste Metalllegierungen für Schiffsrümpfe und Strukturen.'],
        'microchips'  => ['name' => 'Mikrochips',      'category' => 'processed', 'storage' => 'solid',  'rarity' => 3, 'base_price' => 12.0, 'volume' => 0.2, 'tradeable' => true, 'phase' => 1, 'icon' => 'chip',
                          'description' => 'Rechen- und Steuerelektronik aus Kristallen und seltenen Erden.'],
        'composites'  => ['name' => 'Verbundwerkstoffe', 'category' => 'processed', 'storage' => 'solid', 'rarity' => 3, 'base_price' => 8.0, 'volume' => 0.6, 'tradeable' => true, 'phase' => 4, 'icon' => 'composite',
                          'description' => 'Leichte, belastbare Mehrschichtmaterialien.'],
        'fuel'        => ['name' => 'Treibstoff',      'category' => 'processed', 'storage' => 'liquid', 'rarity' => 2, 'base_price' => 4.5,  'volume' => 1.0, 'tradeable' => true, 'phase' => 2, 'icon' => 'fuel',
                          'description' => 'Raffinierter Deuteriumtreibstoff für Raumschiffantriebe.'],
        'antimatter'  => ['name' => 'Antimaterie',     'category' => 'processed', 'storage' => 'exotic', 'rarity' => 5, 'base_price' => 250.0, 'volume' => 0.1, 'tradeable' => true, 'phase' => 7, 'icon' => 'antimatter',
                          'description' => 'In Magnetfallen gespeicherte Antimaterie. Extrem energiereich.'],
        'high_tech'   => ['name' => 'Hochtechnologie-Komponenten', 'category' => 'processed', 'storage' => 'solid', 'rarity' => 4, 'base_price' => 40.0, 'volume' => 0.4, 'tradeable' => true, 'phase' => 4, 'icon' => 'hightech',
                          'description' => 'Integrierte Baugruppen aus Mikrochips und Legierungen.'],
        // Kapazitäten (nicht lagerfähig bzw. ohne Lagergrenze)
        'research_points' => ['name' => 'Forschungspunkte', 'category' => 'capacity', 'storage' => 'none', 'rarity' => 1, 'base_price' => 0.0, 'volume' => 0.0, 'tradeable' => false, 'phase' => 1, 'icon' => 'research',
                          'description' => 'Wissenschaftliche Erkenntnisse. Werden imperiumsweit in Forschungsprojekte investiert.'],
        // Währung (imperiumsweit)
        'credits'     => ['name' => 'Credits',         'category' => 'currency', 'storage' => 'none', 'rarity' => 1, 'base_price' => 1.0, 'volume' => 0.0, 'tradeable' => false, 'phase' => 1, 'icon' => 'credits',
                          'description' => 'Imperiumsweite Verrechnungseinheit.'],
    ],
];
