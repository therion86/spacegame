// Lokale Darstellungseinstellungen (nur Komfort – kein Spielzustand im Browser).
const KEY = 'aeternis.settings';
const defaults = { quality: 'medium', uiScale: 1, reduceMotion: false, rotation: 'real' };
let current = null;

export function graphics() {
  if (!current) {
    try { current = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { current = { ...defaults }; }
  }
  return current;
}

export function saveGraphics(patch) {
  current = { ...graphics(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* ignorieren */ }
  applyUiScale();
}

export function applyUiScale() {
  document.documentElement.style.setProperty('--ui-scale', String(graphics().uiScale || 1));
}
