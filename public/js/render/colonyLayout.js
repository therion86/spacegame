// Bebauungsplan des Kolonieviertels rund um die Hauptstadt (docs/GRAPHICS.md).
// Reine Geometrie ohne Three.js. Jeder Gebäudetyp hat je Planet einen festen Platz: Der Plan
// hängt nur von der Planet-DNA und der Reihenfolge der Gebäudedefinitionen ab, nicht vom Ausbau.
import { settlementsFor, landHeight } from './settlements.js';

/** Abstand benachbarter Bauplätze (dazwischen liegen Häuserblöcke) und Radius eines Platzes (Planetenradius = 1). */
export const SPACING = 0.074;
export const SITE_SCALE = 0.0262;

// Wunschlage: Wasserwerk ans Wasser; Solar-, Agrar- und Werftflächen an den Rand
const PREFERS = { pump: { water: true }, solar: { outer: 2 }, farm: { outer: 2 }, shipyard: { outer: 2 } };
// Punkte im Platzradius, an denen der Untergrund geprüft wird
const PROBES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
const RINGS = 5;

const norm = (p) => { const l = Math.hypot(...p); return p.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

/** Rechtshändiges Bezugssystem am Punkt n der Einheitskugel: x nach Osten, y nach oben, z = x × y. */
export function frameAt(n) {
  const x = norm(Math.abs(n[1]) > 0.95 ? cross([1, 0, 0], n) : cross([0, 1, 0], n));
  return { x, y: n, z: cross(x, n) };
}

/**
 * @param {object} dna
 * @param {Array<{id: string, asset: string}>} buildings alle Gebäudetypen in Definitionsreihenfolge
 * @returns {Record<string, {p: number[], water: boolean}>} leer, wenn der Himmelskörper keine Oberfläche hat
 */
export function districtSites(dna, buildings) {
  const capital = settlementsFor(dna)[0];
  if (!capital || !buildings.length) return {};
  const c = capital.slice(0, 3), f = frameAt(c), sea = dna.visual?.sea_level ?? -1;
  const at = (u, v) => norm([0, 1, 2].map((i) => c[i] + f.x[i] * u + f.z[i] * v));
  const cells = [];
  for (let q = -RINGS; q <= RINGS; q++) for (let r = Math.max(-RINGS, -q - RINGS); r <= Math.min(RINGS, -q + RINGS); r++) {
    const u = (q + r / 2) * SPACING, v = r * SPACING * Math.sqrt(3) / 2;
    const wet = PROBES.filter(([a, b]) => landHeight(dna, at(u + a * SITE_SCALE, v + b * SITE_SCALE)) < sea).length;
    cells.push({ p: at(u, v), ring: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), d: Math.hypot(u, v) / SPACING, water: wet >= 2, shore: wet > 0, tie: q * 0.013 + r * 0.007 });
  }
  const out = {}, free = new Set(cells);
  const hq = buildings.find((b) => b.asset === 'hq') || buildings[0];
  for (const b of [hq, ...buildings.filter((x) => x !== hq)]) {
    const want = PREFERS[b.asset] || {};
    const ground = (s) => (want.water ? (s.shore ? 0 : 1.6) : (s.water ? 1.8 : (s.shore ? 0.5 : 0)));
    const cost = (s) => (b === hq ? s.d : s.d + s.tie + ground(s) + Math.max(0, (want.outer || 0) - s.ring) * 1.5);
    let best = null, bc = Infinity;
    for (const s of free) { const v = cost(s); if (v < bc) { bc = v; best = s; } }
    free.delete(best);
    out[b.id] = { p: best.p, water: best.water };
  }
  return out;
}

/**
 * Straßen zwischen den bebauten Plätzen: Jeder Platz wird mit dem nächstgelegenen bereits
 * angeschlossenen verbunden, beginnend am Verwaltungssitz (erster Eintrag von sites).
 * @returns {Record<string, string|null>} id → Elternplatz
 */
export function roadTree(sites, built) {
  const ids = Object.keys(sites).filter((id) => built.includes(id));
  if (!ids.length) return {};
  const root = ids[0], parent = { [root]: null };
  const dist = (a, b) => angle(sites[a].p, sites[b].p);
  for (const id of ids.slice(1).sort((a, b) => dist(a, root) - dist(b, root))) {
    parent[id] = Object.keys(parent).reduce((best, o) => (dist(o, id) < dist(best, id) - 1e-6 ? o : best), root);
  }
  return parent;
}
