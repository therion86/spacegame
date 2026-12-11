// Anschlussgeometrie der Raumstationen – exakte Entsprechung zu src/Stations/StationGeometry.php.
// Normalen liegen auf Achsen, Drehungen sind Vielfache von 90° (24 ganzzahlige Matrizen).
// Der Server prüft jede Platzierung; der Client nutzt dieselbe Rechnung für Vorschau und Geistermodell.
// Matrizen zeilenweise, Euler-Winkel in Grad (XYZ wie Three.js).

export const EPS = 0.01;

const roundHalfAway = (v) => Math.sign(v) * Math.round(Math.abs(v));
const round4 = (v) => { const r = Math.sign(v) * Math.round(Math.abs(v) * 1e4) / 1e4; return r === 0 ? 0 : r; };

export function identity() { return [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; }

export function mul(a, b) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const row = [];
    for (let j = 0; j < 3; j++) row.push((a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]) || 0);
    out.push(row);
  }
  return out;
}

function mulVec(m, v) {
  return [0, 1, 2].map((i) => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]);
}
const mulVecInt = (m, v) => mulVec(m, v).map((x) => roundHalfAway(x) || 0);

function det(m) {
  return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
    - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
    + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
}

const flat = (m) => [...m[0], ...m[1], ...m[2]];
function cmpFlat(a, b) {
  const x = flat(a); const y = flat(b);
  for (let i = 0; i < 9; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

let cache = null;
/** Alle 24 Drehungen, lexikografisch nach den Matrixeinträgen sortiert (wie der Server). */
export function rotations() {
  if (cache) return cache;
  const out = [];
  for (const perm of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    for (const s0 of [-1, 1]) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
      const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      m[0][perm[0]] = s0; m[1][perm[1]] = s1; m[2][perm[2]] = s2;
      if (det(m) === 1) out.push(m);
    }
  }
  out.sort(cmpFlat);
  cache = out;
  return out;
}

/** Vierteldrehung (+90°) um eine Achse: I + K + K². */
function axisQuarter(a) {
  const k = [[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]];
  const k2 = mul(k, k);
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? 1 : 0) + k[i][j] + k2[i][j]));
}

const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/**
 * Lage eines neuen Moduls, dessen Punkt childPoint an parentPoint des Elternmoduls sitzt.
 * Punkte: { pos: [x,y,z], normal: [nx,ny,nz] }. Ergebnis: { r, t }.
 */
export function place(parentR, parentT, parentPoint, childPoint, roll) {
  const n = mulVecInt(parentR, parentPoint.normal);
  const target = [-n[0] || 0, -n[1] || 0, -n[2] || 0];
  const base = rotations().find((r) => same(mulVecInt(r, childPoint.normal), target));
  if (!base) throw new Error('Keine passende Drehung gefunden.');
  const step = axisQuarter(target);
  let r = base;
  for (let i = 0; i < (((roll % 4) + 4) % 4); i++) r = mul(step, r);
  const pp = mulVec(parentR, parentPoint.pos);
  const cc = mulVec(r, childPoint.pos);
  return { r, t: [0, 1, 2].map((i) => round4(parentT[i] + pp[i] - cc[i])) };
}

/** Achsenparallele Hülle eines Moduls in Stationskoordinaten. */
export function aabb(r, t, dims) {
  const min = [0, 0, 0]; const max = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    let hh = 0;
    for (let j = 0; j < 3; j++) hh += Math.abs(r[i][j]) * dims[j] / 2;
    min[i] = round4(t[i] - hh);
    max[i] = round4(t[i] + hh);
  }
  return { min, max };
}

/** Durchdringen sich zwei Hüllen? Berührung ist erlaubt. */
export function overlaps(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a.min[i] >= b.max[i] - EPS || b.min[i] >= a.max[i] - EPS) return false;
  }
  return true;
}

const deg = (rad) => { const d = roundHalfAway(rad * 180 / Math.PI) || 0; return d === -180 ? 180 : d; };

/** Euler-Winkel (Grad, XYZ) wie Three.js Euler.setFromRotationMatrix. */
export function toEuler(r) {
  const m13 = Math.max(-1, Math.min(1, r[0][2]));
  const y = Math.asin(m13);
  let x; let z;
  if (Math.abs(m13) < 0.9999999) {
    x = Math.atan2(-r[1][2], r[2][2]);
    z = Math.atan2(-r[0][1], r[0][0]);
  } else {
    x = Math.atan2(r[2][1], r[1][1]);
    z = 0;
  }
  return [deg(x), deg(y), deg(z)];
}

export function fromEuler(euler) {
  const [x, y, z] = euler.map((v) => v * Math.PI / 180);
  const c = (a) => roundHalfAway(Math.cos(a)) || 0;
  const s = (a) => roundHalfAway(Math.sin(a)) || 0;
  const rx = [[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]];
  const ry = [[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]];
  const rz = [[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]];
  return mul(mul(rx, ry), rz).map((row) => row.map((v) => v || 0));
}

/** Weltlage eines Anschlusspunkts. */
export function pointWorld(r, t, point) {
  const p = mulVec(r, point.pos);
  return { pos: [0, 1, 2].map((i) => round4(p[i] + t[i])), normal: mulVecInt(r, point.normal) };
}
