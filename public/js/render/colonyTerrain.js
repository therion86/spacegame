// Umland der Kolonie: Geländerelief und Vegetation bzw. Gestein; die Städte plant colonyCity.js (docs/GRAPHICS.md).
// Reine Geometrie ohne Three.js. Alles folgt aus der Planet-DNA, der Lage der Bauplätze und dem
// Entwicklungswert; gleiche Eingabe → gleiches Ergebnis. Längen in Planetenradien.
import { fbm, ridged, snoise, settlementsFor, habitatFor, landHeight } from './settlements.js';
import { districtSites, frameAt, SITE_SCALE } from './colonyLayout.js';
import { hash01 } from './colonyKit.js';

/** Höchste Geländehöhe. */
export const MAX_RELIEF = 0.062;
const FLAT = SITE_SCALE * 1.4;   // ebener Streifen um die Bauplätze
export const LIFT = 0.0003;             // über der glatten Kugel, unter den Straßen
const SPAN = Math.PI;            // das Polargitter reicht von der Hauptstadt bis zum Gegenpol

const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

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
 * Landstraßen: kürzestes Netz zwischen den gegründeten Städten, sofern die Strecke überwiegend über Land führt.
 * @returns {Array<[number, number]>} Paare von Indizes in towns; die nähere Stadt am Netz zuerst
 */
export function townLinks(dna, towns) {
  const sea = dna.visual?.sea_level ?? -1, joined = [0], out = [];
  const gap = (a, b) => Math.hypot(...towns[a].p.map((x, j) => x - towns[b].p[j]));
  const rest = towns.map((_, i) => i).slice(1);
  while (rest.length) {
    let best = null, bd = Infinity;
    for (const a of joined) for (const b of rest) if (gap(a, b) < bd) { bd = gap(a, b); best = [a, b]; }
    const [a, b] = best;
    rest.splice(rest.indexOf(b), 1); joined.push(b);
    let dry = 0;
    for (let i = 0; i <= 24; i++) {
      const q = towns[a].p.map((x, j) => x * (1 - i / 24) + towns[b].p[j] * i / 24), l = Math.hypot(...q);
      if (landHeight(dna, q.map((x) => x / l)) > sea) dry++;
    }
    if (bd < 1.5 && dry >= 15 && !towns[b].sea) out.push(best);
  }
  return out;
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
  const all = townsOf(dna, dev), towns = all.slice(1);
  // Trassen der Landstraßen: Abstand eines Punktes zum Großkreisbogen
  const routes = townLinks(dna, all).map(([a, b]) => {
    const p = all[a].p, q = all[b].p, n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n);
    return { n: n.map((x) => x / l), m: p.map((x, j) => (x + q[j]) / Math.hypot(...p.map((y, k) => y + q[k]))), reach: Math.cos(Math.acos(Math.min(1, dot(p, q))) / 2 + 0.03) };
  });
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
    let city = ss(cityReach(dev) + FLAT, FLAT, d) * (0.3 + 0.4 * dev);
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
      city = Math.max(city, ss(radius, radius * 0.3, far) * 0.6);
    }
    for (const { n: axis, m, reach } of routes) if (dot(p, m) > reach) height *= 1 - 0.9 * ss(0.055, 0.014, Math.abs(dot(p, axis)));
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

// ------------------------------------------------------------ Bewuchs und Gestein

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
const pickFrom = (table, x) => { for (const [k, w] of table) { if (x < w) return k; x -= w; } return table[0][0]; };

/**
 * Verteilt Bewuchs bzw. Gestein rund um jede Stadt, Wald in Gruppen.
 * @param {{nature: number, townNature: number, towns: Array<object>, blocked: (p: number[]) => boolean}} o
 *   Höchstzahlen für die Hauptstadt und jede weitere Stadt; blocked: Stelle ist bebaut
 * @param {(model: string, p: number[], g: object, yaw: number, size: number, tall: number, shade: number) => void} put
 */
export function plantNature(dna, terrain, { nature, townNature, towns, blocked }, put) {
  const seed = (dna.seed ?? 1) | 0, v = dna.visual || {}, iceLine = 1 - (v.ice_caps ?? 0) * 0.85;
  const R = (i, k) => hash01(seed + i * 37 + k * 100003);
  const flora = floraFor(dna), wooded = flora.some(([k]) => FOREST.has(k)), off = v.noise_offset || [0, 0, 0];
  const plant = (o, fr, reach, max, first) => {
    let placed = 0;
    for (let i = first; i < first + max * 6 && placed < max; i++) {
      const r = Math.tan(0.02 + reach * R(i, 11) ** 0.8), a = R(i, 12) * Math.PI * 2, u = r * Math.cos(a), w = r * Math.sin(a);
      const q = [0, 1, 2].map((j) => o[j] + fr.x[j] * u + fr.z[j] * w), l = Math.hypot(...q), p = q.map((x) => x / l);
      const g = terrain.sample(p);
      if (g.above < 0.02 || blocked(p) || R(i, 13) < g.city * 0.6) continue;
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
  plant(towns[0].p, terrain.frame, 0.62, nature, 0);
  towns.slice(1).forEach(({ p, radius }, i) => plant(p, frameAt(p), radius + 0.2, townNature, (i + 1) * 1000003));
}
