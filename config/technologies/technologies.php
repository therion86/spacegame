<?php

declare(strict_types=1);

/*
 * Technologiebaum (datengetrieben, gerichteter azyklischer Graph).
 *
 * Formeln (Aeternis\Research\ResearchRules, Parameter in config/balance → research):
 *   Kosten(L)    = cost × cost_factor^(L-1)
 *   Dauer(L)     = time × time_factor^(L-1) / (1 + lab_speedup × Σ Forschungslaborstufen des Imperiums) / Weltgeschwindigkeit
 *
 * area:      Forschungsbereich (Spezifikation Abschnitt 15), Schlüssel in i18n researchAreas.
 * max_level: 1 = einmalige Freischaltung, > 1 = stufenbasierte Verbesserung.
 * requires:  technologies {id: Stufe}, buildings {id: Stufe} – Gebäude irgendwo im Imperium.
 * effects.modifiers: Zuschlag je Stufe, additiv zu Speziesmodifikatoren (Aeternis\Species\Modifiers).
 * Forschungspunkte (research_points) werden imperiumsweit aus allen Kolonien gebucht,
 * übrige Kosten aus der Kolonie, die den Auftrag erteilt.
 * tier: Spalte im grafischen Baum (nur Darstellung; muss größer sein als die aller Voraussetzungen).
 * visual: optional, sichtbare Infrastruktur auf den Planeten des Imperiums (docs/GRAPHICS.md):
 *   'satellites' = Satelliten im Orbit je Stufe, 'air_traffic' = Flugverkehr je Stufe.
 */
return [
    'version' => 1,
    'technologies' => [
        'basic_science' => [
            'name' => 'Grundlagenwissenschaften', 'area' => 'basic_science', 'tier' => 0,
            'description' => 'Systematische Methodik, Messtechnik und Theorie. Jede Stufe steigert die Forschungsleistung aller Labore.',
            'cost' => ['research_points' => 60, 'crystals' => 80], 'cost_factor' => 1.8,
            'time' => 240, 'time_factor' => 1.6, 'max_level' => 10,
            'requires' => ['technologies' => [], 'buildings' => ['research_lab' => 1]],
            'effects' => ['modifiers' => ['research_output' => 0.05]],
        ],
        'materials_science' => [
            'name' => 'Materialwissenschaften', 'area' => 'materials_science', 'tier' => 1,
            'description' => 'Bessere Bohrköpfe, Erzanalyse und Kristallzucht. Steigert die Förderleistung aller Minen und Extraktoren.',
            'cost' => ['research_points' => 120, 'metal' => 150, 'crystals' => 60], 'cost_factor' => 1.8,
            'time' => 420, 'time_factor' => 1.6, 'max_level' => 10,
            'requires' => ['technologies' => ['basic_science' => 1], 'buildings' => []],
            'effects' => ['modifiers' => ['mining_output' => 0.03]],
        ],
        'energy_engineering' => [
            'name' => 'Energiegewinnung', 'area' => 'energy', 'tier' => 1,
            'description' => 'Effizientere Wandler und Leitungsnetze. Kraftwerke liefern mehr Energie.',
            'cost' => ['research_points' => 120, 'metal' => 80, 'crystals' => 120], 'cost_factor' => 1.8,
            'time' => 420, 'time_factor' => 1.6, 'max_level' => 10,
            'requires' => ['technologies' => ['basic_science' => 1], 'buildings' => []],
            'effects' => ['modifiers' => ['energy_output' => 0.04]],
        ],
        'agriculture' => [
            'name' => 'Landwirtschaft', 'area' => 'agriculture', 'tier' => 1,
            'description' => 'Optimierte Nährlösungen, Lichtspektren und Sorten. Hydroponikfarmen erzeugen mehr Nahrung.',
            'cost' => ['research_points' => 90, 'water' => 120, 'crystals' => 40], 'cost_factor' => 1.75,
            'time' => 360, 'time_factor' => 1.55, 'max_level' => 10,
            'requires' => ['technologies' => ['basic_science' => 1], 'buildings' => []],
            'effects' => ['modifiers' => ['agriculture_output' => 0.05]],
        ],
        'flight_control' => [
            'name' => 'Flugkontrolle', 'area' => 'aviation', 'tier' => 1,
            'description' => 'Radar, Funkfeuer und Luftraumordnung. Luftfracht verbindet die Industrie: Jede Stufe erhöht den Flugverkehr und steigert die Leistung aller Industrieanlagen. Voraussetzung für die Raumfahrt.',
            'cost' => ['research_points' => 80, 'metal' => 100, 'crystals' => 60], 'cost_factor' => 1.7,
            'time' => 300, 'time_factor' => 1.5, 'max_level' => 5,
            'requires' => ['technologies' => ['basic_science' => 1], 'buildings' => []],
            'effects' => ['modifiers' => ['industry_output' => 0.02]],
            'visual' => 'air_traffic',
        ],
        'logistics' => [
            'name' => 'Logistik', 'area' => 'logistics', 'tier' => 1,
            'description' => 'Verdichtete Lagerung, Druckbehälter und automatische Regalsysteme. Erhöht alle Lagergrenzen.',
            'cost' => ['research_points' => 100, 'metal' => 160], 'cost_factor' => 1.75,
            'time' => 360, 'time_factor' => 1.55, 'max_level' => 10,
            'requires' => ['technologies' => ['basic_science' => 1], 'buildings' => ['warehouse' => 1]],
            'effects' => ['modifiers' => ['storage_capacity' => 0.05]],
        ],
        'computing' => [
            'name' => 'Computertechnologie', 'area' => 'computing', 'tier' => 2,
            'description' => 'Planungssoftware und Simulationen für Bauprojekte. Beschleunigt alle Bauvorhaben.',
            'cost' => ['research_points' => 220, 'crystals' => 200, 'metal' => 80], 'cost_factor' => 1.85,
            'time' => 600, 'time_factor' => 1.6, 'max_level' => 10,
            'requires' => ['technologies' => ['basic_science' => 2], 'buildings' => []],
            'effects' => ['modifiers' => ['build_speed' => 0.04]],
        ],
        'industrial_processes' => [
            'name' => 'Industrielle Verfahren', 'area' => 'materials_science', 'tier' => 2,
            'description' => 'Neue Legierungs- und Syntheseverfahren. Steigert die Leistung aller Industrieanlagen.',
            'cost' => ['research_points' => 260, 'metal' => 260, 'crystals' => 120], 'cost_factor' => 1.85,
            'time' => 720, 'time_factor' => 1.6, 'max_level' => 10,
            'requires' => ['technologies' => ['materials_science' => 2], 'buildings' => []],
            'effects' => ['modifiers' => ['industry_output' => 0.04]],
        ],
        'power_efficiency' => [
            'name' => 'Energieeffizienz', 'area' => 'energy', 'tier' => 2,
            'description' => 'Supraleitende Verteiler und intelligente Lastverteilung senken den Energiebedarf aller Verbraucher.',
            'cost' => ['research_points' => 240, 'crystals' => 220], 'cost_factor' => 1.85,
            'time' => 660, 'time_factor' => 1.6, 'max_level' => 8,
            'requires' => ['technologies' => ['energy_engineering' => 2], 'buildings' => []],
            'effects' => ['modifiers' => ['energy_efficiency' => 0.03]],
        ],
        'fusion_power' => [
            'name' => 'Kernfusion', 'area' => 'fusion', 'tier' => 3,
            'description' => 'Magnetischer Einschluss heißen Plasmas. Schaltet das Fusionskraftwerk frei.',
            'cost' => ['research_points' => 900, 'metal' => 600, 'crystals' => 500, 'deuterium' => 200], 'cost_factor' => 1.0,
            'time' => 1800, 'time_factor' => 1.0, 'max_level' => 1,
            'requires' => ['technologies' => ['energy_engineering' => 3, 'materials_science' => 2], 'buildings' => ['deuterium_synthesizer' => 1]],
            'effects' => ['modifiers' => []],
        ],
        'robotics' => [
            'name' => 'Robotik', 'area' => 'robotics', 'tier' => 3,
            'description' => 'Autonome Baumaschinen arbeiten rund um die Uhr. Beschleunigt Bauvorhaben weiter.',
            'cost' => ['research_points' => 480, 'metal' => 420, 'crystals' => 260], 'cost_factor' => 1.9,
            'time' => 1200, 'time_factor' => 1.65, 'max_level' => 8,
            'requires' => ['technologies' => ['computing' => 2, 'materials_science' => 2], 'buildings' => []],
            'effects' => ['modifiers' => ['build_speed' => 0.06]],
        ],
        'biotechnology' => [
            'name' => 'Biotechnologie', 'area' => 'biotechnology', 'tier' => 2,
            'description' => 'Angepasste Mikroorganismen und Gewebekulturen. Steigert die Nahrungsproduktion deutlich.',
            'cost' => ['research_points' => 260, 'water' => 300, 'crystals' => 120], 'cost_factor' => 1.85,
            'time' => 720, 'time_factor' => 1.6, 'max_level' => 8,
            'requires' => ['technologies' => ['agriculture' => 2], 'buildings' => ['hydroponic_farm' => 1]],
            'effects' => ['modifiers' => ['agriculture_output' => 0.08]],
        ],
        'space_engineering' => [
            'name' => 'Raumfahrttechnik', 'area' => 'space_engineering', 'tier' => 2,
            'description' => 'Orbitale Fertigung, Lebenserhaltung und Überlichtantrieb. Schaltet die Orbitalwerft und erste Schiffe frei; jede Stufe beschleunigt den Schiffbau.',
            'cost' => ['research_points' => 200, 'metal' => 300, 'crystals' => 200], 'cost_factor' => 1.85,
            'time' => 600, 'time_factor' => 1.6, 'max_level' => 6,
            'requires' => ['technologies' => ['basic_science' => 2, 'materials_science' => 1, 'flight_control' => 1], 'buildings' => []],
            'effects' => ['modifiers' => ['ship_build_speed' => 0.05]],
        ],
        'satellite_technology' => [
            'name' => 'Satellitentechnik', 'area' => 'communications', 'tier' => 2,
            'description' => 'Kommunikations-, Navigations- und Wettersatelliten. Jede Stufe bringt weitere Satelliten in den Orbit aller Kolonien: Schneller Datenaustausch beschleunigt Forschung und Bauplanung, Wetterbeobachtung verbessert die Ernten.',
            'cost' => ['research_points' => 150, 'metal' => 120, 'crystals' => 160], 'cost_factor' => 1.32,
            'time' => 480, 'time_factor' => 1.28, 'max_level' => 20,
            'requires' => ['technologies' => ['basic_science' => 2, 'flight_control' => 1], 'buildings' => []],
            'effects' => ['modifiers' => ['research_output' => 0.01, 'build_speed' => 0.01, 'agriculture_output' => 0.01]],
            'visual' => 'satellites',
        ],
        'colonization' => [
            'name' => 'Kolonisierung', 'area' => 'colonization', 'tier' => 3,
            'description' => 'Kälteschlaf, Saatgutbanken und Fertigbausiedlungen. Schaltet das Kolonieschiff frei.',
            'cost' => ['research_points' => 600, 'metal' => 500, 'crystals' => 400, 'food' => 300], 'cost_factor' => 1.0,
            'time' => 1500, 'time_factor' => 1.0, 'max_level' => 1,
            'requires' => ['technologies' => ['space_engineering' => 1, 'agriculture' => 2], 'buildings' => []],
            'effects' => ['modifiers' => []],
        ],
        'station_engineering' => [
            'name' => 'Raumstationstechnik', 'area' => 'station_engineering', 'tier' => 3,
            'description' => 'Modulbauweise, Andocksysteme und Lebenserhaltung im freien Raum. Stufe 1 erlaubt Konstruktionsschiffen den Bau eines Außenpostens; jede weitere Stufe erlaubt die nächste Ausbaustufe einer Station und schaltet größere Module frei.',
            'cost' => ['research_points' => 500, 'metal' => 600, 'crystals' => 400], 'cost_factor' => 1.7,
            'time' => 1200, 'time_factor' => 1.55, 'max_level' => 7,
            'requires' => ['technologies' => ['space_engineering' => 2, 'industrial_processes' => 1], 'buildings' => []],
            'effects' => ['modifiers' => []],
        ],
        'artificial_intelligence' => [
            'name' => 'Künstliche Intelligenz', 'area' => 'artificial_intelligence', 'tier' => 3,
            'description' => 'Lernende Systeme werten Experimente selbstständig aus. Starker Schub für die Forschung.',
            'cost' => ['research_points' => 700, 'crystals' => 500, 'microchips' => 40], 'cost_factor' => 1.9,
            'time' => 1500, 'time_factor' => 1.65, 'max_level' => 8,
            'requires' => ['technologies' => ['computing' => 3, 'basic_science' => 4], 'buildings' => ['chip_factory' => 1]],
            'effects' => ['modifiers' => ['research_output' => 0.08]],
        ],
    ],
];
