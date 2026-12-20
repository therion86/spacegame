// Umland der Kolonie: Geländerelief, Vegetation bzw. Gestein und Wohnstadt (docs/GRAPHICS.md).
// Reine Geometrie ohne Three.js. Alles folgt aus der Planet-DNA, der Lage der Bauplätze und dem
// Entwicklungswert; gleiche Eingabe → gleiches Ergebnis. Längen in Planetenradien.
import { fbm, ridged, snoise, settlementsFor, habitatFor } from './settlements.js';
import { districtSites, frameAt, SITE_SCALE } from './colonyLayout.js';
import { hash01 } from './colonyKit.js';

/** Höchste Geländehöhe. */
export const MAX_RELIEF = 0.062;
const FLAT = SITE_SCALE * 1.4;   // ebener Streifen um die Bauplätze
const LIFT = 0.0003;             // über der glatten Kugel, unter den Straßen
const SPAN = Math.PI;            // das Polargitter reicht von der Hauptstadt bis zum Gegenpol

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Konvexe Hülle (Andrew) von Punkten [u, v], gegen den Uhrzeigersinn. */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length > 1) {
        const a = h[h.length - 2], b = h[h.length - 1];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}

/** Abstand eines Punktes zur Hülle, 0 im Inneren. */
function hullDistance(h, u, v) {
  let best = Infinity, inside = h.length > 2;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], ex = b[0] - a[0], ey = b[1] - a[1], px = u - a[0], py = v - a[1];
    if (ex * py - ey * px < 0) inside = false;
    const t = clamp01((px * ex + py * ey) / (ex * ex + ey * ey || 1));
    best = Math.min(best, Math.hypot(px - ex * t, py - ey * t));
  }
  return inside ? 0 : best;
}

/** Reichweite der Wohnstadt jenseits der Bauplätze je Entwicklungsanteil. */
const cityReach = (dev) => 0.02 + 0.2 * dev;

/** Gegründete Städte: Richtung p, Winkelradius der Bebauung, auf dem Meer gebaut. Die erste ist die Hauptstadt. */
export function townsOf(dna, dev) {
  return settlementsFor(dna).filter((s) => dev >= s[3])
    .map((s) => ({ p: s.slice(0, 3), radius: (0.03 + 0.19 * Math.min(1, (dev - s[3]) / 0.45)) * 0.7, sea: s[4] > 0.5 }));
}

/**
 * Gelände des ganzen Planeten als Polargitter um die Hauptstadt.
 * @param {object} dna
 * @param {Array<{id: string, asset: string}>} defs alle Gebäudetypen (legen die Bauplätze fest)
 * @param {{rings?: number, segments?: number, octaves?: number, dev?: number}} o dev: Entwicklungsanteil 0 … 1
 * @returns {null|object} null ohne feste Oberfläche
 */
export function buildTerrain(dna, defs, { rings = 200, segments = 400, octaves = 5, dev = 0 } = {}) {
  const list = Object.values(districtSites(dna, defs));
  if (!list.length) return null;
  const c = settlementsFor(dna)[0].slice(0, 3), f = frameAt(c), v = dna.visual || {};
  const off = (v.noise_offset || [0, 0, 0]).map((o) => o * 0.05);
  const sc = v.continent_scale ?? 1.4, rough = v.roughness ?? 0.5, sea = v.sea_level ?? -1, mountain = v.mountain ?? 0.5;
  const oct = Math.min(5, octaves), base = Math.max(sea, -0.45);
  const cratered = dna.type === 'barren' || dna.type === 'dwarf';
  const flat = (p) => { const d = dot(p, c); return [dot(p, f.x) / d, dot(p, f.z) / d]; };
  const area = hull(list.map((s) => flat(s.p)));
  const towns = townsOf(dna, dev).slice(1);
  const edge = (p) => (dot(p, c) > 0.3 ? hullDistance(area, ...flat(p)) : 9);   // Abstand zu den Bauplätzen

  /** Höhe über der Kugel, Höhe über dem Meeresspiegel und Stadtdichte an Richtung p. */
  function probe(p) {
    const qx = p[0] * sc + off[0], qy = p[1] * sc + off[1], qz = p[2] * sc + off[2];
    // Dieselbe Höhe wie im Oberflächen-Shader, damit Küsten und Farben zum Relief passen
    const n = fbm(qx, qy, qz, oct, rough);
    const h = n + ridged(qx * 1.9 + 7.3, qy * 1.9 + 7.3, qz * 1.9 + 7.3, 3) * mountain * 0.35 * ss(sea - 0.02, sea + 0.25, n);
    const above = h - sea;
    if (above <= 0) return { height: 0, above, city: 0 };
    const d = edge(p);
    let city = ss(cityReach(dev) + FLAT, FLAT, d);
    const region = ss(-0.3, 0.3, fbm(p[0] * 3.1 + off[1], p[1] * 3.1 + off[2], p[2] * 3.1 + off[0], 2, 0.5));
    const crest = ridged(p[0] * 7.5 + off[2], p[1] * 7.5 + off[0], p[2] * 7.5 + off[1], 4);
    let height = 0.012 * clamp01(h - base) + 0.0035 * (1 + snoise(p[0] * 15 + off[0], p[1] * 15, p[2] * 15))
      + 0.05 * ss(0.42, 1, crest) * (0.15 + 0.85 * region) * (0.45 + 0.75 * mountain);
    if (cratered) {
      // Krater an denselben Stellen wie im Shader: Wall außen, Mulde innen
      const k = snoise(p[0] * 7 + off[0], p[1] * 7 + off[1], p[2] * 7 + off[2]);
      height += (0.011 * ss(0.48, 0.6, k) - 0.02 * ss(0.62, 0.74, k)) * (v.craters ?? 0);
    }
    for (const { p: s, radius } of towns) {
      const far = Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]);
      if (far > radius + 0.12) continue;
      height *= 1 - 0.9 * ss(radius + 0.12, radius, far);
      city = Math.max(city, ss(radius, radius * 0.3, far) * 0.9);
    }
    // Ebene für Bauplätze, sanfte Strände
    height *= ss(FLAT, FLAT + 0.1, d) * ss(0, 0.07, above);
    return { height: Math.max(0, Math.min(MAX_RELIEF, height)), above, city };
  }

  const K = rings, M = segments, count = (K + 1) * M;
  // land: Höhe 0 … 1, Steigung, Stadtdichte je Eckpunkt (Attribut aLand des Shaders)
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), land = new Float32Array(count * 3);
  const height = new Float32Array(count), above = new Float32Array(count);
  for (let k = 0; k <= K; k++) {
    const r = SPAN * (k / K), cr = Math.cos(r), sr = Math.sin(r);
    for (let m = 0; m < M; m++) {
      const t = (m / M) * Math.PI * 2, ct = Math.cos(t) * sr, st = Math.sin(t) * sr, i = k * M + m;
      const p = [0, 1, 2].map((j) => c[j] * cr + f.x[j] * ct + f.z[j] * st);
      const q = probe(p);
      height[i] = q.height; above[i] = q.above; land[i * 3 + 2] = q.city;
      for (let j = 0; j < 3; j++) position[i * 3 + j] = p[j] * (1 + LIFT + q.height);
    }
  }
  // z = x × y: wachsender Winkel läuft von außen gesehen im Uhrzeigersinn
  const index = new Uint32Array(K * M * 6);
  for (let k = 0, o = 0; k < K; k++) for (let m = 0; m < M; m++) {
    const a = k * M + m, b = k * M + (m + 1) % M, d = a + M, e = b + M;
    for (const i of [a, b, d, b, e, d]) index[o++] = i;
  }
  // Glatte Normalen aus den Flächen
  const P = (i, j) => position[i * 3 + j];
  for (let o = 0; o < index.length; o += 3) {
    const a = index[o], b = index[o + 1], d = index[o + 2];
    const ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), wx = P(d, 0) - P(a, 0), wy = P(d, 1) - P(a, 1), wz = P(d, 2) - P(a, 2);
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (const i of [a, b, d]) { normal[i * 3] += nx; normal[i * 3 + 1] += ny; normal[i * 3 + 2] += nz; }
  }
  for (let i = 0; i < count; i++) {
    if (i < M || i >= K * M) for (let j = 0; j < 3; j++) normal[i * 3 + j] = i < M ? c[j] : -c[j];   // Pole des Gitters
    const l = Math.hypot(P(i, 0), P(i, 1), P(i, 2)), nl = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1;
    for (let j = 0; j < 3; j++) normal[i * 3 + j] /= nl;
    const cos = clamp01((normal[i * 3] * P(i, 0) + normal[i * 3 + 1] * P(i, 1) + normal[i * 3 + 2] * P(i, 2)) / l);
    land[i * 3] = height[i] / MAX_RELIEF;
    land[i * 3 + 1] = Math.min(3, Math.sqrt(1 - cos * cos) / Math.max(0.05, cos));
  }

  /** Höhe, Höhe über dem Meer, Stadtdichte und Normale an Richtung p (bilinear im Gitter). */
  function sample(p) {
    const r = Math.acos(Math.max(-1, Math.min(1, dot(p, c))));
    const kf = K * r / SPAN, k = Math.min(K - 1, Math.floor(kf)), a = kf - k;
    const mf = ((Math.atan2(dot(p, f.z), dot(p, f.x)) / (Math.PI * 2) + 1) % 1) * M, m = Math.floor(mf) % M, b = mf - Math.floor(mf);
    const i = [k * M + m, k * M + (m + 1) % M, (k + 1) * M + m, (k + 1) * M + (m + 1) % M];
    const w = [(1 - a) * (1 - b), (1 - a) * b, a * (1 - b), a * b];
    const mix = (arr, n = 1, o = 0) => i.reduce((s, x, j) => s + arr[x * n + o] * w[j], 0);
    const n = [mix(normal, 3, 0), mix(normal, 3, 1), mix(normal, 3, 2)], l = Math.hypot(...n);
    return { height: mix(height), above: mix(above), city: mix(land, 3, 2), normal: n.map((x) => x / l) };
  }
  return { center: c, frame: f, position, normal, land, index, sample, edge, dev };
}

// ------------------------------------------------------------ Bewuchs, Gestein, Häuser

/** Naturformen je Planetentyp: [Modell, Anteil]. Bäume nur bei erträglicher Temperatur und Luft. */
export function floraFor(dna) {
  const t = dna.temperature ?? 280, air = habitatFor(dna).domes < 0.5;
  switch (dna.type) {
    case 'terran': case 'ocean': case 'super_earth':
      if (!air || t < 235 || t > 335) return [['boulder', 1]];
      return t < 276 ? [['conifer', 0.9], ['boulder', 0.1]] : [['tree', 0.72], ['conifer', 0.22], ['boulder', 0.06]];
    case 'desert': return air && t < 345 ? [['cactus', 0.4], ['boulder', 0.6]] : [['boulder', 1]];
    case 'ice': return [['ice', 0.65], ['boulder', 0.35]];
    case 'volcanic': return [['basalt', 0.8], ['vent', 0.2]];
    case 'toxic': return [['fungus', 0.8], ['boulder', 0.2]];
    case 'crystal': return [['shard', 0.8], ['boulder', 0.2]];
    default: return [['boulder', 1]];
  }
}
const FOREST = new Set(['conifer', 'tree', 'fungus']);
const MODEL_SIZE = { tree: 0.0075, conifer: 0.008, cactus: 0.006, ice: 0.0085, basalt: 0.0085, vent: 0.011, fungus: 0.0085, shard: 0.009, boulder: 0.006 };
const HOUSE_STEP = 0.0088;   // Parzellenraster der Wohnstadt

const pickFrom = (table, x) => { for (const [k, w] of table) { if (x < w) return k; x -= w; } return table[0][0]; };

/**
 * Verteilt Wohnhäuser und Bewuchs bzw. Gestein auf dem Gelände.
 * @param {{nature?: number, townNature?: number, houses?: number, townHouses?: number, filled?: boolean}} o
 *   Höchstzahlen für die Hauptstadt und für jede weitere Stadt; filled: ohne Kolonieviertel, die Wohnstadt füllt auch die Bauplätze (fremde Planeten)
 * @returns {Record<string, {p: number[], n: number[], d: number[], count: number}>} je Modell:
 *   p Fußpunkt, n Geländenormale, d (Drehung, Größe, Höhenfaktor, Helligkeit)
 */
export function scatter(dna, terrain, { nature = 2000, townNature = 500, houses = 1300, townHouses = 320, filled = false } = {}) {
  const out = {}, seed = (dna.seed ?? 1) | 0, { center: c, frame: f, dev } = terrain;
  const habitat = habitatFor(dna), v = dna.visual || {}, iceLine = 1 - (v.ice_caps ?? 0) * 0.85;
  const R = (i, k) => hash01(seed + i * 37 + k * 100003);
  const put = (model, p, g, ...d) => {
    const o = out[model] ||= { p: [], n: [], d: [], count: 0 }, r = 1 + LIFT + g.height;
    o.p.push(p[0] * r, p[1] * r, p[2] * r); o.n.push(...g.normal); o.d.push(...d);
    o.count++;
  };
  const toward = (o, fr, u, w) => { const q = [0, 1, 2].map((j) => o[j] + fr.x[j] * u + fr.z[j] * w), l = Math.hypot(...q); return q.map((x) => x / l); };

  // --- Wohnstadt: Parzellen im Straßenraster, außen lockerer und niedriger
  const cell = (p) => p.map((x) => Math.round(x / HOUSE_STEP)).join();
  const grid = (town, o, fr, reach, density, marine, max) => {
    const n = Math.ceil(reach / HOUSE_STEP), plots = [];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      if (i % 4 === 0 || j % 5 === 0) continue;                       // Straßen zwischen den Blöcken
      const p = toward(o, fr, i * HOUSE_STEP, j * HOUSE_STEP), g = terrain.sample(p), m = density(p, g, Math.hypot(i, j) * HOUSE_STEP);
      const id = town * 1000003 + (i + 200) * 401 + j + 200;
      if (m <= 0 || R(id, 1) > 0.12 + 0.95 * m) continue;
      if ((g.above < 0.012) !== marine) continue;
      if ((g.height > MAX_RELIEF * 0.42 || dot(g.normal, p) < 0.94)) continue;   // nicht auf Gipfeln und Steilhängen
      if (Math.abs(p[1]) > iceLine && !habitat.iceWorld) continue;
      plots.push({ p, g, m, id, fr, rank: m + R(id, 5) * 0.5 });
    }
    return plots.sort((a, b) => b.rank - a.rank).slice(0, max);
  };
  const towns = townsOf(dna, dev);
  const plots = grid(0, c, f, 0.25 + cityReach(dev), (p, g) => (filled || terrain.edge(p) > SITE_SCALE * 1.25 ? g.city : 0), towns[0].sea, houses);
  towns.slice(1).forEach(({ p: o, radius, sea }, i) => {
    plots.push(...grid(i + 1, o, frameAt(o), radius, (p, g, d) => (terrain.edge(p) > SITE_SCALE * 1.25 ? ss(radius, radius * 0.15, d) * 0.85 : 0), sea, townHouses));
  });
  const taken = new Set();
  for (const { p, g, m, id, fr } of plots) {
    taken.add(cell(p));
    const tall = m * (0.3 + 0.7 * dev), x = R(id, 2);
    const model = habitat.domes ? (x < 0.75 ? 'habitat' : 'house') : (x < tall * 0.35 ? 'tower' : (x < 0.15 + tall * 0.9 ? 'block' : 'house'));
    const local = frameAt(p), yaw = Math.atan2(dot(fr.x, local.z), dot(fr.x, local.x));   // parallel zum Straßenraster des Ortes
    put(model, p, g, yaw + (R(id, 3) < 0.5 ? 0 : Math.PI / 2), SITE_SCALE * (0.85 + R(id, 4) * 0.35), 0.75 + R(id, 5) * 0.4 + tall * 0.4, 0.8 + R(id, 6) * 0.35);
  }

  // --- Natur: um jede Stadt, zu ihr hin dichter, Wald in Gruppen
  const flora = floraFor(dna), wooded = flora.some(([k]) => FOREST.has(k)), off = v.noise_offset || [0, 0, 0];
  const plant = (o, fr, reach, max, first) => {
   let placed = 0;
   for (let i = first; i < first + max * 6 && placed < max; i++) {
    const r = Math.tan(0.02 + reach * R(i, 11) ** 0.8), a = R(i, 12) * Math.PI * 2, p = toward(o, fr, r * Math.cos(a), r * Math.sin(a));
    const g = terrain.sample(p);
    if (g.above < 0.02 || (!filled && terrain.edge(p) < SITE_SCALE * 1.3) || taken.has(cell(p)) || R(i, 13) < g.city * 0.75) continue;
    const group = fbm(p[0] * 9 + off[1], p[1] * 9 + off[2], p[2] * 9 + off[0], 2, 0.5), high = g.height / MAX_RELIEF;
    let model = Math.abs(p[1]) > iceLine ? (R(i, 14) < 0.7 ? 'ice' : 'boulder') : pickFrom(flora, R(i, 14));
    if (FOREST.has(model)) {
      if (high > 0.55) model = 'boulder';                             // oberhalb der Baumgrenze
      else if (R(i, 15) > ss(-0.15, 0.25, group) + 0.05) continue;
      else if (model === 'tree' && high > 0.3) model = 'conifer';
    } else if (R(i, 15) > (wooded ? 0.5 : 0.25) + ss(-0.1, 0.4, group) * 0.5) continue;
    put(model, p, g, R(i, 17) * Math.PI * 2, MODEL_SIZE[model] * (0.6 + 0.75 * R(i, 16) ** 1.5), 0.8 + R(i, 18) * 0.5, 0.72 + R(i, 19) * 0.5);
    placed++;
   }
  };
  plant(c, f, 0.62, nature, 0);
  towns.slice(1).forEach(({ p, radius }, i) => plant(p, frameAt(p), radius + 0.2, townNature, (i + 1) * 1000003));
  return out;
}
