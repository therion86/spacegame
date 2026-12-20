// Stadtplanung: Häuserblöcke, Straßennetz, Plattformen auf dem Wasser, Landstraßen und Verkehrswege
// (docs/GRAPHICS.md). Reine Geometrie ohne Three.js; alles folgt aus Planet-DNA, Entwicklungswert und
// den bebauten Plätzen des Kolonieviertels. Längen in Planetenradien.
import { habitatFor } from './settlements.js';
import { frameAt, SITE_SCALE as S } from './colonyLayout.js';
import { hash01 } from './colonyKit.js';
import { LIFT, MAX_RELIEF, ss, dot, townsOf, townLinks, plantNature } from './colonyTerrain.js';

const STEP = 0.0088;                 // Parzellenraster
const BLOCK_U = 4, BLOCK_V = 5;      // jede vierte bzw. fünfte Reihe ist Straße
const STREET = 0.0017, HIGHWAY = 0.0024;   // halbe Fahrbahnbreiten
const STREET_LIFT = 0.0005, HIGHWAY_LIFT = 0.0009;
const PAD = S * 1.08;                // Halbmesser der Werksplätze
export const DECK = 0.1 * S;         // Höhe der Plattformdecks über dem Wasser
const DECK_R = 0.8 * S, DECK_GAP = 0.049, RING = 0.66 * S;   // Halbmesser, Abstand und Ringstraße der Plattformen
export const LANE_POINTS = 64;       // Stützpunkte je Verkehrsweg

const norm = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l); };
const toward = (o, fr, u, w) => norm([0, 1, 2].map((j) => o[j] + fr.x[j] * u + fr.z[j] * w));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const arc = (a, b, n) => {
  const w = Math.acos(Math.max(-1, Math.min(1, dot(a, b)))), k = Math.sin(w) || 1;
  return Array.from({ length: n + 1 }, (_, i) => norm([0, 1, 2].map((j) => (a[j] * Math.sin((1 - i / n) * w) + b[j] * Math.sin((i / n) * w)) / k)));
};

/** Sonderbauten, mit denen sich eine Stadt auf ihre Umgebung einstellt. */
export function amenityFor(dna) {
  const h = habitatFor(dna), t = dna.temperature ?? 280;
  if (dna.type === 'toxic' || dna.type === 'volcanic') return 'filter';
  if (h.iceWorld || t < 250) return 'greenhouse';
  if (h.arid || dna.type === 'barren' || dna.type === 'dwarf') return 'solar';
  return h.domes ? 'greenhouse' : 'park';
}

/**
 * Plant alle gegründeten Städte samt Natur.
 * @param {object} dna
 * @param {object} terrain Ergebnis von buildTerrain
 * @param {{nature?: number, townNature?: number, houses?: number, townHouses?: number, sites?: number[][]}} o
 *   Höchstzahlen; sites: bebaute Plätze des Kolonieviertels (bleiben frei), leer bei fremden Planeten
 * @returns {{items: Record<string, {p: number[], n: number[], d: number[], count: number}>,
 *   roads: Array<{left: number[][], right: number[][], lit: boolean}>, lanes: Array<{points: number[][], loop: boolean, boat: boolean, length: number}>}}
 *   items je Modell: p Fußpunkt, n Geländenormale, d (Drehung, Größe, Höhenfaktor, Helligkeit)
 */
export function planCity(dna, terrain, { nature = 2000, townNature = 500, houses = 1300, townHouses = 320, sites = [] } = {}) {
  const items = {}, roads = [], lanes = [], { dev, center } = terrain;
  const seed = (dna.seed ?? 1) | 0, habitat = habitatFor(dna), iceLine = 1 - (dna.visual?.ice_caps ?? 0) * 0.85;
  const amenity = amenityFor(dna), towns = townsOf(dna, dev);
  const R = (i, k) => hash01(seed + i * 37 + k * 100003);
  const lava = (dna.visual?.lava ?? 0) > 0;      // Senken voller Lava: keine Häfen, Boote und Algen
  const free = (p, r) => sites.every((s) => dist(p, s) > PAD + r);

  // Belegte Punkte, damit kein Baum im Haus oder auf der Straße steht
  const used = new Map(), key = (p) => p.map((x) => Math.floor(x / STEP));
  const take = (p, r, home = false) => { const k = key(p).join(); if (!used.has(k)) used.set(k, []); used.get(k).push([p, r, home]); };
  const taken = (p, homes = false) => {
    const [x, y, z] = key(p);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const [q, r, home] of used.get(`${x + a},${y + b},${z + c}`) || []) if ((home || !homes) && dist(p, q) < r) return true;
    }
    return false;
  };
  const put = (model, p, g, yaw, size, tall = 1, shade = 1) => {
    const o = items[model] ||= { p: [], n: [], d: [], count: 0 }, r = 1 + LIFT + g.height;
    o.p.push(p[0] * r, p[1] * r, p[2] * r); o.n.push(...(g.normal || p)); o.d.push(yaw, size, tall, shade);
    o.count++;
  };
  /** Drehung eines Modells, dessen x-Achse in Richtung v zeigen soll. */
  const yawTo = (p, v) => { const f = frameAt(p); return Math.atan2(dot(v, f.z), dot(v, f.x)); };
  /** Fahrbahn entlang der Richtungen pts; height liefert die Höhe je Punkt. */
  const pave = (pts, half, height, lit = true) => {
    const left = [], right = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = [0, 1, 2].map((j) => b[j] - a[j]);
      const s = norm([p[1] * t[2] - p[2] * t[1], p[2] * t[0] - p[0] * t[2], p[0] * t[1] - p[1] * t[0]]);
      for (const [out, e] of [[left, 1], [right, -1]]) {
        const q = norm([0, 1, 2].map((j) => p[j] + s[j] * half * e));
        out.push(q.map((x) => x * (1 + LIFT + height(q, i))));
      }
    });
    roads.push({ left, right, lit });
  };
  const lane = (pts, height, boat = false, loop = false) => {
    // Auf eine feste Punktzahl gleichen Abstands bringen
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + dist(pts[i], pts[i - 1]));
    const length = acc[acc.length - 1], points = [];
    for (let k = 0, i = 0; k < LANE_POINTS; k++) {
      const s = length * k / (LANE_POINTS - 1);
      while (i < pts.length - 2 && acc[i + 1] < s) i++;
      const f = Math.min(1, (s - acc[i]) / (acc[i + 1] - acc[i] || 1)), p = norm([0, 1, 2].map((j) => pts[i][j] * (1 - f) + pts[i + 1][j] * f));
      points.push(p.map((x) => x * (1 + LIFT + height(p))));
    }
    lanes.push({ points, loop, boat, length });
  };
  const ground = (lift) => (p) => terrain.sample(p).height + lift;

  // --- Landstraßen zwischen den Städten; über Wasser als Brücke
  const highways = [];
  for (const [a, b] of townLinks(dna, towns)) {
    const all = arc(towns[a].p, towns[b].p, Math.ceil(dist(towns[a].p, towns[b].p) / 0.006));
    let from = 0;
    all.forEach((p, i) => { if (!free(p, 0)) from = i + 1; });
    const pts = all.slice(from);
    if (pts.length < 6) continue;
    const rise = pts.map((p) => { const g = terrain.sample(p); return g.above < 0.004 ? Math.max(DECK, g.height + HIGHWAY_LIFT) : g.height + HIGHWAY_LIFT; });
    const smooth = rise.map((_, i) => Math.max(rise[i], [-3, -2, -1, 0, 1, 2, 3].reduce((s, k) => s + rise[Math.max(0, Math.min(rise.length - 1, i + k))], 0) / 7));
    pave(pts, HIGHWAY, (_, i) => smooth[i]);
    const index = (p) => { let best = 0, bd = 9; pts.forEach((q, i) => { const d = dist(p, q); if (d < bd) { bd = d; best = i; } }); return smooth[best]; };
    lane(pts, index);
    pts.forEach((p, i) => {
      take(p, HIGHWAY + 0.004);
      if (i % 4 === 2 && terrain.sample(p).above < 0) put('pier', p, { height: 0 }, yawTo(p, pts[i - 1].map((x, j) => pts[i][j] - x)), S);
    });
    highways.push(pts);
  }
  const nearHighway = (p) => highways.some((pts) => pts.some((q) => dist(p, q) < HIGHWAY + 0.0062));

  towns.forEach(({ p: o, radius, sea }, t) => {
    const fr = frameAt(o), own = t === 0, R1 = 0.06 + 0.12 * dev, R2 = own ? 0.1 + 0.26 * dev : Math.max(0.036, radius), max = own ? houses : townHouses;
    const reach = R2 + (own && sites.length ? 0.16 : 0);
    // Dichte: Innenstadt, dazu Wohnviertel rund um jedes Werk
    const density = (p) => {
      let m = ss(R2, R2 * 0.25, dist(p, o)) * (own ? 0.95 : 0.85);
      if (own) for (const s of sites) m = Math.max(m, ss(PAD + R1, PAD + R1 * 0.25, dist(p, s)) * (0.6 + 0.35 * dev));
      return m;
    };
    const tower = (m) => m * (0.3 + 0.7 * dev);

    // --- Häuserblöcke an Land
    const n = Math.ceil(reach / STEP), plots = [], blocks = new Map();
    const firm = (p, g) => g.above >= 0.012 && g.height < MAX_RELIEF * 0.42 && dot(g.normal, p) > 0.94 && (Math.abs(p[1]) < iceLine || habitat.iceWorld);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      if (i % BLOCK_U === 0 || j % BLOCK_V === 0) continue;
      const p = toward(o, fr, i * STEP, j * STEP), m = density(p), id = t * 1000003 + (i + 200) * 401 + j + 200;
      if (m <= 0 || R(id, 1) > 0.15 + 0.95 * m || !free(p, 0.0045)) continue;
      const g = terrain.sample(p);
      if (!firm(p, g) || nearHighway(p) || (!own && taken(p))) continue;   // Nachbarstädte überlagern sich nicht
      plots.push({ p, g, m, id, block: `${Math.floor(i / BLOCK_U)},${Math.floor(j / BLOCK_V)}`, rank: m + R(id, 5) * 0.5 });
    }
    for (const { p, g, m, id, block } of plots.sort((a, b) => b.rank - a.rank).slice(0, max)) {
      blocks.set(block, (blocks.get(block) || 0) + 1);
      take(p, 0.0062, true);
      const x = R(id, 2), tall = tower(m), yaw = yawTo(p, fr.x) + (R(id, 3) < 0.5 ? 0 : Math.PI / 2), shade = 0.8 + R(id, 6) * 0.35;
      if (R(id, 7) < 0.1) {
        if (amenity !== 'park') { put(amenity, p, g, yaw, S, 1, shade); continue; }
        for (const [a, b] of [[0.002, 0.0016], [-0.0022, -0.001], [0.0004, -0.0026]]) put('tree', toward(p, frameAt(p), a, b), g, x * 6, 0.0042, 1, shade);
        continue;
      }
      const model = habitat.domes ? (x < 0.75 ? 'habitat' : 'house') : (x < tall * 0.35 ? 'tower' : (x < 0.15 + tall * 0.9 ? 'block' : 'house'));
      put(model, p, g, yaw, S * (0.85 + R(id, 4) * 0.3), 0.75 + R(id, 5) * 0.4 + tall * 0.4, shade);
    }

    // --- Straßen um jeden bewohnten Block, in zusammenhängenden Zügen
    const height = ground(STREET_LIFT);
    const lived = (a, b) => blocks.has(`${a},${b}`);
    const street = (along, line) => {
      const at = (k) => (along ? toward(o, fr, line * STEP, k * STEP) : toward(o, fr, k * STEP, line * STEP));
      let run = [];
      const flush = () => {
        if (run.length > 2) {
          pave(run, STREET, height);
          if (run.length > 6) lane(run, height);
          run.forEach((p) => take(p, STREET + 0.004));
        }
        run = [];
      };
      const size = along ? BLOCK_V : BLOCK_U, side = line / (along ? BLOCK_U : BLOCK_V);
      for (let k = -n; k <= n; k++) {
        const b = [Math.floor(k / size), Math.floor((k - 1) / size)];   // an Kreuzungen beide Nachbarn
        const needed = b.some((c) => (along ? lived(side, c) || lived(side - 1, c) : lived(c, side) || lived(c, side - 1)));
        const p = needed ? at(k) : null, g = p && terrain.sample(p);
        if (p && g.above > 0.006 && dot(g.normal, p) > 0.965 && free(p, -0.002) && !taken(p, true)) run.push(p); else flush();
      }
      flush();
    };
    for (let i = -Math.floor(n / BLOCK_U); i <= n / BLOCK_U; i++) street(true, i * BLOCK_U);
    for (let j = -Math.floor(n / BLOCK_V); j <= n / BLOCK_V; j++) street(false, j * BLOCK_V);

    // --- Stadtteile auf dem Wasser: Plattformen im Wabenraster, durch Brücken verbunden
    const hex = [], byCell = new Map(), deckReach = own ? reach : Math.max(0.062, radius * 1.15), H = Math.ceil(deckReach / DECK_GAP) + 1;
    const rim = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * DECK_R * 1.05, Math.sin(i * Math.PI / 4) * DECK_R * 1.05]);
    for (let q = -H; q <= H; q++) for (let r = -H; r <= H; r++) {
      const p = toward(o, fr, (q + r / 2) * DECK_GAP, r * DECK_GAP * Math.sqrt(3) / 2), id = t * 1000003 + (q + 50) * 211 + r + 700000;
      const m = sea ? ss(deckReach, deckReach * 0.3, dist(p, o)) : density(p);
      if (!(sea && q === 0 && r === 0) && (m <= 0.05 || R(id, 1) > 0.35 + m)) continue;
      if (!free(p, DECK_R + 0.002) || highways.some((pts) => pts.slice(0, -2).some((h) => dist(p, h) < DECK_R + HIGHWAY))) continue;
      const f = frameAt(p);
      if ([[0, 0], ...rim].some(([a, b]) => terrain.sample(toward(p, f, a, b)).above > -0.004)) continue;
      hex.push({ q, r, p, f, m, id });
    }
    hex.sort((a, b) => b.m - a.m || a.id - b.id);
    hex.splice(Math.ceil(max / 10));
    hex.forEach((c) => byCell.set(`${c.q},${c.r}`, c));
    // Keine einzelnen Plattformen ohne Nachbarn oder Ufer in Reichweite
    const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
    const linked = (c) => DIRS.some(([dq, dr]) => byCell.has(`${c.q + dq},${c.r + dr}`) || [0.6, 0.9].some((s) => {
      const x = toward(c.p, c.f, (dq + dr / 2) * DECK_GAP * s, dr * DECK_GAP * Math.sqrt(3) / 2 * s);
      return terrain.sample(x).above > 0.008 || !free(x, 0);
    }));
    if (!sea) for (const c of hex.filter((x) => !linked(x))) { hex.splice(hex.indexOf(c), 1); byCell.delete(`${c.q},${c.r}`); }
    const onDeck = { height: DECK };
    const bridges = new Map();
    for (const c of hex) {
      const { p, f, m, id } = c, tall = tower(m), kind = R(id, 2), turn = R(id, 3) * Math.PI;
      put('deck', p, { height: 0 }, 0, S);
      take(p, DECK_R);
      // Ringstraße am Rand des Decks
      const circle = Array.from({ length: 25 }, (_, i) => toward(p, f, Math.cos(i * Math.PI / 12) * RING, Math.sin(i * Math.PI / 12) * RING));
      pave(circle, STREET * 0.8, () => DECK + 0.0002, false);
      const slot = (i, k, rad) => { const a = turn + (i / k) * Math.PI * 2; return [toward(p, f, Math.cos(a) * rad, Math.sin(a) * rad), a]; };
      const use = c.q === 0 && c.r === 0 ? 'homes' : (kind < 0.62 ? 'homes' : (kind < 0.76 ? 'garden' : (kind < 0.88 && !lava ? 'harbour' : 'wind')));
      if (use === 'homes') {
        put(tall > 0.22 && !habitat.domes ? 'spire' : 'pod', p, onDeck, turn, S * 1.15, 0.8 + tall * 0.9, 1);
        for (let i = 0; i < 6; i++) {
          if (R(id, 20 + i) > 0.55 + m * 0.5) continue;
          const [s, a] = slot(i, 6, 0.4 * S);
          put(R(id, 30 + i) < tall * 0.8 && !habitat.domes ? 'spire' : 'pod', s, onDeck, a, S * (0.62 + R(id, 40 + i) * 0.16), 0.7 + R(id, 50 + i) * 0.5, 0.85 + R(id, 60 + i) * 0.25);
        }
      } else if (use === 'garden') {
        put('greenhouse', p, onDeck, turn, S * 1.25);
        for (let i = 0; i < 5; i++) put(i % 2 ? 'greenhouse' : 'pod', slot(i, 5, 0.42 * S)[0], onDeck, turn, S * 0.66);
      } else if (use === 'harbour') {
        put('dock', p, onDeck, turn, S);
        for (let i = 0; i < 3; i++) { const [s, a] = slot(i, 3, 0.98 * S); put('ferry', s, { height: 0 }, yawTo(s, f.x) + a + Math.PI / 2, 0.0062, 1, 1); }
      } else for (let i = 0; i < 3; i++) put('turbine', slot(i, 3, 0.34 * S)[0], onDeck, turn, S, 0.9 + R(id, 70 + i) * 0.3);

      // Brücken zu den Nachbarn
      for (const [dq, dr] of DIRS) {
        const other = byCell.get(`${c.q + dq},${c.r + dr}`);
        const v = [(dq + dr / 2) * DECK_GAP, dr * DECK_GAP * Math.sqrt(3) / 2], l = Math.hypot(...v);
        if (other && (dq > 0 || (dq === 0 && dr > 0) || (dq === -1 && dr === 1))) {
          const whole = arc(p, other.p, 12), pts = whole.filter((x) => dist(x, p) > RING && dist(x, other.p) > RING);
          pave(pts, STREET, () => DECK + 0.0003);
          (c.next ||= []).push(other); (other.next ||= []).push(c);
          put('pier', whole[6], { height: 0 }, yawTo(whole[6], other.p.map((x, k) => x - p[k])), S * 0.8);
          bridges.set(`${c.id},${other.id}`, pts); bridges.set(`${other.id},${c.id}`, [...pts].reverse());
        } else if (!other) {
          // Uferbrücke, wenn in dieser Richtung bald Land kommt
          const pts = [];
          let shore = null;
          for (let k = 0; k <= 9 && !shore; k++) {
            const x = toward(p, f, v[0] / l * (RING + k * 0.005), v[1] / l * (RING + k * 0.005)), g = terrain.sample(x);
            if (!free(x, -0.001) || taken(x, true)) { shore = x; break; }
            pts.push(x);
            if (g.above > 0.008) shore = x;
          }
          if (shore && pts.length > 2) {
            pave(pts, STREET, (x, i) => Math.max(terrain.sample(x).height + STREET_LIFT, DECK * Math.min(1, (pts.length - 1 - i) / 3) + 0.0003));
            pts.forEach((x) => take(x, STREET + 0.004));
          }
        }
      }
    }
    // Rundfahrten über mehrere Plattformen: Brücke, Ringstraße, nächste Brücke …
    hex.forEach((start) => {
      let a = start, prev = null;
      const pts = [];
      for (let k = 0; k < 5 && a?.next; k++) {
        const options = a.next.filter((x) => x !== prev), to = options[Math.floor(R(start.id, 80 + k) * options.length)];
        if (!to) break;
        const b = bridges.get(`${a.id},${to.id}`);
        if (pts.length) {
          const ang = (x) => Math.atan2(dot(x, a.f.z), dot(x, a.f.x)), a0 = ang(pts[pts.length - 1]);
          let da = ang(b[0]) - a0;
          if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
          for (let i = 1; i < 8; i++) pts.push(toward(a.p, a.f, Math.cos(a0 + da * i / 8) * RING, Math.sin(a0 + da * i / 8) * RING));
        }
        pts.push(...b);
        prev = a; a = to;
      }
      if (pts.length > 3) lane(pts, () => DECK + 0.0004);
    });

    // --- Boote, Algenfarmen
    if (hex.length && !lava) {
      const wet = (p) => terrain.sample(p).above < -0.006;
      const far = Math.max(...hex.map((c) => dist(c.p, o))) + DECK_R + 0.012;
      for (const rad of [far, far + 0.03]) {
        const ring = Array.from({ length: 49 }, (_, i) => toward(o, fr, Math.cos(i * Math.PI / 24) * rad, Math.sin(i * Math.PI / 24) * rad));
        if (ring.every((p) => wet(p) && free(p, 0.004))) lane(ring, () => 0, true, true);
      }
      for (const other of towns) {
        if (other.p === o || dot(other.p, o) < 0.3) continue;
        const route = arc(o, other.p, 80).filter((p) => dist(p, o) > far && dist(p, other.p) > (other.sea ? other.radius + 0.06 : 0.01));
        while (route.length && !wet(route[route.length - 1])) route.pop();     // bis vor die Küste
        if (route.length > 12 && route.every(wet)) lane(route, () => 0, true);
      }
      for (let i = 0; i < hex.length * 2; i++) {
        const a = R(t * 977 + i, 90) * Math.PI * 2, rad = far * (0.5 + 0.75 * R(t * 977 + i, 91)), p = toward(o, fr, Math.cos(a) * rad, Math.sin(a) * rad);
        if (hex.some((c) => dist(c.p, p) < DECK_R + 0.014) || taken(p) || !free(p, 0.012) || [[0.008, 0], [-0.008, 0], [0, 0.008], [0, -0.008]].some(([x, y]) => !wet(toward(p, frameAt(p), x, y)))) continue;
        put('algae', p, { height: 0 }, a, S);
        take(p, 0.016);
      }
    }
  });

  plantNature(dna, terrain, { nature, townNature, towns, blocked: (p) => taken(p) || !free(p, 0.003) }, put);
  return { items, roads, lanes, center };
}
