export default {
  app: { title: 'AETERNIS', subtitle: 'Beyond the Stars' },
  menu: {
    continue: 'Fortsetzen', newGame: 'Neues Spiel', import: 'Spielstand importieren', saves: 'Spielstände',
    noSaves: 'Noch keine Spielstände vorhanden.', setupPending: 'Gründung ausstehend', delete: 'Löschen',
  },
  planetTypes: {
    terran: 'Erdähnlich', desert: 'Wüste', ice: 'Eiswelt', ocean: 'Ozeanwelt', volcanic: 'Vulkanisch', toxic: 'Toxisch',
    crystal: 'Kristallwelt', barren: 'Ödland', gas_giant: 'Gasriese', ice_giant: 'Eisriese', super_earth: 'Supererde',
    dwarf: 'Zwergplanet', asteroid_belt: 'Asteroidengürtel',
  },
  starClasses: {
    O: 'Blauer Riese (O)', B: 'Blauweißer Stern (B)', A: 'Weißer Stern (A)', F: 'Gelbweißer Stern (F)', G: 'Gelber Zwerg (G)',
    K: 'Oranger Zwerg (K)', M: 'Roter Zwerg (M)', white_dwarf: 'Weißer Zwerg', neutron: 'Neutronenstern', black_hole: 'Schwarzes Loch',
  },
  galaxyTypes: { spiral: 'Spiralgalaxie', barred_spiral: 'Balkenspiralgalaxie', elliptical: 'Elliptische Galaxie', irregular: 'Irreguläre Galaxie' },
  difficulty: { easy: 'Leicht', normal: 'Normal', hard: 'Schwer', brutal: 'Brutal' },
  categories: {
    all: 'Alle', extraction: 'Rohstoffgewinnung', energy: 'Energie', industry: 'Industrie', population: 'Bevölkerung',
    research: 'Forschung', logistics: 'Logistik', development: 'Planetare Entwicklung', shipbuilding: 'Schiffbau', military: 'Militär', colony: 'Kolonie', construction: 'Bau', system: 'System', fleet: 'Flotten', station: 'Raumstationen',
  },
  modifiers: {
    research_output: 'Forschung', trade_net: 'Netto-Handelsertrag', colonization_speed: 'Kolonisierungstempo', weapon_strength: 'Waffenstärke',
    armor: 'Panzerung', ground_combat: 'Bodenkampf', fleet_upkeep: 'Flottenunterhalt', espionage: 'Spionage', propulsion_efficiency: 'Antriebseffizienz',
    stealth: 'Tarnung', population_growth: 'Bevölkerungswachstum', industry_output: 'Industrieproduktion', mining_output: 'Bergbau',
    energy_demand: 'Energiebedarf', food_need: 'Nahrungsbedarf', cargo_capacity: 'Frachtraum', trade_fees: 'Handelsgebühren',
    attack_strength: 'Angriffsstärke', shield_strength: 'Schildstärke', energy_efficiency: 'Energieeffizienz', advanced_research: 'Fortgeschrittene Forschung',
    ship_cost: 'Schiffsbaukosten', energy_output: 'Energieerzeugung', agriculture_output: 'Landwirtschaft', storage_capacity: 'Lagerkapazität', build_speed: 'Bautempo', ship_build_speed: 'Schiffbautempo',
  },
  shipClasses: { civil: 'Zivil', military: 'Militär' },
  missions: { explore: 'Erkundung', transport: 'Transport', station: 'Stationierung', colonize: 'Kolonisierung', construct: 'Stationsbau' },
  stationCategories: { structure: 'Struktur', energy: 'Energie', logistics: 'Logistik', defense: 'Verteidigung', industry: 'Industrie', research: 'Forschung und Kommunikation' },
  moduleStatus: { online: 'in Betrieb', offline: 'ohne Energie', disabled: 'abgeschaltet', building: 'im Bau' },
  shipRoles: { probe: 'Sonde', scout: 'Aufklärung', transport: 'Transport', colony: 'Kolonisierung', construction: 'Konstruktion' },
  weaponTypes: { laser: 'Laser' },
  shipStats: {
    hull: 'Rumpf', armor: 'Panzerung', shield: 'Schild', weapon: 'Waffenstärke', speed: 'Geschwindigkeit', range: 'Reichweite',
    sensor: 'Sensoren', stealth: 'Tarnung', fuel: 'Treibstoff', cargo: 'Frachtraum', crew: 'Besatzung', evasion: 'Ausweichen', accuracy: 'Zielgenauigkeit',
  },
  // Forschungsbereiche (Spezifikation Abschnitt 15)
  researchAreas: {
    basic_science: 'Grundlagenwissenschaften', materials_science: 'Materialwissenschaften', energy: 'Energiegewinnung', fusion: 'Kernfusion',
    antimatter: 'Antimaterie', computing: 'Computertechnologie', artificial_intelligence: 'Künstliche Intelligenz', robotics: 'Robotik',
    agriculture: 'Landwirtschaft', biotechnology: 'Biotechnologie', medicine: 'Medizin', terraforming: 'Terraforming',
    space_engineering: 'Raumfahrttechnik', propulsion: 'Antriebstechnologie', shields: 'Schildtechnologie', armor: 'Panzerung',
    energy_weapons: 'Energiewaffen', projectile_weapons: 'Projektilwaffen', missiles: 'Raketentechnologie', sensors: 'Sensorik',
    cloaking: 'Tarntechnologie', logistics: 'Logistik', trade: 'Handel', colonization: 'Kolonisierung', station_engineering: 'Raumstationstechnik',
    planetary_defense: 'Planetare Verteidigung', diplomacy: 'Diplomatie', xenoarchaeology: 'Xenoarchäologie', jump_gates: 'Sprungtortechnologie',
    megastructures: 'Megastruktur-Engineering', aviation: 'Luftfahrt', communications: 'Kommunikation',
  },
  nav: {
    command: 'Kommando', overview: 'Übersicht', planets: 'Planeten', resources: 'Ressourcen', buildings: 'Gebäude', population: 'Bevölkerung',
    research: 'Forschung', military: 'Militär', shipyard: 'Schiffswerft', shipEditor: 'Schiffseditor', fleets: 'Flotten', stations: 'Raumstationen',
    stationEditor: 'Stationseditor', defense: 'Verteidigung', space: 'Raum', system: 'Sonnensystem', galaxy: 'Galaxie', universe: 'Universum',
    economy: 'Wirtschaft', trade: 'Handel', tradeRoutes: 'Handelsrouten', politics: 'Politik', diplomacy: 'Diplomatie', espionage: 'Spionage',
    expeditions: 'Expeditionen', megastructures: 'Megastrukturen', reports: 'Berichte', combatReports: 'Kampfberichte', messages: 'Nachrichten',
    statistics: 'Statistiken', settings: 'Einstellungen',
  },
};
