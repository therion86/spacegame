// Eigene, statische Linien-Icons (SVG). Keine Emojis als Spielsymbole.
const S = (body, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;

export const resourceColors = {
  metal: '#9fb3c8', crystals: '#7fd6f0', water: '#4f9ee8', food: '#8fcf6a', deuterium: '#a68cff', noble_gases: '#e0a8ff',
  biomass: '#6fbf5a', rare_earths: '#e6b45c', alloys: '#c8d2de', microchips: '#5ce0b8', composites: '#d0a878', fuel: '#ff9a5c',
  antimatter: '#ff5ca8', high_tech: '#ffd75c', research_points: '#6cc8ff', credits: '#d9b45a', energy: '#ffd34d',
};

const resourcePaths = {
  metal: '<path d="M4 15l4-7h8l4 7-4 4H8z"/><path d="M8 8l4 4 4-4M12 12v7"/>',
  crystals: '<path d="M12 3l5 6-5 12-5-12z"/><path d="M7 9h10M12 3v18"/>',
  water: '<path d="M12 3c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  food: '<path d="M12 21V9"/><path d="M12 13c-4 0-6-3-6-6 4 0 6 2 6 6zM12 11c0-4 2-7 6-7 0 4-2 7-6 7z"/>',
  deuterium: '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/>',
  noble_gases: '<circle cx="8" cy="14" r="3.5"/><circle cx="15.5" cy="9" r="4"/><circle cx="16" cy="17.5" r="2"/>',
  biomass: '<path d="M5 19c0-8 6-13 14-14-1 8-6 14-14 14z"/><path d="M5 19l8-8"/>',
  rare_earths: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 8l4 2.2v4.6L12 17l-4-2.2v-4.6z"/>',
  alloys: '<rect x="3" y="13" width="9" height="5" rx="1"/><rect x="12" y="13" width="9" height="5" rx="1"/><rect x="7.5" y="7" width="9" height="5" rx="1"/>',
  microchips: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9 4v3M12 4v3M15 4v3M9 17v3M12 17v3M15 17v3M4 9h3M4 12h3M4 15h3M17 9h3M17 12h3M17 15h3"/>',
  composites: '<path d="M4 8l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>',
  fuel: '<path d="M7 21V6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v15z"/><path d="M16 9h2a1 1 0 0 1 1 1v7a1.5 1.5 0 0 0 3 0"/><path d="M9 9h5"/>',
  antimatter: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5M12 15v5"/>',
  high_tech: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
  research_points: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
  credits: '<circle cx="12" cy="12" r="8.5"/><path d="M15 8.5h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9M12 6.5v2M12 16.5v1.5"/>',
  energy: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
};

export function resourceIcon(id) {
  return S(resourcePaths[id] || '<circle cx="12" cy="12" r="7"/>', `style="color:${resourceColors[id] || '#9ab'}"`);
}

const navPaths = {
  overview: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/>',
  planets: '<circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="10" ry="3" transform="rotate(-20 12 12)"/>',
  resources: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  buildings: '<path d="M3 21h18M5 21V9l5-3v15M10 21V4l9 4v13M13 10h3M13 14h3M13 18h3"/>',
  population: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15 15a5 5 0 0 1 7 5"/>',
  research: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/>',
  shipyard: '<path d="M3 17l9-12 9 12-9-4z"/><path d="M12 13v8"/>',
  shipEditor: '<path d="M4 20l7-16 2 5 7 2-16 9z"/><path d="M14 14l6 6"/>',
  fleets: '<path d="M2 14l6-8 6 8-6-2.5z"/><path d="M12 18l5-6.5 5 6.5-5-2z"/>',
  stations: '<rect x="9" y="9" width="6" height="6"/><path d="M3 12h6M15 12h6M12 3v6M12 15v6"/><rect x="2" y="10" width="2" height="4"/><rect x="20" y="10" width="2" height="4"/>',
  stationEditor: '<rect x="9" y="9" width="6" height="6"/><path d="M15 12h6M12 15v6"/><path d="M4 4l5 5M4 8V4h4"/>',
  defense: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
  system: '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="9.5"/><circle cx="18" cy="12" r="1.2" fill="currentColor"/>',
  galaxy: '<path d="M12 12c4-6 9-3 8 1M12 12c-4 6-9 3-8-1M12 12c6 4 3 9-1 8M12 12c-6-4-3-9 1-8"/>',
  universe: '<circle cx="6" cy="7" r="2"/><circle cx="17" cy="6" r="1.5"/><circle cx="15" cy="16" r="3"/><circle cx="6" cy="17" r="1"/>',
  trade: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  tradeRoutes: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h6a4 4 0 0 1 0 8h-2a4 4 0 0 0 0 8"/>',
  diplomacy: '<path d="M3 12l4-4 5 3 5-3 4 4-9 7z"/>',
  espionage: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  expeditions: '<path d="M4 20l6-14 4 8 2-3 4 9z"/>',
  megastructures: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5" stroke-dasharray="2 2"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  combatReports: '<path d="M14 4l6 6-9 9-6-6z"/><path d="M4 20l4-4"/>',
  messages: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  statistics: '<path d="M4 19l5-6 4 3 7-9"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  warning: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
};

export function icon(name) {
  return S(navPaths[name] || navPaths.overview);
}

// Emblem-Symbole für Flaggen (eigene Formen)
export const flagSymbols = {
  star: '<path d="M50 18l8 22h23l-19 14 7 22-19-13-19 13 7-22-19-14h23z"/>',
  ring: '<circle cx="50" cy="50" r="22" fill="none" stroke-width="7"/><circle cx="50" cy="50" r="7"/>',
  crescent: '<path d="M60 20a30 30 0 1 0 0 60 24 24 0 1 1 0-60z"/>',
  delta: '<path d="M50 18l30 58H20z"/>',
  cross: '<path d="M43 18h14v25h25v14H57v25H43V57H18V43h25z"/>',
  eye: '<path d="M14 50s14-22 36-22 36 22 36 22-14 22-36 22-36-22-36-22z"/><circle cx="50" cy="50" r="10" fill="var(--bg)"/>',
  wing: '<path d="M18 62c10-26 30-38 64-40-8 10-14 16-24 20 8 0 14-2 20-4-10 14-26 22-60 24z"/>',
  crystal: '<path d="M50 14l16 22-16 50-16-50z"/>',
  gear: '<circle cx="50" cy="50" r="16"/><path d="M46 18h8v10h-8zM46 72h8v10h-8zM18 46h10v8H18zM72 46h10v8H72z"/>',
  helix: '<path d="M36 16c28 12 28 24 0 34s-28 22 0 34M64 16c-28 12-28 24 0 34s28 22 0 34" fill="none" stroke-width="6"/>',
};

const HEX = /^#[0-9a-fA-F]{6}$/;
export function flagSvg(flag, c1, c2) {
  c1 = HEX.test(c1) ? c1 : '#3a5f8a';
  c2 = HEX.test(c2) ? c2 : '#e8eef6';
  const sym = flagSymbols[flag?.symbol] || flagSymbols.star;
  const pat = flag?.pattern || 'solid';
  const bg = {
    solid: `<rect width="150" height="100" fill="${c1}"/>`,
    split: `<rect width="150" height="100" fill="${c1}"/><rect x="75" width="75" height="100" fill="${c2}" opacity=".55"/>`,
    band: `<rect width="150" height="100" fill="${c1}"/><rect y="38" width="150" height="24" fill="${c2}" opacity=".5"/>`,
    diagonal: `<rect width="150" height="100" fill="${c1}"/><path d="M0 100L150 0v100z" fill="${c2}" opacity=".5"/>`,
    border: `<rect width="150" height="100" fill="${c2}"/><rect x="8" y="8" width="134" height="84" fill="${c1}"/>`,
    quarter: `<rect width="150" height="100" fill="${c1}"/><rect width="75" height="50" fill="${c2}" opacity=".55"/><rect x="75" y="50" width="75" height="50" fill="${c2}" opacity=".55"/>`,
  }[pat] || '';
  return `<svg viewBox="0 0 150 100" xmlns="http://www.w3.org/2000/svg" style="--bg:${c1}">${bg}<g transform="translate(25 0)" fill="${c2}" stroke="${c2}">${sym}</g></svg>`;
}
