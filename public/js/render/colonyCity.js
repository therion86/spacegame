// Stadtplanung: Häuserblöcke, Straßennetz, Plattformen auf dem Wasser, Landstraßen und Verkehrswege
// (docs/GRAPHICS.md). Reine Geometrie ohne Three.js; alles folgt aus Planet-DNA, Entwicklungswert und
// den bebauten Plätzen des Kolonieviertels. Längen in Planetenradien.
import { habitatFor } from './settlements.js';
import { frameAt, SITE_SCALE as S } from './colonyLayout.js';
import { hash01, padHeight } from './colonyKit.js';
import { LIFT, MAX_RELIEF, ss, dot, townsOf, townLinks, plantNature } from './colonyTerrain.js';

const STEP = 0.0088;                 // Parzellenraster
const BLOCK_U = 4, BLOCK_V = 5;      // jede vierte bzw. fünfte Reihe ist Straße
const STREET = 0.0017, HIGHWAY = 0.0024;   // halbe Fahrbahnbreiten
const STREET_LIFT = 0.0005, HIGHWAY_LIFT = 0.0009;
const PAD = S * 1.08;                // Halbmesser der Werksplätze
const RIM_IN = PAD - 0.88 * S;       // so weit ragen Straßen auf den Platz, damit auch bei eckigen Plätzen keine Lücke bleibt
export const DECK = 0.1 * S;         // Höhe der Plattformdecks über dem Wasser
const DECK_R = 0.8 * S, DECK_GAP = 0.049, RING = 0.66 * S;   // Halbmesser, Abstand und Ringstraße der Plattformen
export const LANE_POINTS = 64;       // Stützpunkte je Verkehrsweg
const PAD_TOP = padHeight(true) * S * 1.25;   // Oberkante der Werksplattformen im Wasser (RISE in colonyDistrict.js)
const TOUCH = 0.0036;                // so nah kommen sich verbundene Fahrbahnen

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
 * @param {{nature?: number, townNature?: number, houses?: number, townHouses?: number, sites?: Array<{p: number[], water: boolean}>, siteRoads?: Array<[number[], number[]]>}} o
 *   Höchstzahlen; sites: bebaute Plätze des Kolonieviertels (bleiben frei), leer bei fremden Planeten; siteRoads: Werksstraßen zwischen ihnen
 * @returns {{items: Record<string, {p: number[], n: number[], d: number[], count: number}>,
 *   roads: Array<{left: number[][], right: number[][], path: number[][], lit: boolean, disc: boolean}>, lanes: Array<{points: number[][], loop: boolean, boat: boolean, length: number}>}}
 *   items je Modell: p Fußpunkt, n Geländenormale, d (Drehung, Größe, Höhenfaktor, Helligkeit)
 */
export function planCity(dna, terrain, { nature = 2000, townNature = 500, houses = 1300, townHouses = 320, sites: built = [], siteRoads = [] } = {}) {
  const sites = built.map((s) => s.p);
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
  const pave = (pts, half, height, lit = true, disc = false) => {
    const left = [], right = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = [0, 1, 2].map((j) => b[j] - a[j]);
      const s = norm([p[1] * t[2] - p[2] * t[1], p[2] * t[0] - p[0] * t[2], p[0] * t[1] - p[1] * t[0]]);
      for (const [out, e] of [[left, 1], [right, -1]]) {
        const q = norm([0, 1, 2].map((j) => p[j] + s[j] * half * e));
        out.push(q.map((x) => x * (1 + LIFT + Math.max(height(q, i), height(p, i)))));   // Kante nie unter der Mitte (Kuppen)
      }
    });
    roads.push({ left, right, path: pts, lit, disc });
  };
  /** Verkehrsweg aus Punkten im Raum, auf eine feste Punktzahl gleichen Abstands gebracht. */
  const route3 = (pts, boat = false, loop = false) => {
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + dist(pts[i], pts[i - 1]));
    const length = acc[acc.length - 1], points = [];
    for (let k = 0, i = 0; k < LANE_POINTS; k++) {
      const s = length * k / (LANE_POINTS - 1);
      while (i < pts.length - 2 && acc[i + 1] < s) i++;
      const f = Math.min(1, (s - acc[i]) / (acc[i + 1] - acc[i] || 1));
      points.push([0, 1, 2].map((j) => pts[i][j] * (1 - f) + pts[i + 1][j] * f));
    }
    lanes.push({ points, loop, boat, length });
  };
  /** Verkehrsweg entlang der Richtungen pts; height liefert die Höhe je Punkt. */
  const lane = (pts, height, boat = false, loop = false) => route3(pts.map((p, i) => p.map((x) => x * (1 + LIFT + height(p, i)))), boat, loop);
  /** Geglättete Höhen eines Weges: am Boden knapp darüber, über Wasser auf Brückenhöhe. */
  const level = (pts, lift) => {
    const rise = pts.map((p) => { const g = terrain.sample(p); return g.above < 0.006 ? Math.max(DECK + 0.0003, g.height + lift) : g.height + lift; });
    return rise.map((_, i) => Math.max(rise[i], [-3, -2, -1, 0, 1, 2, 3].reduce((s, k) => s + rise[Math.max(0, Math.min(rise.length - 1, i + k))], 0) / 7));
  };
  /** Punkt auf dem Rand des Werksplatzes zwischen p (außerhalb) und q (innerhalb). */
  const onto = (p, q) => {
    // Streift die Straße den Platz nur, knickt ihr Ende zur Platzmitte hin ab
    if (free(q, -RIM_IN)) { const s = sites.reduce((x, y) => (dist(y, q) < dist(x, q) ? y : x)); return cut(q, s, (x) => !free(x, -RIM_IN)); }
    return cut(p, q, (x) => !free(x, -RIM_IN));
  };
  /** Grenzpunkt zwischen a (außen) und b (innen). */
  const cut = (a, b, inside) => {
    for (let k = 0; k < 10; k++) { const m = norm([0, 1, 2].map((j) => a[j] + b[j])); if (inside(m)) b = m; else a = m; }
    return b;
  };
  const ground = (lift) => (p) => terrain.sample(p).height + lift;

  // --- Landstraßen zwischen den Städten; über Wasser als Brücke. Gebaut werden sie nach den Städten,
  //     damit sie genau dort enden, wo sie auf das Straßennetz treffen.
  const highways = [];
  for (const [a, b] of townLinks(dna, towns)) {
    const all = arc(towns[a].p, towns[b].p, Math.ceil(dist(towns[a].p, towns[b].p) / 0.003));
    let from = 0;
    all.forEach((p, i) => { if (!free(p, -RIM_IN)) from = i + 1; });
    const pts = all.slice(Math.max(0, from - 1));
    if (pts.length < 12) continue;
    highways.push({ pts, a, b, first: 0, last: pts.length - 1 });
    pts.forEach((p) => take(p, HIGHWAY + 0.004));
  }
  const tips = [];                     // Straßenenden, die einen Wendeplatz brauchen könnten
  const nearHighway = (p, r) => highways.some(({ pts }) => pts.some((q) => dist(p, q) < r));
  // Werksstraßen des Kolonieviertels: ebenfalls frei von Häusern
  const links = siteRoads.map(([a, b]) => arc(a, b, Math.ceil(dist(a, b) / 0.004)));
  const nearLink = (p, r) => links.some((pts) => pts.some((q) => dist(p, q) < r));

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
      if (!firm(p, g) || nearHighway(p, HIGHWAY + 0.0062) || nearLink(p, HIGHWAY + 0.0062) || (!own && taken(p))) continue;   // Nachbarstädte überlagern sich nicht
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

    // --- Wegenetz: Straßen um jeden bewohnten Block. Alles, was danach nicht zusammenhängt, verbindet connect().
    const height = ground(STREET_LIFT), N = n + 8, W = 2 * N + 1;
    const cellOf = (i, j) => (i + N) * W + j + N, cellPoint = (c) => toward(o, fr, (Math.floor(c / W) - N) * STEP, ((c % W) - N) * STEP);
    const near = (p) => { const k = dot(p, o), i = Math.round(dot(p, fr.x) / k / STEP), j = Math.round(dot(p, fr.z) / k / STEP); return k > 0.3 && Math.abs(i) <= N && Math.abs(j) <= N ? cellOf(i, j) : -1; };
    const memo = new Map(), look = (c) => { let e = memo.get(c); if (!e) { const p = cellPoint(c); memo.set(c, e = { p, g: terrain.sample(p) }); } return e; };
    const lived = (a, b) => blocks.has(`${a},${b}`), streets = new Set();
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const a = i / BLOCK_U, b = j / BLOCK_V, cross = i % BLOCK_U === 0, along = j % BLOCK_V === 0;
      if (!cross && !along) continue;
      const bs = along ? [b, b - 1] : [Math.floor(b)], as = cross ? [a, a - 1] : [Math.floor(a)];
      if (!as.some((x) => bs.some((y) => lived(x, y)))) continue;
      const { p, g } = look(cellOf(i, j));
      if (g.above > 0.006 && dot(g.normal, p) > 0.94 && free(p, -0.001) && !taken(p, true)) streets.add(cellOf(i, j));
    }
    const SIDES = [1, -1, W, -W];
    const beside = (c) => SIDES.filter((s) => streets.has(c + s));
    /** Werksplatz am Ende der Straße c: Randpunkt, an dem sie ihn erreicht. */
    const padEnd = (c, s) => { const p = look(c + s).p; return free(p, -0.001) ? null : onto(look(c).p, p); };
    const served = (c) => SIDES.some((s) => taken(look(c + s).p, true));
    const crosses = (c) => nearHighway(look(c).p, 0.0035) || nearLink(look(c).p, 0.0035);
    // Stummel ohne Anlieger zurückbauen
    const queue = [...streets];
    while (queue.length) {
      const c = queue.pop();
      if (!streets.has(c)) continue;
      const d = beside(c);
      if (d.length > 1 || served(c) || crosses(c) || (d.length === 1 && padEnd(c, -d[0]))) continue;
      streets.delete(c);
      queue.push(...d.map((s) => c + s));
    }

    // Zusammenhang: Gruppen verschmelzen, sobald ein Weg sie berührt
    const parent = new Map(), owner = new Map();
    const root = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    const node = (x) => { if (!parent.has(x)) parent.set(x, x); return x; };
    const join = (a, b) => { const x = root(node(a)), y = root(node(b)); if (x !== y) parent.set(x, y); };
    const claim = (c, id) => { if (c < 0) return; if (owner.has(c)) join(owner.get(c), id); else owner.set(c, node(id)); };
    if (own && sites.length) {
      for (let c = 0; c < W * W; c++) if (!free(look(c).p, -0.002)) claim(c, 'pads');
      links.forEach((pts) => pts.forEach((p) => claim(near(p), 'pads')));
    }
    const ours = highways.filter((h) => h.a === t || h.b === t);
    ours.forEach((h) => {
      const id = `h${highways.indexOf(h)}`;
      h.pts.forEach((p) => { if (dist(p, o) < reach + 0.02) claim(near(p), id); });
      if (own && sites.length) join(id, 'pads');
    });
    const ends = [];                                                // Straßenenden: Wendeplatz oder Werksplatz
    // Straße und Landstraße gelten nur als verbunden, wenn sie sich wirklich treffen, nicht schon in derselben Zelle
    for (const c of streets) {
      const legs = [look(c).p, ...beside(c).flatMap((s) => [0.25, 0.5].map((f) => norm(look(c).p.map((x, j) => x * (1 - f) + look(c + s).p[j] * f))))];
      const meets = (pts) => legs.some((p) => pts.some((q) => dist(p, q) < 0.0032));
      owner.set(c, node(c));
      ours.forEach((h) => { if (meets(h.pts)) join(c, `h${highways.indexOf(h)}`); });
      if (own && (links.some(meets) || !free(look(c).p, -0.0015))) join(c, 'pads');
    }
    for (const c of streets) {
      for (const s of SIDES) if (streets.has(c + s)) join(owner.get(c), owner.get(c + s));
      for (const s of SIDES) { const e = beside(c).includes(-s) && padEnd(c, s); if (e) { ends.push([look(c).p, e]); join(owner.get(c), 'pads'); } }
    }

    // --- Stadtteile auf dem Wasser: Plattformen im Wabenraster, durch Brücken verbunden
    const hex = [], byCell = new Map(), deckReach = own ? reach : Math.max(0.062, radius * 1.15), H = Math.ceil(deckReach / DECK_GAP) + 1;
    const rim = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * DECK_R * 1.05, Math.sin(i * Math.PI / 4) * DECK_R * 1.05]);
    for (let q = -H; q <= H; q++) for (let r = -H; r <= H; r++) {
      const p = toward(o, fr, (q + r / 2) * DECK_GAP, r * DECK_GAP * Math.sqrt(3) / 2), id = t * 1000003 + (q + 50) * 211 + r + 700000;
      const m = sea ? ss(deckReach, deckReach * 0.3, dist(p, o)) : density(p);
      if (!(sea && q === 0 && r === 0) && (m <= 0.05 || R(id, 1) > 0.35 + m)) continue;
      if (!free(p, DECK_R + 0.002) || nearHighway(p, DECK_R + HIGHWAY) || nearLink(p, DECK_R + HIGHWAY)) continue;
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
      for (let y = 0; y < 6; y++) {
        const other = byCell.get(`${c.q + DIRS[y][0]},${c.r + DIRS[y][1]}`);
        if (!other || y > 2) continue;
        const pts = arc(p, other.p, 24).filter((x) => dist(x, p) > RING * 0.97 && dist(x, other.p) > RING * 0.97), mid = pts[Math.floor(pts.length / 2)];
        pave(pts, STREET, () => DECK + 0.0003);
        (c.next ||= []).push(other); (other.next ||= []).push(c);
        join(`d${c.id}`, `d${other.id}`);
        put('pier', mid, { height: 0 }, yawTo(mid, other.p.map((x, k) => x - p[k])), S * 0.8);
        bridges.set(`${c.id},${other.id}`, pts); bridges.set(`${other.id},${c.id}`, [...pts].reverse());
      }
    }

    // --- Verbindungen: kürzester Weg von einer Gruppe zur nächsten, über Wasser als Brücke
    const deckAt = new Map();
    for (const c of hex) {
      node(`d${c.id}`);
      const u = near(c.p), k = Math.ceil(DECK_R / STEP);
      for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) { const x = u + i * W + j; if (u >= 0 && dist(look(x).p, c.p) < DECK_R) { claim(x, `d${c.id}`); deckAt.set(x, c); } }
    }
    const STEPS = [...SIDES, W + 1, W - 1, -W + 1, -W - 1];
    /** Dijkstra von den Zellen from zur nächsten fremden Gruppe; limit begrenzt die Kosten. */
    const route = (from, group, limit = Infinity) => {
      const cost = new Map(), back = new Map(), open = [];
      const push = (c, k) => { cost.set(c, k); let i = open.push([k, c]) - 1; while (i && open[(i - 1) >> 1][0] > open[i][0]) { const q = (i - 1) >> 1; [open[i], open[q]] = [open[q], open[i]]; i = q; } };
      const pop = () => {
        const top = open[0], tail = open.pop();
        if (open.length) { open[0] = tail; for (let i = 0; ;) { let m = i; for (const q of [2 * i + 1, 2 * i + 2]) if (q < open.length && open[q][0] < open[m][0]) m = q; if (m === i) break; [open[i], open[m]] = [open[m], open[i]]; i = m; } }
        return top;
      };
      from.forEach((c) => push(c, 0));
      while (open.length) {
        const [k, c] = pop();
        if (k > cost.get(c)) continue;
        if (k > limit) return null;
        if (owner.has(c) && root(owner.get(c)) !== group) { const path = [c]; while (back.has(path[path.length - 1])) path.push(back.get(path[path.length - 1])); return path.reverse(); }
        const u = Math.floor(c / W), v = c % W;
        for (const s of STEPS) {
          const x = c + s;
          if (u < 1 || v < 1 || u > W - 2 || v > W - 2) continue;
          const { p, g } = look(x), foreign = owner.has(x) && root(owner.get(x)) !== group;
          if (!foreign && (taken(p, true) || deckAt.has(x))) continue;
          const w = (Math.abs(s) === 1 || Math.abs(s) === W ? 1 : 1.42) * (g.above < 0.006 ? 1.5 : 1 + 60 * Math.max(0, 0.97 - dot(g.normal, p))), q = k + w;
          if (q < (cost.get(x) ?? Infinity)) { back.set(x, c); push(x, q); }
        }
      }
      return null;
    };
    const inner = (c) => { const d = deckAt.get(c); return d ? (p) => dist(p, d.p) < RING * 0.97 : (!free(look(c).p, -0.002) ? (p) => !free(p, -RIM_IN) : null); };
    const build = (path) => {
      let pts = path.map((c) => look(c).p);
      // Ecken runden, dann fein unterteilen
      for (let k = 0; k < 2 && pts.length > 2; k++) pts = [pts[0], ...pts.slice(0, -1).flatMap((p, i) => [0.25, 0.75].map((f) => norm([0, 1, 2].map((j) => p[j] * (1 - f) + pts[i + 1][j] * f)))), pts[pts.length - 1]];
      const split = (a, b) => { const n = Math.max(2, Math.ceil(dist(a, b) / 0.0015)); return Array.from({ length: n }, (_, k) => norm([0, 1, 2].map((j) => a[j] * (1 - (k + 1) / n) + b[j] * (k + 1) / n))); };
      pts = pts.flatMap((p, i) => (i ? split(pts[i - 1], p) : [p]));
      // Enden genau auf den Rand von Plattform oder Werksplatz bzw. auf die Landstraße setzen
      for (const c of [path[0], path[path.length - 1]]) {
        const hidden = inner(c), start = c === path[0];
        if (hidden) {
          const rest = start ? pts : [...pts].reverse(), k = rest.findIndex((p) => !hidden(p));
          if (k > 0) rest.splice(0, k, cut(rest[k], rest[k - 1], hidden));
          else if (k === 0) rest.unshift(deckAt.has(c) ? cut(rest[0], deckAt.get(c).p, hidden) : onto(rest[0], rest[0]));
          pts = start ? rest : rest.reverse();
        } else if (!streets.has(c)) {
          const p = look(c).p, to = [...ours.map((h) => h.pts), ...links].flat().reduce((x, y) => (dist(y, p) < dist(x, p) ? y : x), [9, 9, 9]);
          if (dist(to, p) > 0.0008 && dist(to, p) < STEP) { if (start) pts.unshift(to); else pts.push(to); }
        }
      }
      if (pts.length > 1) {
        const rise = level(pts, STREET_LIFT);
        pave(pts, STREET, (_, i) => rise[i]);
        pts.forEach((p, i) => { take(p, STREET + 0.004); if (i % 8 === 4 && terrain.sample(p).above < -0.004) put('pier', p, { height: 0 }, yawTo(p, pts[i].map((x, j) => x - pts[i - 1][j])), S * 0.8); });
      }
      path.forEach((c, i) => { if (i) join(owner.get(path[0]), owner.get(c) ?? owner.get(path[0])); claim(c, owner.get(path[0])); });
    };
    const groups = () => { const m = new Map(); for (const [c, id] of owner) { const r = root(id); if (!m.has(r)) m.set(r, []); m.get(r).push(c); } return m; };
    for (let guard = 0; guard < 400; guard++) {
      const m = groups();
      if (m.size < 2) break;
      const [group, cells] = [...m].reduce((a, b) => (b[1].length < a[1].length ? b : a)), path = route(cells, group);
      if (!path) { cells.forEach((c) => { owner.delete(c); streets.delete(c); }); continue; }   // rundum verbaut
      build(path);
    }
    // Weitere Übergänge, damit große Plattformstädte nicht an einer einzigen Brücke hängen
    if (!sea) hex.forEach((c, i) => {
      if (i % 3 || (c.next || []).length > 4) return;
      const keep = new Map(owner), mine = [...deckAt].filter(([, d]) => d === c).map(([x]) => x), saved = new Map(parent);
      const shore = new Map([...owner].filter(([x]) => !deckAt.has(x)));   // nur Land, Straßen und Werke als Ziel
      owner.clear(); for (const [x] of shore) owner.set(x, node('land')); parent.set('self', 'self');
      const path = route(mine, 'self', 9);
      owner.clear(); keep.forEach((v, x) => owner.set(x, v)); parent.clear(); saved.forEach((v, x) => parent.set(x, v));
      if (path) build(path);
    });

    // Straßenzüge bauen
    for (const step of [1, W]) for (const c of streets) {
      if (streets.has(c - step) || !streets.has(c + step)) continue;
      const run = [];
      for (let x = c; streets.has(x); x += step) run.push(look(x).p);
      const tip = (p) => ends.find(([q]) => q === p)?.[1], a = tip(run[0]), b = tip(run[run.length - 1]);
      if (a && dot(a.map((x, j) => x - run[0][j]), run[1].map((x, j) => x - run[0][j])) < 0) run.unshift(a);
      if (b && dot(b.map((x, j) => x - run[run.length - 1][j]), run[run.length - 2].map((x, j) => x - run[run.length - 1][j])) < 0) run.push(b);
      // Fein unterteilt, damit die Fahrbahn auch über Kuppen nicht unter das Gelände sinkt
      const fine = run.flatMap((p, i) => (i ? [1 / 3, 2 / 3, 1].map((f) => (f === 1 ? p : norm(p.map((x, j) => run[i - 1][j] * (1 - f) + x * f)))) : [p]));
      pave(fine, STREET, height);
      run.forEach((p) => take(p, STREET + 0.004));
    }
    for (const c of streets) {
      const { p } = look(c), d = beside(c);
      if (d.length < 2 && !ends.some(([q]) => q === p)) tips.push(p);
    }
    // Landstraßen enden am letzten Berührungspunkt mit dem Netz dieser Stadt
    ours.forEach((h) => {
      if (own && sites.length) return;
      const touch = h.pts.map((p, i) => (dist(p, o) < reach + 0.02 && roads.some((r) => r.path.some((q) => dist(p, q) < 0.0032)) ? i : -1)).filter((i) => i >= 0);
      if (!touch.length) return;
      if (h.b === t) h.last = Math.max(...touch); else h.first = Math.min(...touch);
    });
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

  for (const { pts: all, first, last } of highways) {
    const pts = all.slice(first, last + 1);
    if (pts.length < 4) continue;
    const rise = level(pts, HIGHWAY_LIFT);
    pave(pts, HIGHWAY, (_, i) => rise[i]);
    roads[roads.length - 1].highway = true;
    lane(pts, (_, i) => rise[i]);
    pts.forEach((p, i) => { if (i % 8 === 4 && terrain.sample(p).above < 0) put('pier', p, { height: 0 }, yawTo(p, pts[i].map((x, j) => x - pts[i - 1][j])), S); });
  }

  // Werksstraßen zwischen den bebauten Plätzen: über Wasser als Brücke, an Plattformen im Wasser auf Deckhöhe
  for (const pts0 of links) {
    const [a, b] = [pts0[0], pts0[pts0.length - 1]], wet = [a, b].map((s) => built.find((x) => x.p === s)?.water);
    const inner = (s) => (p) => dist(p, s) < PAD - RIM_IN;
    let pts = arc(a, b, Math.max(8, Math.ceil(dist(a, b) / 0.0015)));
    const k0 = pts.findIndex((p) => !inner(a)(p)), k1 = pts.length - 1 - [...pts].reverse().findIndex((p) => !inner(b)(p));
    if (k0 < 1 || k1 >= pts.length - 1 || k1 <= k0) continue;
    pts = [cut(pts[k0], pts[k0 - 1], inner(a)), ...pts.slice(k0, k1 + 1), cut(pts[k1], pts[k1 + 1], inner(b))];
    const rise = level(pts, STREET_LIFT), n = pts.length;
    rise.forEach((h, i) => {
      for (const [end, k] of [[0, i], [1, n - 1 - i]]) if (wet[end]) rise[i] = Math.max(rise[i], (PAD_TOP + 0.0002) * Math.max(0, 1 - k / 6));
    });
    pave(pts, HIGHWAY, (_, i) => rise[i]);
    pts.forEach((p, i) => { if (i % 8 === 4 && terrain.sample(p).above < 0) put('pier', p, { height: 0 }, yawTo(p, pts[i].map((x, j) => x - pts[i - 1][j])), S * 0.8); });
  }

  // Wendeplätze an Straßenenden, die auf keinen anderen Weg und keinen Werksplatz treffen
  const turning = tips.filter((p) => {
    const met = roads.filter((r) => r.path.some((q) => dist(p, q) < 0.0034)).length;
    return met === 1 && !nearLink(p, 0.0034) && free(p, 0.9 * S - PAD);
  });
  for (const p of turning) {
    const f = frameAt(p), ring = Array.from({ length: 13 }, (_, i) => toward(p, f, Math.cos(i * Math.PI / 6) * 0.0018, Math.sin(i * Math.PI / 6) * 0.0018));
    pave(ring, 0.0018, ground(STREET_LIFT), false, true);
  }

  // --- Stadtverkehr: Fahrten durch das zusammenhängende Netz, an Kreuzungen wird abgebogen.
  //     Die Punkte sind die Fahrbahnmitten, Fahrzeuge folgen also genau der gebauten Höhe.
  const net = roads.filter((r) => !r.disc && !r.highway).map((r) => r.left.map((l, i) => l.map((x, j) => (x + r.right[i][j]) / 2)));
  const G = 0.004, grid = new Map(), gk = (p) => p.map((x) => Math.floor(x / G));
  net.forEach((m, r) => m.forEach((p, i) => { const k = gk(p).join(); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([r, i]); }));
  const junction = (r, i) => {
    const p = net[r][i], [x, y, z] = gk(p), out = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const [s, j] of grid.get(`${x + a},${y + b},${z + c}`) || []) if (s !== r && dist(p, net[s][j]) < TOUCH) out.push([s, j]);
    }
    return out;
  };
  const sizes = net.map((m) => m.reduce((a, p, i) => a + (i ? dist(p, m[i - 1]) : 0), 0)), total = sizes.reduce((a, b) => a + b, 0);
  for (let w = 0, count = Math.min(360, Math.ceil(total / 0.07)); w < count; w++) {
    let k = 0;
    const rr = () => R(w + 900001, 200 + k++);
    let pick = rr() * total, r = 0;
    while (r < net.length - 1 && pick > sizes[r]) pick -= sizes[r++];
    let i = Math.floor(rr() * net[r].length), dir = rr() < 0.5 ? 1 : -1, prev = -1, len = 0;
    const pts = [net[r][i]], target = 0.08 + rr() * 0.14;
    for (let guard = 0; guard < 3000 && len < target; guard++) {
      const end = i + dir < 0 || i + dir >= net[r].length, options = junction(r, i).filter(([s]) => s !== prev && s !== r);
      if (options.length && (end || rr() < 0.3)) {
        const [s, t] = options[Math.floor(rr() * options.length)], n = net[s].length;
        prev = r; r = s; i = t;
        dir = t === 0 ? 1 : (t === n - 1 ? -1 : (rr() < 0.5 ? 1 : -1));
      } else if (end) break;
      else { i += dir; prev = -1; }
      len += dist(net[r][i], pts[pts.length - 1]);
      pts.push(net[r][i]);
    }
    if (len > 0.015 && pts.length > 3) route3(pts);
  }

  plantNature(dna, terrain, { nature, townNature, towns, blocked: (p) => taken(p) || !free(p, 0.003) }, put);
  return { items, roads, lanes, center };
}
