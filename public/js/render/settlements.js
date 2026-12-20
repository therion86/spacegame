// Siedlungsorte eines Planeten.
//
// Damit Städte nie im Ozean entstehen, wird das Landrauschen des Oberflächen-Shaders
// (PLANET_FRAG: fbm über 3D-Simplex-Rauschen) hier exakt in JavaScript nachgerechnet.
// Aus der Planeten-DNA ergeben sich deterministisch bis zu 8 Siedlungsorte: die Hauptstadt
// an einer gemäßigten Küste und weitere Städte, die nacheinander mit der Entwicklung entstehen.

// ------------------------------------------------------------ Simplex-Rauschen (Port von NOISE)
const mod289 = (x) => x - Math.floor(x * (1 / 289)) * 289;
const permute = (x) => mod289(((x * 34) + 10) * x);
const taylorInvSqrt = (r) => 1.79284291400159 - 0.85373472095314 * r;

export function snoise(vx, vy, vz) {
  const Cx = 1 / 6, Cy = 1 / 3;
  const s = (vx + vy + vz) * Cy;
  let ix = Math.floor(vx + s), iy = Math.floor(vy + s), iz = Math.floor(vz + s);
  const t = (ix + iy + iz) * Cx;
  const x0 = vx - ix + t, y0 = vy - iy + t, z0 = vz - iz + t;
  // step(x0.yzx, x0.xyz)
  const gx = x0 >= y0 ? 1 : 0, gy = y0 >= z0 ? 1 : 0, gz = z0 >= x0 ? 1 : 0;
  const lx = 1 - gx, ly = 1 - gy, lz = 1 - gz;
  // i1 = min(g.xyz, l.zxy); i2 = max(g.xyz, l.zxy)
  const i1x = Math.min(gx, lz), i1y = Math.min(gy, lx), i1z = Math.min(gz, ly);
  const i2x = Math.max(gx, lz), i2y = Math.max(gy, lx), i2z = Math.max(gz, ly);
  const x1 = x0 - i1x + Cx, y1 = y0 - i1y + Cx, z1 = z0 - i1z + Cx;
  const x2 = x0 - i2x + Cy, y2 = y0 - i2y + Cy, z2 = z0 - i2z + Cy;
  const x3 = x0 - 0.5, y3 = y0 - 0.5, z3 = z0 - 0.5;
  ix = mod289(ix); iy = mod289(iy); iz = mod289(iz);
  const pz = [iz, iz + i1z, iz + i2z, iz + 1].map(permute);
  const py = [iy, iy + i1y, iy + i2y, iy + 1].map((v, k) => permute(pz[k] + v));
  const p = [ix, ix + i1x, ix + i2x, ix + 1].map((v, k) => permute(py[k] + v));
  // Wie auf der GPU als float32: in doppelter Genauigkeit läge 0.142857142857 knapp unter 1/7,
  // floor(7·n_) ergäbe 0 und die Gradienten liefen aus dem Wertebereich.
  const n_ = Math.fround(0.142857142857);
  const nsx = n_ * 2 - 0, nsy = n_ * 0.5 - 1, nsz = n_ * 1 - 0; // ns = n_ * D.wyz - D.xzx
  const xs = [], ys = [], hs = [];
  for (let k = 0; k < 4; k++) {
    const j = p[k] - 49 * Math.floor(p[k] * nsz * nsz);
    const x_ = Math.floor(j * nsz);
    const y_ = Math.floor(j - 7 * x_);
    const x = x_ * nsx + nsy;
    const y = y_ * nsx + nsy;
    xs.push(x); ys.push(y); hs.push(1 - Math.abs(x) - Math.abs(y));
  }
  // b0 = (x.xy, y.xy), b1 = (x.zw, y.zw)
  const b0 = [xs[0], xs[1], ys[0], ys[1]], b1 = [xs[2], xs[3], ys[2], ys[3]];
  const s0 = b0.map((v) => Math.floor(v) * 2 + 1), s1 = b1.map((v) => Math.floor(v) * 2 + 1);
  const sh = hs.map((v) => (v <= 0 ? -1 : 0));
  // a0 = b0.xzyw + s0.xzyw * sh.xxyy ; a1 = b1.xzyw + s1.xzyw * sh.zzww
  const a0 = [b0[0] + s0[0] * sh[0], b0[2] + s0[2] * sh[0], b0[1] + s0[1] * sh[1], b0[3] + s0[3] * sh[1]];
  const a1 = [b1[0] + s1[0] * sh[2], b1[2] + s1[2] * sh[2], b1[1] + s1[1] * sh[3], b1[3] + s1[3] * sh[3]];
  const g = [[a0[0], a0[1], hs[0]], [a0[2], a0[3], hs[1]], [a1[0], a1[1], hs[2]], [a1[2], a1[3], hs[3]]];
  const xsAll = [[x0, y0, z0], [x1, y1, z1], [x2, y2, z2], [x3, y3, z3]];
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    const gk = g[k];
    const norm = taylorInvSqrt(gk[0] * gk[0] + gk[1] * gk[1] + gk[2] * gk[2]);
    const [px, py2, pz2] = xsAll[k];
    let m = Math.max(0.5 - (px * px + py2 * py2 + pz2 * pz2), 0);
    m *= m;
    sum += m * m * (gk[0] * norm * px + gk[1] * norm * py2 + gk[2] * norm * pz2);
  }
  return 105 * sum;
}

export function fbm(x, y, z, oct, rough) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * snoise(x * f, y * f, z * f); n += a; a *= rough; f *= 2.03;
  }
  return s / n;
}

// ------------------------------------------------------------ Siedlungen
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MAX_SETTLEMENTS = 8;
// Ab welchem Entwicklungsanteil (0 = Stufe 1, 1 = Stufe 8) eine Stadt gegründet wird.
const ACTIVATION = [0, 0.04, 0.12, 0.22, 0.34, 0.48, 0.62, 0.76];
const cache = new Map();

/**
 * Höhe des Landrauschens (wie im Shader) an Richtung p. Wasser, wenn < sea.
 * Gleiche Oktavenzahl wie die niedrigste Grafikstufe; die Auswahl verlangt einen Sicherheitsabstand
 * zur Küstenlinie, damit höhere Stufen (mehr Oktaven) dasselbe Ergebnis liefern.
 */
export function landHeight(dna, p) {
  const v = dna.visual || {};
  const off = v.noise_offset || [0, 0, 0];
  const sc = v.continent_scale ?? 1.4;
  return fbm(p[0] * sc + off[0] * 0.05, p[1] * sc + off[1] * 0.05, p[2] * sc + off[2] * 0.05, 4, v.roughness ?? 0.5);
}

const HOSTILE = new Set(['barren', 'dwarf', 'toxic', 'volcanic']);

/**
 * Lebensraumprofil: bestimmt, wie ein Volk auf diesem Planeten baut.
 *  marine   0..1  Anteil, mit dem Städte aufs Wasser ausweichen (wenig Land / Ozeanwelt)
 *  domes    0|1   lebensfeindlich (keine/kaum Atmosphäre, Gift, Lava, Extremtemperatur) → Kuppelstädte
 *  arid     0|1   Wüste oder heiß und trocken → Solarparks statt Felder
 *  iceWorld 0|1   Eiswelt → Eis ist bebaubar
 */
export function habitatFor(dna) {
  return profile(dna).habitat;
}

/**
 * Bis zu 8 Siedlungen [x, y, z, aktivierung, art] auf der Einheitskugel (Objektkoordinaten).
 * art: 0 = Landstadt, 1 = Seestadt (Plattformen auf dem Wasser).
 * Leere Liste für Gasriesen und Gürtel.
 */
export function settlementsFor(dna) {
  return profile(dna).settlements;
}

function profile(dna) {
  if (!dna || dna.type === 'gas_giant' || dna.type === 'ice_giant' || dna.type === 'asteroid_belt') {
    return { settlements: [], habitat: { marine: 0, domes: 0, arid: 0, iceWorld: 0, landFraction: 0 } };
  }
  const key = `${dna.seed}|${dna.type}`;
  if (cache.has(key)) return cache.get(key);
  const v = dna.visual || {};
  const sea = v.sea_level ?? -1;
  const temp = dna.temperature ?? 280;
  const iceWorld = dna.type === 'ice' || temp < 230 ? 1 : 0;
  const iceLat = iceWorld ? 0.9 : 1 - (v.ice_caps ?? 0) * 0.85 - 0.08;
  const rnd = mulberry32((dna.seed ?? 1) * 2654435761);
  const land = [], water = [];
  let landSamples = 0;
  const N = 700;
  for (let i = 0; i < N; i++) {
    // gleichmäßig auf der Kugel, Pole gemieden
    const y = (rnd() * 2 - 1) * 0.82;
    const r = Math.sqrt(1 - y * y), a = rnd() * Math.PI * 2;
    const p = [r * Math.cos(a), y, r * Math.sin(a)];
    const above = landHeight(dna, p) - sea;
    if (above >= 0) landSamples++;
    const jitter = rnd() * 0.08;
    if (Math.abs(y) > iceLat) continue;
    const temperate = 1 - Math.abs(y) * 0.6;           // gemäßigte Breiten bevorzugt
    if (above >= 0.035) {                               // Land mit Sicherheitsabstand zur Küste
      const coast = Math.max(0, 1 - Math.abs(above - 0.09) / 0.2);
      land.push({ p, kind: 0, score: coast * 0.65 + temperate * 0.35 + jitter });
    } else if (above <= -0.03) {                        // Wasser: Flachwasser nahe der Küste bevorzugt
      const shallow = Math.max(0, 1 - Math.abs(above + 0.08) / 0.25);
      water.push({ p, kind: 1, score: shallow * 0.6 + temperate * 0.4 + jitter });
    }
  }
  const landFraction = landSamples / N;
  // Wenig Land: ein Teil der Städte entsteht auf dem Meer (bei reinen Wasserwelten alle)
  const marine = Math.max(0, Math.min(1, (0.35 - landFraction) / 0.3));
  const habitat = {
    marine,
    domes: HOSTILE.has(dna.type) || (v.atmosphere_strength ?? 0.3) < 0.1 || temp < 190 || temp > 370 ? 1 : 0,
    arid: dna.type === 'desert' || (temp > 315 && landFraction > 0.7) ? 1 : 0,
    iceWorld,
    landFraction,
  };
  const pick = (cands, max, taken) => {
    cands.sort((a, b) => b.score - a.score);
    const out = [];
    for (const c of cands) {
      if (out.length >= max) break;
      const all = taken.concat(out);
      const minDist = all.length < 3 ? 0.42 : 0.3;     // Winkelabstand (rad) zwischen Städten
      if (all.every((o) => Math.acos(Math.min(1, o.p[0] * c.p[0] + o.p[1] * c.p[1] + o.p[2] * c.p[2])) > minDist)) out.push(c);
    }
    return out;
  };
  const seaSlots = land.length === 0 ? MAX_SETTLEMENTS : Math.round(marine * (MAX_SETTLEMENTS - 1));
  const onLand = pick(land, MAX_SETTLEMENTS - seaSlots, []);
  const atSea = pick(water, MAX_SETTLEMENTS - onLand.length, onLand);
  // Hauptstadt an Land, falls es Land gibt; danach Land- und Seestädte im Wechsel
  const order = [];
  for (let i = 0; order.length < onLand.length + atSea.length; i++) {
    if (i < onLand.length) order.push(onLand[i]);
    if (i < atSea.length) order.push(atSea[i]);
  }
  const settlements = order.map((c, i) => [c.p[0], c.p[1], c.p[2], ACTIVATION[i], c.kind]);
  const out = { settlements, habitat };
  cache.set(key, out);
  return out;
}

/** Entwicklungswert (1,0 … 8,0) → Anteil 0 … 1 für den Shader. 0 = unbewohnt. */
export function devFraction(value) {
  if (!value || value < 1) return 0;
  return Math.min(1, (value - 1) / 7);
}
