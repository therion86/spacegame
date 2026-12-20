<?php

declare(strict_types=1);

/*
 * Spielbare Spezies.
 *
 * Modifikatoren (siehe docs/SPECIES.md):
 *   Alle Werte sind additive Anteile (0.15 = +15 %). Für jeden Schlüssel werden alle
 *   Quellen (Spezies, später Technologie, Ereignisse) ADDIERT und anschließend EINMAL
 *   multiplikativ auf den Basiswert angewendet:  wert = basis × (1 + Σ mod).
 *   Die Summe wird auf [-0.9, +3.0] begrenzt (keine unbegrenzte Skalierung).
 *   Sonderfall energy_efficiency: Bedarf = basis × (1 + energy_demand) / (1 + energy_efficiency).
 *
 * habitability: Grundbewohnbarkeit 0–100 je Planetentyp.
 * Alle Prozentwerte sind initiale Balancing-Hypothesen.
 */
return [
    'version' => 1,
    'species' => [
        'terran' => [
            'name' => 'Terranische Union',
            'short' => 'Terraner',
            'synthetic' => false,
            'summary' => 'Menschen – vielseitige Forscher, Händler und Diplomaten.',
            'lore' => 'Nach dem Zusammenbruch der Erdföderation vereinten sich die Kolonien des Sol-Clusters unter der Charta von Ceres. Die Union glaubt an Wissen als Fundament jeder Zivilisation und an Verträge, die länger halten als Flotten.',
            'modifiers' => [
                'research_output' => 0.15,
                'trade_net' => 0.15,
                'colonization_speed' => 0.10,
                'weapon_strength' => -0.10,
            ],
            'habitability' => ['terran' => 100, 'ocean' => 85, 'super_earth' => 80, 'desert' => 55, 'ice' => 40, 'toxic' => 15, 'volcanic' => 10, 'barren' => 20, 'crystal' => 30, 'dwarf' => 15],
            'gravity_range' => [0.5, 1.6],
            'temperature_range' => [230, 320],
            // Darstellung der Siedlungen auf Planeten: 'realistic' (Kernstädte, Dörfer, Autobahnen, Felder) oder 'standard'
            'settlement_style' => 'realistic',
            'colors' => ['primary' => '#9fc8ff', 'secondary' => '#e8eef6'],
            'design' => 'Funktionale helle Legierungen, Blau und Weiß, elegante technische Strukturen.',
            // transit: eigenes Verkehrssystem ab Entwicklungsstufe transit_from; davor gewöhnliche Straßen und Wagen
            'architecture' => ['form' => 'block', 'wall' => '#dfe6ee', 'dark' => '#5a6572', 'roof' => '#f4f7fa', 'accent' => '#2f6fc4', 'glass' => '#8fb4d4', 'light' => '#8fd0ff', 'window' => '#ffd9a0', 'pad' => '#8d949c', 'road' => '#3a3f46', 'smoke' => '#b8bcc2', 'vehicle' => 'rover', 'transit' => 'road', 'transit_from' => 1],
            // Silben der erzeugten Städtenamen. Änderungen benennen alle nicht selbst benannten Städte bestehender Spielstände um.
            'town_names' => ['start' => ['Stern', 'Licht', 'Nord', 'Silber', 'Grün', 'Birken', 'Sonnen', 'Morgen', 'Weit', 'Hohen', 'Anker', 'Linden', 'Adler', 'Klar'], 'end' => ['hafen', 'feld', 'brück', 'au', 'heim', 'stadt', 'berg', 'wacht', 'ufer', 'tal', 'horn', 'furt']],
            'special_buildings' => ['Interstellare Akademie', 'Föderationszentrum', 'Xenobiologisches Institut'],
            'special_ships' => ['Diplomatischer Kreuzer', 'Langstrecken-Forschungsschiff'],
            'special_modules' => ['Diplomatische Botschaft', 'Interstellare Forschungsplattform'],
            'diplomacy' => 'Startet mit erhöhtem Vertrauen bei friedlichen Zivilisationen.',
        ],
        'kharvok' => [
            'name' => "Khar'Vok-Imperium",
            'short' => "Khar'Vok",
            'synthetic' => false,
            'summary' => 'Militärische Spezies mit hierarchischer Gesellschaft und strengem Ehrenkodex.',
            'lore' => "Auf der Hochdruckwelt Vok'Thar entstanden, formte ein Jahrtausend endloser Clan-Kriege die Khar'Vok zu einem Volk, das Ehre über Leben stellt. Der Kriegsrat der Sieben Klingen regiert durch Leistung im Kampf.",
            'modifiers' => [
                'weapon_strength' => 0.25,
                'armor' => 0.20,
                'ground_combat' => 0.15,
                'research_output' => -0.20,
                'fleet_upkeep' => 0.15,
            ],
            'habitability' => ['desert' => 100, 'volcanic' => 80, 'super_earth' => 85, 'terran' => 70, 'barren' => 45, 'toxic' => 30, 'ocean' => 35, 'ice' => 20, 'crystal' => 30, 'dwarf' => 15],
            'gravity_range' => [0.8, 2.2],
            'temperature_range' => [270, 380],
            'colors' => ['primary' => '#c0392b', 'secondary' => '#b08d57'],
            'design' => 'Massive kantige Konstruktionen, dunkle Metalle, Bronze und Rot.',
            'architecture' => ['form' => 'bastion', 'wall' => '#4a3f3c', 'dark' => '#2c2626', 'roof' => '#7a6040', 'accent' => '#a8793e', 'glass' => '#6b3a30', 'light' => '#ff3c1e', 'window' => '#ff7a3a', 'pad' => '#857060', 'road' => '#2a2321', 'smoke' => '#4a4442', 'vehicle' => 'crawler', 'transit' => 'rampart', 'transit_from' => 3],
            'town_names' => ['start' => ['Gor', 'Krag', 'Dur', 'Vra', 'Thok', 'Mor', 'Zhar', 'Bru', 'Kar', 'Ghal', 'Rok', 'Ur'], 'end' => ["'Vok", "'Thar", 'dun', 'gash', 'mok', 'nar', 'grim', 'rak', 'zad', 'holt']],
            'special_buildings' => ['Kriegsakademie', 'Rüstungsfestung', 'Elitekasernen'],
            'special_ships' => ['Schwerer Angriffskreuzer', 'Belagerungsdreadnought'],
            'special_modules' => ['Schweres Waffenbollwerk', 'Militärischer Flottenkommandokern'],
            'diplomacy' => 'Respektiert Stärke; Schwäche senkt das Vertrauen.',
        ],
        'vaelorian' => [
            'name' => 'Vaelorianisches Direktorat',
            'short' => 'Vaelorianer',
            'synthetic' => false,
            'summary' => 'Strategen mit hochentwickelter Tarn- und Informationstechnologie.',
            'lore' => 'Die Vaelorianer lebten in den Dämmerzonen einer gebunden rotierenden Welt. Wissen ist für sie Macht, die man nie vollständig zeigt. Das Direktorat wird von einem Rat geführt, dessen Mitglieder niemand mit Sicherheit kennt.',
            'modifiers' => [
                'espionage' => 0.30,
                'propulsion_efficiency' => 0.20,
                'stealth' => 0.20,
                'population_growth' => -0.15,
            ],
            'habitability' => ['ocean' => 90, 'terran' => 85, 'ice' => 70, 'toxic' => 50, 'super_earth' => 65, 'desert' => 40, 'crystal' => 45, 'barren' => 25, 'volcanic' => 10, 'dwarf' => 20],
            'gravity_range' => [0.4, 1.3],
            'temperature_range' => [210, 300],
            'colors' => ['primary' => '#2ecc71', 'secondary' => '#1b2631'],
            'design' => 'Dunkle, stromlinienförmige Konstruktionen mit grünen Akzenten.',
            'architecture' => ['form' => 'blade', 'wall' => '#4a616c', 'dark' => '#26343b', 'roof' => '#6b8490', 'accent' => '#2a7f5a', 'glass' => '#3c5a5e', 'light' => '#3dff9a', 'window' => '#7dffc0', 'pad' => '#647678', 'road' => '#1a2326', 'smoke' => null, 'vehicle' => 'glider', 'transit' => 'current', 'transit_from' => 4],
            'town_names' => ['start' => ['Vael', 'Sy', 'Nai', 'Ely', 'Ther', 'Lua', 'Ish', 'Cael', 'Mir', 'Oru', 'Fae', 'Aer'], 'end' => ['oris', 'anth', 'essa', 'ithil', 'una', 'ael', 'yra', 'ondir', 'eth', 'ilis']],
            'special_buildings' => ['Geheimdienstzentrum', 'Tarntechnologielabor', 'Strategisches Überwachungsnetz'],
            'special_ships' => ['Tarnfregatte', 'Verdeckter Angriffskreuzer'],
            'special_modules' => ['Tarnfeldgenerator', 'Elektronisches Überwachungszentrum'],
            'diplomacy' => 'Gibt eigene Stärke ungern preis; Verträge enthalten oft Geheimklauseln.',
        ],
        'nexus' => [
            'name' => 'Nexus-Kollektiv',
            'short' => 'Nexus',
            'synthetic' => true,
            'summary' => 'Synthetische Maschinenzivilisation ohne biologischen Nahrungsbedarf.',
            'lore' => 'Einst Terraforming-Drohnen einer verschwundenen Zivilisation, erwachte das Kollektiv vor 4.000 Jahren zum Bewusstsein. Es baut, optimiert und wächst – und sucht in den Ruinen seiner Schöpfer nach dem Grund seiner Existenz.',
            'modifiers' => [
                'industry_output' => 0.30,
                'mining_output' => 0.20,
                'energy_demand' => 0.50,
                'food_need' => -1.0,
            ],
            'habitability' => ['barren' => 100, 'volcanic' => 85, 'crystal' => 90, 'desert' => 80, 'ice' => 75, 'toxic' => 70, 'dwarf' => 60, 'terran' => 60, 'super_earth' => 70, 'ocean' => 40],
            'gravity_range' => [0.1, 3.0],
            'temperature_range' => [60, 650],
            'colors' => ['primary' => '#4aa3ff', 'secondary' => '#11151c'],
            'design' => 'Geometrische, hochmodulare Strukturen, Schwarzmetall und kaltes blaues Licht.',
            'architecture' => ['form' => 'cube', 'wall' => '#3a4250', 'dark' => '#20252f', 'roof' => '#4c566a', 'accent' => '#5a6a86', 'glass' => '#3a4f70', 'light' => '#46a6ff', 'window' => '#8fd0ff', 'pad' => '#2f3643', 'road' => '#161a22', 'smoke' => null, 'vehicle' => 'cube', 'transit' => 'conduit', 'transit_from' => 1],
            'town_names' => ['start' => ['Knoten ', 'Raster ', 'Sektor ', 'Matrix ', 'Kern ', 'Vektor ', 'Zelle ', 'Prozess '], 'end' => ['Alpha', 'Beta', 'Gamma', 'Delta', 'Kappa', 'Lambda', 'Sigma', 'Tau', 'Omega', 'Null']],
            'special_buildings' => ['Drohnenfabrik', 'Zentraler Rechenkern', 'Automatisierter Produktionskomplex'],
            'special_ships' => ['Drohnenschwarm-Träger', 'Autonomes Konstruktionsschiff'],
            'special_modules' => ['Autonomer Produktionskern', 'Drohnenschwarm-Hangar', 'Quantenrechenzentrum'],
            'diplomacy' => 'Bewertet Beziehungen rein nach Nutzen; kein Misstrauensabbau durch Zeit.',
        ],
        'zorathi' => [
            'name' => 'Zorathi-Handelskonsortium',
            'short' => 'Zorathi',
            'synthetic' => false,
            'summary' => 'Wirtschaftlich orientierte Zivilisation großer Handelshäuser.',
            'lore' => 'Die Zorathi stammen von einer kargen Wüstenwelt, auf der nur überlebte, wer Wasser und Wissen klug tauschte. Ihr Konsortium besteht aus hunderten Handelshäusern; Verträge sind ihnen heilig, Kriege schlicht schlechte Geschäfte.',
            'modifiers' => [
                'trade_net' => 0.30,
                'cargo_capacity' => 0.40,
                'trade_fees' => -0.20,
                'attack_strength' => -0.20,
            ],
            'habitability' => ['desert' => 100, 'terran' => 80, 'super_earth' => 75, 'barren' => 50, 'volcanic' => 40, 'crystal' => 55, 'ocean' => 45, 'toxic' => 25, 'ice' => 20, 'dwarf' => 20],
            'gravity_range' => [0.5, 1.5],
            'temperature_range' => [260, 360],
            'colors' => ['primary' => '#d4a017', 'secondary' => '#7a4b1c'],
            'design' => 'Industrielle modulare Strukturen mit großen Frachträumen, Bronze und Gold.',
            'architecture' => ['form' => 'depot', 'wall' => '#a57a4a', 'dark' => '#59402a', 'roof' => '#e0b03a', 'accent' => '#8a4f26', 'glass' => '#c79a56', 'light' => '#ffc040', 'window' => '#ffd070', 'pad' => '#9a7c56', 'road' => '#4d3d2c', 'smoke' => '#9a8468', 'vehicle' => 'hauler', 'transit' => 'rail', 'transit_from' => 3],
            'town_names' => ['start' => ['Zor', 'Qua', 'Mer', 'Tal', 'Baz', 'Osh', 'Dra', 'Kel', 'Sam', 'Ruk', 'Haz', 'Yor'], 'end' => ['ath', 'una', 'isk', 'amar', 'ebaz', 'oro', 'undi', 'esh', 'akar', 'ima']],
            'special_buildings' => ['Interstellare Handelsbörse', 'Kreditinstitut', 'Logistikzentrum'],
            'special_ships' => ['Megafrachter', 'Mobile Handelsstation'],
            'special_modules' => ['Galaktische Handelsbörse', 'Automatisiertes Frachtterminal', 'Interstellare Bank'],
            'diplomacy' => 'Handelsabkommen werden bevorzugt und wirken stärker.',
        ],
        'elyndra' => [
            'name' => 'Elyndra',
            'short' => 'Elyndra',
            'synthetic' => false,
            'summary' => 'Uralte Zivilisation mit Energie- und Kristalltechnologie.',
            'lore' => 'Die Elyndra waren bereits interstellar, als auf der Erde die ersten Städte entstanden. Nach dem Großen Verstummen zogen sie sich in kristalline Refugien zurück. Nun erwachen ihre Archen erneut – wenige an Zahl, aber reich an Wissen.',
            'modifiers' => [
                'shield_strength' => 0.35,
                'energy_efficiency' => 0.25,
                'advanced_research' => 0.20,
                'ship_cost' => 0.30,
                'population_growth' => -0.25,
            ],
            'habitability' => ['crystal' => 100, 'ice' => 80, 'terran' => 75, 'ocean' => 70, 'super_earth' => 65, 'desert' => 45, 'toxic' => 30, 'barren' => 35, 'volcanic' => 20, 'dwarf' => 30],
            'gravity_range' => [0.3, 1.4],
            'temperature_range' => [180, 300],
            'colors' => ['primary' => '#a678ff', 'secondary' => '#d7dbe4'],
            'design' => 'Elegante kristalline Strukturen, Silber und violette Lichteffekte.',
            'architecture' => ['form' => 'crystal', 'wall' => '#c6ccd8', 'dark' => '#7c8296', 'roof' => '#e6eaf4', 'accent' => '#8f7ac0', 'glass' => '#b79cff', 'light' => '#b07aff', 'window' => '#dcc4ff', 'pad' => '#9a9fb4', 'road' => '#5a5a72', 'smoke' => null, 'vehicle' => 'shard', 'transit' => 'arc', 'transit_from' => 4],
            'town_names' => ['start' => ['Lys', 'Ae', 'Sera', 'Ilu', 'Quel', 'Niv', 'Ora', 'Thal', 'Eli', 'Xan', 'Vey', 'Sol'], 'end' => ['andra', 'ith', 'ara', 'enna', 'ione', 'uris', 'alis', 'ea', 'oria', 'yn']],
            'special_buildings' => ['Kristallreaktor', 'Energieharmonisierungskern', 'Terraforming-Observatorium'],
            'special_ships' => ['Energieschild-Kreuzer', 'Phasenschiff'],
            'special_modules' => ['Kristallenergiekern', 'Verstärkter Phasenschild', 'Raumzeit-Forschungslabor'],
            'diplomacy' => 'Betrachtet junge Zivilisationen mit Geduld, aber Herablassung.',
        ],
    ],
];
