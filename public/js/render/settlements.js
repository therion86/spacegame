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

// Beitrag einer Simplexecke: Gradient aus dem Index j, Abstandsvektor (x, y, z)
const N7 = Math.fround(0.142857142857);
// Wie auf der GPU als float32: in doppelter Genauigkeit läge 0.142857142857 knapp unter 1/7,
// floor(7·n_) ergäbe 0 und die Gradienten liefen aus dem Wertebereich.
const NSX = N7 * 2, NSY = N7 * 0.5 - 1;
function corner(pi, x, y, z) {
  let m = 0.5 - (x * x + y * y + z * z);
  if (m <= 0) return 0;
  const j = pi - 49 * Math.floor(pi * N7 * N7);
  const x_ = Math.floor(j * N7), y_ = Math.floor(j - 7 * x_);
  let gx = x_ * NSX + NSY, gy = y_ * NSX + NSY;
  const gz = 1 - Math.abs(gx) - Math.abs(gy);
  if (gz <= 0) { gx -= Math.floor(gx) * 2 + 1; gy -= Math.floor(gy) * 2 + 1; }
  const norm = taylorInvSqrt(gx * gx + gy * gy + gz * gz);
  m *= m;
  return m * m * norm * (gx * x + gy * y + gz * z);
}

// Ohne Zwischenfelder geschrieben: Das Gelände der Kolonie ruft diese Funktion einige hunderttausend Mal auf.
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
  const i1x = gx & lz, i1y = gy & lx, i1z = gz & ly;
  const i2x = gx | lz, i2y = gy | lx, i2z = gz | ly;
  ix = mod289(ix); iy = mod289(iy); iz = mod289(iz);
  return 105 * (
    corner(permute(permute(permute(iz) + iy) + ix), x0, y0, z0)
    + corner(permute(permute(permute(iz + i1z) + iy + i1y) + ix + i1x), x0 - i1x + Cx, y0 - i1y + Cx, z0 - i1z + Cx)
    + corner(permute(permute(permute(iz + i2z) + iy + i2y) + ix + i2x), x0 - i2x + Cy, y0 - i2y + Cy, z0 - i2z + Cy)
    + corner(permute(permute(permute(iz + 1) + iy + 1) + ix + 1), x0 - 0.5, y0 - 0.5, z0 - 0.5));
}

export function fbm(x, y, z, oct, rough) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * snoise(x * f, y * f, z * f); n += a; a *= rough; f *= 2.03;
  }
  return s / n;
}

/** Gratrauschen 0 … 1 wie im Shader (ridged). */
export function ridged(x, y, z, oct) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(snoise(x * f, y * f, z * f));
    s += a * r * r; n += a; a *= 0.5; f *= 2.1;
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
