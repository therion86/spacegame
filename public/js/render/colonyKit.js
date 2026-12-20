// Baukasten der sichtbaren Koloniegebäude (docs/GRAPHICS.md, Abschnitt „Kolonieviertel“).
//
// Reine Geometrie ohne Three.js: Aus Gebäudetyp (`asset`), Stufe und Architektur des Volkes
// (`architecture` in config/species) entstehen Dreieckslisten. Gleiche Eingabe → gleiches Ergebnis.
// Einheiten: Ein Bauplatz hat etwa den Radius 1, y zeigt nach oben, der Boden liegt bei y = 0.

const TAU = Math.PI * 2;
const WIN = 0.042; // Kantenlänge eines Fensterrasters in Bauplatzeinheiten

/** Leuchtart je Eckpunkt: 0 = Baustoff, 1 = leuchtet immer, 2 = Fensterfassade (nachts hell), 3 = Warnlicht (blinkt). */
export const GLOW = { none: 0, light: 1, windows: 2, beacon: 3 };

/** Deterministischer Streuwert 0 … 1. */
export const hash01 = (n) => {
  let t = (Math.imul(n | 0, 0x9E3779B1) ^ 0x5bd1e995) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hashText = (s) => {
  let v = 2166136261;
  for (let i = 0; i < s.length; i++) v = Math.imul(v ^ s.charCodeAt(i), 16777619);
  return v | 0;
};

const rgbCache = new Map();
/** '#rrggbb' → lineare RGB-Anteile. */
export function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => (x / 255) ** 2.2);
    rgbCache.set(hex, c);
  }
  return c;
}

/** Sammelt Flächen mit Normalen, Farbe, Leuchtart/Höhe und Fensterkoordinaten. */
export class Kit {
  constructor(style) {
    this.s = style;
    this.pos = []; this.nor = []; this.col = []; this.glow = []; this.uv = [];
    this.smoke = [];
    this.oy = 0;
  }

  get triangles() { return this.pos.length / 9; }

  _tri(a, b, c, color, glow, ua, ub, uc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;                         // entartete Fläche (Spitzen)
    nx /= l; ny /= l; nz /= l;
    for (const [p, u] of [[a, ua], [b, ub], [c, uc]]) {
      this.pos.push(p[0], p[1] + this.oy, p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(color[0], color[1], color[2]);
      this.glow.push(glow, p[1]);
      this.uv.push(u[0], u[1]);
    }
  }

  /** Verbindet zwei Ringe gleicher Punktzahl (unten → oben) und schließt oben ab. */
  loft(lo, hi, color, { glow = 0, roof = color, roofGlow = 0, cap = true } = {}) {
    const n = lo.length, c = rgb(color);
    let run = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = lo[i], b = lo[j], d = hi[i], e = hi[j];
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]), u0 = run / WIN, u1 = (run + len) / WIN;
      run += len;
      const v0 = a[1] / WIN, v1 = d[1] / WIN;
      this._tri(b, a, d, c, glow, [u1, v0], [u0, v0], [u0, v1]);
      this._tri(b, d, e, c, glow, [u1, v0], [u0, v1], [u1, v1]);
    }
    if (cap) {
      const r = rgb(roof), o = [0, 0], m = [0, 1, 2].map((k) => hi.reduce((s, p) => s + p[k], 0) / n);
      for (let i = 0; i < n; i++) this._tri(m, hi[(i + 1) % n], hi[i], r, roofGlow, o, o, o);
    }
  }

  /**
   * Prisma mit n Ecken. n = 4: Quader mit Halbmaßen rx/rz. top: Skalierung oben (0 = Spitze),
   * lx/lz: Versatz der Oberseite (Neigung), rot: Drehung um die Hochachse.
   */
  prism({ n = 4, x = 0, y = 0, z = 0, rx, rz = rx, h, top = 1, lx = 0, lz = 0, rot = 0, color, ...o }) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const ring = (s, yy, dx, dz) => Array.from({ length: n }, (_, i) => {
      const a = (n === 4 ? (i + 0.5) / 4 : i / n) * TAU, k = n === 4 ? Math.SQRT2 : 1;
      const px = Math.cos(a) * rx * k * s, pz = Math.sin(a) * rz * k * s;
      return [x + dx + px * cr - pz * sr, yy, z + dz + px * sr + pz * cr];
    });
    this.loft(ring(1, y, 0, 0), ring(top, y + h, lx, lz), color, o);
  }

  /** Kuppel bzw. Kugelkappe aus Kegelstümpfen. */
  dome({ n = 12, x = 0, y = 0, z = 0, r, h = r, steps = 4, color, ...o }) {
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI / 2, a1 = ((i + 1) / steps) * Math.PI / 2, r0 = Math.cos(a0) * r;
      this.prism({ n, x, z, y: y + Math.sin(a0) * h, rx: r0, h: (Math.sin(a1) - Math.sin(a0)) * h, top: i === steps - 1 ? 0 : Math.cos(a1) * r / r0, color, ...o, cap: false });
    }
  }

  /** Geneigte Platte (Solarpaneel) auf Stütze. */
  panel({ x, z, y = 0.09, w, d, tilt = 0.45, color, frame }) {
    const c = Math.cos(tilt) * d, s = Math.sin(tilt) * d;
    const ring = (o) => [[x + w, y + s + o, z + c], [x - w, y + s + o, z + c], [x - w, y - s + o, z - c], [x + w, y - s + o, z - c]];
    this.loft(ring(0), ring(0.014), frame, { roof: color });
    this.prism({ x, z, rx: 0.012, h: y, color: frame });
  }

  /** Rauchquelle, falls das Volk raucharm baut (`smoke` leer), entfällt sie. Dampf ist immer sichtbar. */
  puff(x, y, z, size, steam = false) {
    if (steam || this.s.smoke) this.smoke.push([x, y + this.oy, z, size, steam ? 1 : 0]);
  }
}

// ------------------------------------------------------------ Bauformen der Völker
//
// Jede Bauform liefert dieselben sechs Teile. Die Gebäudetypen weiter unten sind nur aus diesen
// Teilen und einigen Funktionskörpern zusammengesetzt; dadurch baut jedes Volk alles in seiner Art.
//   mass(k, x, z, w, d, h)   bewohnter Baukörper     tank(k, x, z, r, h, farbe)    Behälter
//   hall(k, x, z, w, d, h)   flache Werkhalle        dome(k, x, z, r, farbe, glow) Kuppel
//   mast(k, x, z, h)         Antenne, Spitze         stack(k, x, z, r, h)          Schornstein, Auslass

const FORM = {
  // Terraner: helle Quader mit Glasfassaden, Staffelgeschosse, blaue Bänder
  block: {
    mass(k, x, z, w, d, h) {
      const s = k.s, low = h > w * 2.4 ? h * 0.62 : h;
      k.prism({ x, z, rx: w, rz: d, h: low, color: s.glass, glow: 2, roof: s.roof });
      k.prism({ x, z, y: low, rx: w * 1.06, rz: d * 1.06, h: 0.014, color: s.accent, roof: s.roof });
      if (low < h) {
        k.prism({ x, z, y: low, rx: w * 0.7, rz: d * 0.7, h: h - low, color: s.glass, glow: 2, roof: s.roof });
        k.prism({ x: x + w * 0.86, z, rx: w * 0.2, rz: d * 0.62, h: h * 0.86, color: s.wall, roof: s.roof });
      }
    },
    hall(k, x, z, w, d, h) {
      const s = k.s;
      k.prism({ x, z, rx: w, rz: d, h: h * 0.8, color: s.wall, roof: s.roof });
      k.prism({ x, z, y: h * 0.46, rx: w * 1.01, rz: d * 1.01, h: h * 0.14, color: s.glass, glow: 2, cap: false });
      k.prism({ x, z, y: h * 0.8, rx: w * 0.9, rz: d * 0.5, h: h * 0.2, top: 0.85, color: s.accent, roof: s.accent });
    },
    tank(k, x, z, r, h, color) {
      k.prism({ n: 12, x, z, rx: r, h: h * 0.8, color: k.s.wall, cap: false });
      k.prism({ n: 12, x, z, y: h * 0.34, rx: r * 1.02, h: h * 0.16, color, cap: false });
      k.dome({ n: 12, x, z, y: h * 0.8, r, h: h * 0.2, steps: 2, color: k.s.roof });
    },
    dome(k, x, z, r, color, glow) {
      k.prism({ n: 14, x, z, rx: r * 1.06, h: r * 0.16, color: k.s.wall });
      k.dome({ n: 14, x, z, y: r * 0.16, r, h: r * 0.82, color, glow });
    },
    mast(k, x, z, h, y = 0) {
      k.prism({ x, z, y, rx: 0.014, h, top: 0.3, color: k.s.wall });
      k.prism({ x, z, y: y + h, rx: 0.014, h: 0.028, color: '#ff4a3a', glow: 3 });
    },
    stack(k, x, z, r, h) {
      k.prism({ n: 10, x, z, rx: r, h, top: 0.78, color: k.s.wall, roof: k.s.dark });
      k.prism({ n: 10, x, z, y: h * 0.86, rx: r * 0.86, h: h * 0.07, color: '#c8402c', cap: false });
      k.puff(x, h, z, r);
    },
  },

  // Khar'Vok: gedrungene Festungen mit schrägen Mauern, Strebepfeilern und Glutschlitzen
  bastion: {
    mass(k, x, z, w, d, h) {
      const s = k.s, hh = h * 0.82;
      k.prism({ x, z, rx: w * 1.28, rz: d * 1.28, h: hh * 0.22, top: 0.9, color: s.dark });
      k.prism({ x, z, rx: w * 1.1, rz: d * 1.1, h: hh, top: 0.66, color: s.wall, roof: s.dark });
      k.prism({ x, z, y: hh * 0.56, rx: w * 0.91, rz: d * 0.91, h: hh * 0.05, color: s.light, glow: 1 });
      k.prism({ x, z, y: hh, rx: w * 0.82, rz: d * 0.82, h: h * 0.1, top: 0.86, color: s.accent, roof: s.roof });
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        k.prism({ x: x + a * w * 0.98, z: z + b * d * 0.98, rx: w * 0.2, h: h * 0.96, top: 0.45, lx: -a * w * 0.34, lz: -b * d * 0.34, color: s.accent });
      }
    },
    hall(k, x, z, w, d, h) {
      const s = k.s;
      k.prism({ x, z, rx: w * 1.08, rz: d * 1.08, h: h * 0.72, top: 0.78, color: s.wall, roof: s.dark });
      k.prism({ x, z, y: h * 0.72, rx: w * 0.62, rz: d * 0.62, h: h * 0.28, top: 0.6, color: s.accent, roof: s.roof });
      k.prism({ x, z, y: h * 0.2, rx: w * 1.04, rz: d * 1.04, h: h * 0.1, color: s.light, glow: 1, cap: false });
    },
    tank(k, x, z, r, h, color) {
      k.prism({ n: 6, x, z, rx: r * 1.12, h: h * 0.86, top: 0.8, color: k.s.wall, roof: k.s.dark });
      k.prism({ n: 6, x, z, y: h * 0.4, rx: r * 1.06, h: h * 0.14, color, cap: false });
      k.prism({ n: 6, x, z, y: h * 0.86, rx: r * 0.6, h: h * 0.14, top: 0.7, color: k.s.accent });
    },
    dome(k, x, z, r, color, glow) {
      k.prism({ n: 6, x, z, rx: r * 1.14, h: r * 0.34, top: 0.92, color: k.s.wall });
      k.prism({ n: 6, x, z, y: r * 0.34, rx: r * 0.95, h: r * 0.5, top: 0.5, color, glow, roof: k.s.accent });
    },
    mast(k, x, z, h, y = 0) {
      k.prism({ x, z, y, rx: 0.035, h: h * 0.8, top: 0.3, color: k.s.dark });
      k.prism({ x, z, y: y + h * 0.46, rx: 0.075, rz: 0.012, h: h * 0.22, color: k.s.accent });
      k.prism({ x, z, y: y + h * 0.8, rx: 0.016, h: h * 0.2, top: 0, color: k.s.light, glow: 3 });
    },
    stack(k, x, z, r, h) {
      k.prism({ x, z, rx: r * 1.25, h, top: 0.66, color: k.s.dark, roof: k.s.light, roofGlow: 1 });
      k.prism({ x, z, y: h * 0.8, rx: r, h: h * 0.08, color: k.s.accent });
      k.puff(x, h, z, r * 1.3);
    },
  },

  // Vaelorianer: dunkle, geneigte Klingen mit grünen Lichtkanten
  blade: {
    mass(k, x, z, w, d, h) {
      const s = k.s, rot = 0.6;
      k.prism({ n: 10, x, z, rx: w * 1.25, rz: d * 0.95, rot, h: h * 0.2, top: 0.82, color: s.dark });
      k.prism({ n: 10, x, z, rx: w, rz: d * 0.62, rot, h, top: 0.34, lx: w * 0.4, lz: d * 0.25, color: s.wall, glow: 2, roof: s.light, roofGlow: 1 });
      k.prism({ x: x - w * 0.5, z: z - d * 0.3, rx: w * 0.62, rz: 0.012, rot, h: h * 1.12, top: 0.06, lx: w * 0.85, lz: d * 0.55, color: s.roof });
      k.prism({ x: x - w * 0.62, z: z - d * 0.4, rx: 0.014, rot, h: h * 1.1, top: 0.4, lx: w * 0.9, lz: d * 0.6, color: s.light, glow: 1 });
    },
    hall(k, x, z, w, d, h) {
      const s = k.s;
      k.prism({ n: 12, x, z, rx: w * 1.12, rz: d * 1.05, h: h * 0.4, top: 0.86, color: s.dark });
      k.prism({ n: 12, x, z, y: h * 0.4, rx: w, rz: d * 0.94, h: 0.014, color: s.light, glow: 1 });
      k.prism({ n: 12, x, z, y: h * 0.4 + 0.014, rx: w * 0.96, rz: d * 0.88, h: h * 0.58, top: 0.35, lx: w * 0.22, color: s.wall, roof: s.roof });
    },
    tank(k, x, z, r, h, color) {
      k.prism({ n: 12, x, z, rx: r * 0.62, h: h * 0.3, top: 1.6, color: k.s.dark, cap: false });
      k.prism({ n: 12, x, z, y: h * 0.3, rx: r, h: h * 0.14, color, glow: 1, cap: false });
      k.dome({ n: 12, x, z, y: h * 0.44, r, h: h * 0.56, steps: 3, color: k.s.wall });
    },
    dome(k, x, z, r, color, glow) {
      k.dome({ n: 16, x, z, r: r * 1.15, h: r * 0.55, steps: 3, color: k.s.wall });
      k.dome({ n: 16, x, z, y: r * 0.28, r: r * 0.8, h: r * 0.5, steps: 3, color, glow });
    },
    mast(k, x, z, h, y = 0) {
      k.prism({ x, z, y, rx: 0.05, rz: 0.01, h, top: 0.05, lx: 0.08, color: k.s.roof });
      k.prism({ x: x + 0.08, z, y: y + h * 0.96, rx: 0.011, h: 0.03, color: k.s.light, glow: 3 });
    },
    stack(k, x, z, r, h) {
      k.prism({ n: 10, x, z, rx: r * 1.4, rz: r * 0.8, h: h * 0.9, top: 0.55, lx: r, color: k.s.wall, roof: k.s.light, roofGlow: 1 });
      k.puff(x + r, h * 0.9, z, r * 0.8);
    },
  },

  // Nexus: versetzte Würfel aus Schwarzmetall, dazwischen kalte Lichtfugen
  cube: {
    mass(k, x, z, w, d, h) {
      const s = k.s, n = Math.max(1, Math.min(6, Math.round(h / (w * 1.5)))), e = h / n;
      for (let i = 0; i < n; i++) {
        const o = i ? (hash01(Math.round((x + z) * 900) + i * 31) - 0.5) * w * 0.55 : 0, f = 1 - (i % 2) * 0.16;
        k.prism({ x: x + (i % 2 ? o : 0), z: z + (i % 2 ? 0 : o), y: i * e + 0.014, rx: w * f, rz: d * f, h: e - 0.014, color: i % 2 ? s.wall : s.dark, roof: s.roof });
        k.prism({ x, z, y: i * e, rx: w * 0.94, rz: d * 0.94, h: 0.014, color: s.light, glow: 1 });
      }
      k.prism({ x, z: z + d * 0.99, rx: 0.012, rz: 0.02, h: h * 0.9, color: s.light, glow: 1 });
    },
    hall(k, x, z, w, d, h) {
      const s = k.s;
      for (const i of [-1, 0, 1]) k.prism({ x: x + i * w * 0.68, z, rx: w * 0.3, rz: d, h: h * (i ? 0.72 : 1), color: i ? s.dark : s.wall, roof: s.roof });
      k.prism({ x, z, rx: w * 0.92, rz: d * 0.9, h: h * 0.4, color: s.light, glow: 1 });
    },
    tank(k, x, z, r, h, color) {
      k.prism({ x, z, rx: r * 0.88, h: h * 0.3, color: k.s.dark });
      k.prism({ x, z, y: h * 0.3, rx: r * 0.66, h: h * 0.4, color, glow: 1 });
      k.prism({ x, z, y: h * 0.7, rx: r * 0.88, h: h * 0.3, color: k.s.wall, roof: k.s.roof });
    },
    dome(k, x, z, r, color, glow) {
      for (let i = 0; i < 3; i++) k.prism({ x, z, y: i * r * 0.3, rx: r * (0.95 - i * 0.27), h: r * 0.3, color: i === 1 ? color : k.s.dark, glow: i === 1 ? glow : 0, roof: k.s.roof });
    },
    mast(k, x, z, h, y = 0) {
      k.prism({ x, z, y, rx: 0.028, h, color: k.s.dark });
      k.prism({ x, z, y: y + h, rx: 0.04, h: 0.06, color: k.s.light, glow: 3 });
    },
    stack(k, x, z, r, h) {
      k.prism({ x, z, rx: r * 1.05, h, color: k.s.dark, roof: k.s.light, roofGlow: 1 });
      for (const f of [0.3, 0.66]) k.prism({ x, z, y: h * f, rx: r * 1.12, h: 0.016, color: k.s.light, glow: 1 });
      k.puff(x, h, z, r);
    },
  },

  // Zorathi: gestapelte Frachtmodule, Tonnendächer, Goldkuppeln
  depot: {
    mass(k, x, z, w, d, h) {
      const s = k.s, n = Math.max(1, Math.min(7, Math.round(h / 0.16))), e = h / n;
      for (let i = 0; i < n; i++) {
        const sx = i % 2 ? 1 : 1.14, sz = i % 2 ? 1.14 : 1;
        k.prism({ x, z, y: i * e, rx: w * sx, rz: d * sz, h: e * 0.96, color: i % 3 === 1 ? s.accent : s.wall, glow: i % 3 === 1 ? 0 : 2, roof: s.dark });
      }
      k.dome({ n: 10, x, z, y: h * 0.99, r: Math.min(w, d) * 0.78, h: Math.min(w, d) * 0.66, steps: 3, color: s.roof });
    },
    hall(k, x, z, w, d, h) {
      const s = k.s;
      k.prism({ x, z, rx: w, rz: d, h: h * 0.45, color: s.wall });
      k.prism({ x, z, y: h * 0.18, rx: w * 1.01, rz: d * 0.7, h: h * 0.2, color: s.light, glow: 1, cap: false });
      const ring = (y, rz) => [[x + w, y, z + rz], [x - w, y, z + rz], [x - w, y, z - rz], [x + w, y, z - rz]];
      let y = h * 0.45, rz = d;
      for (const [f, dh] of [[0.86, 0.26], [0.55, 0.19], [0.1, 0.1]]) { k.loft(ring(y, rz), ring(y + dh * h, d * f), s.roof); y += dh * h; rz = d * f; }
    },
    tank(k, x, z, r, h, color) {
      k.prism({ n: 10, x, z, rx: r, h, top: 0.94, color: k.s.accent, roof: k.s.roof });
      for (const f of [0.22, 0.66]) k.prism({ n: 10, x, z, y: h * f, rx: r * 1.07, h: h * 0.1, color, cap: false });
    },
    dome(k, x, z, r, color, glow) {
      k.prism({ n: 10, x, z, rx: r * 1.05, h: r * 0.35, color: k.s.accent });
      k.dome({ n: 10, x, z, y: r * 0.35, r: r * 0.96, h: r * 0.75, steps: 3, color, glow });
      k.prism({ x, z, y: r * 1.08, rx: 0.014, h: r * 0.3, top: 0.2, color: k.s.roof });
    },
    mast(k, x, z, h, y = 0) {
      k.prism({ x, z, y, rx: 0.022, h, color: k.s.accent });
      k.prism({ x: x + 0.06, z, y: y + h * 0.84, rx: 0.11, rz: 0.014, h: 0.024, color: k.s.roof });
      k.prism({ x, z, y: y + h, rx: 0.016, h: 0.03, color: k.s.light, glow: 3 });
    },
    stack(k, x, z, r, h) {
      k.prism({ n: 8, x, z, rx: r * 1.1, h, color: k.s.accent, roof: k.s.dark });
      for (const f of [0.35, 0.92]) k.prism({ n: 8, x, z, y: h * f, rx: r * 1.3, h: h * 0.06, color: k.s.roof });
      k.puff(x, h, z, r * 1.1);
    },
  },

  // Elyndra: silberne Kristallnadeln mit violettem Kern
  crystal: {
    mass(k, x, z, w, d, h) {
      const s = k.s;
      const spire = (px, pz, r, hh, lx, lz, lit) => {
        k.prism({ n: 6, x: px, z: pz, rx: r * 0.8, h: hh * 0.66, top: 1.25, lx: lx * 0.66, lz: lz * 0.66, color: lit ? s.glass : s.wall, glow: lit ? 1 : 0, cap: false });
        k.prism({ n: 6, x: px + lx * 0.66, z: pz + lz * 0.66, y: hh * 0.66, rx: r, h: hh * 0.34, top: 0, lx: lx * 0.34, lz: lz * 0.34, color: lit ? s.light : s.roof, glow: lit ? 1 : 0 });
      };
      spire(x, z, w * 0.82, h, 0, 0, false);
      spire(x + w * 0.75, z + d * 0.2, w * 0.4, h * 0.66, w * 0.35, d * 0.1, true);
      spire(x - w * 0.6, z + d * 0.55, w * 0.46, h * 0.52, -w * 0.3, d * 0.25, false);
      spire(x - w * 0.2, z - d * 0.75, w * 0.36, h * 0.44, -w * 0.05, -d * 0.3, true);
    },
    hall(k, x, z, w, d, h) {
      const s = k.s;
      k.prism({ n: 6, x, z, rx: w * 1.1, rz: d * 1.1, h: h * 0.4, top: 0.9, color: s.wall, roof: s.dark });
      k.prism({ n: 6, x, z, y: h * 0.4, rx: w * 0.97, rz: d * 0.97, h: h * 0.08, color: s.light, glow: 1 });
      k.prism({ n: 6, x, z, y: h * 0.48, rx: w * 0.9, rz: d * 0.9, h: h * 0.62, top: 0.12, color: s.roof });
    },
    tank(k, x, z, r, h, color) {
      k.prism({ n: 8, x, z, rx: r * 0.4, h: h * 0.42, top: 2.4, color: k.s.wall, cap: false });
      k.prism({ n: 8, x, z, y: h * 0.42, rx: r * 0.96, h: h * 0.1, color, glow: 1, cap: false });
      k.prism({ n: 8, x, z, y: h * 0.52, rx: r * 0.96, h: h * 0.6, top: 0, color: k.s.roof });
    },
    dome(k, x, z, r, color, glow) {
      k.prism({ n: 8, x, z, rx: r * 0.9, h: r * 0.35, top: 1.15, color: k.s.wall });
      k.prism({ n: 8, x, z, y: r * 0.35, rx: r * 0.98, h: r * 0.5, top: 0.6, color, glow, cap: false });
      k.prism({ n: 8, x, z, y: r * 0.85, rx: r * 0.59, h: r * 0.4, top: 0, color: k.s.roof });
    },
    mast(k, x, z, h, y = 0) {
      k.prism({ n: 6, x, z, y, rx: 0.03, h: h * 0.7, top: 0.6, color: k.s.wall });
      k.prism({ n: 6, x, z, y: y + h * 0.7, rx: 0.04, h: h * 0.36, top: 0, color: k.s.light, glow: 3 });
    },
    stack(k, x, z, r, h) {
      k.prism({ n: 6, x, z, rx: r * 1.1, h: h * 0.8, top: 0.75, color: k.s.wall });
      k.prism({ n: 6, x, z, y: h * 0.8, rx: r * 0.85, h: h * 0.3, top: 0, color: k.s.light, glow: 1 });
      k.puff(x, h * 1.1, z, r);
    },
  },
};
export const FORMS = Object.keys(FORM);

// ------------------------------------------------------------ Gebäudetypen
//
// main(k, f, g, lvl): Hauptgebäude in der Platzmitte; g wächst mit jeder Stufe (0,45 … 1).
// part(k, f, x, z, i): Anbau Nr. i – je Ausbaustufe kommt genau einer dazu.

const ORE = '#8a5a3c', ICE = '#7fd6f0', WATER = '#3f8fe0', GAS = '#c88cf0', FUEL = '#e8862e', HOT = '#ff8a30', GREEN = '#7fd65a', PLASMA = '#79e6ff', CELL = '#1c4fa0';

const TYPE = {
  hq: {
    main(k, f, g, lvl) {
      f.mass(k, 0, 0, 0.2, 0.2, 1.35 * g);
      if (lvl >= 5) f.hall(k, 0.02, 0.32, 0.24, 0.1, 0.16);
      if (lvl >= 10) f.dome(k, -0.3, -0.14, 0.13, k.s.glass, 2);
      f.mast(k, 0.29, -0.24, 0.5 * g + 0.2);
    },
    part(k, f, x, z, i) { f.mass(k, x, z, 0.066, 0.066, 0.2 + hash01(i * 7 + 3) * 0.34); },
  },
  mine: {
    main(k, f, g) {
      f.hall(k, -0.17, 0.14, 0.2, 0.15, 0.26 * g + 0.06);
      const h = 0.85 * g;
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.prism({ x: 0.2 + a * 0.13, z: -0.14 + b * 0.13, rx: 0.02, h, lx: -a * 0.1, lz: -b * 0.1, color: k.s.accent });
      k.prism({ x: 0.2, z: -0.14, y: h, rx: 0.07, h: 0.05, color: k.s.wall });
      k.prism({ n: 10, x: 0.2, z: -0.14, rx: 0.12, h: 0.02, color: k.s.dark, roof: HOT, roofGlow: 1 });
      f.mast(k, 0.2, -0.14, 0.16, h + 0.05);
    },
    part(k, f, x, z, i) {
      if (i % 3 === 1) { f.hall(k, x, z, 0.085, 0.06, 0.11); return; }
      k.prism({ n: 9, x, z, rx: 0.1, h: 0.09 + hash01(i) * 0.06, top: 0.12, color: ORE });
      if (i % 3 === 2) k.prism({ x, z, y: 0.1, rx: 0.014, rz: 0.1, h: 0.018, color: k.s.accent });
    },
  },
  crystalmine: {
    main(k, f, g) {
      f.hall(k, -0.22, -0.18, 0.17, 0.13, 0.24 * g + 0.06);
      k.prism({ n: 12, x: 0.12, z: 0.12, rx: 0.26, h: 0.03, color: k.s.dark });
      for (let i = 0; i < 6; i++) {
        const a = i * 1.1, r = i ? 0.13 : 0, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        k.prism({ n: 5, x: 0.12 + cx, z: 0.12 + cz, rx: 0.055, h: (i ? 0.34 + hash01(i) * 0.2 : 0.72) * g, top: 0, lx: cx * 0.9, lz: cz * 0.9, color: ICE, glow: i % 2 ? 0 : 1 });
      }
      f.mast(k, -0.34, 0.18, 0.45 * g);
    },
    part(k, f, x, z, i) {
      if (i % 4 === 2) { f.hall(k, x, z, 0.075, 0.06, 0.12); return; }
      for (let j = 0; j < 3; j++) {
        const a = j * 2.1 + i, cx = Math.cos(a) * 0.035, cz = Math.sin(a) * 0.035;
        k.prism({ n: 5, x: x + cx, z: z + cz, rx: 0.028, h: 0.12 + hash01(i * 5 + j) * 0.13, top: 0, lx: cx, lz: cz, color: ICE, glow: j ? 0 : 1 });
      }
    },
  },
  pump: {
    main(k, f, g) {
      f.hall(k, -0.14, 0, 0.17, 0.22, 0.34 * g + 0.05);
      f.tank(k, 0.2, 0.16, 0.14, 0.62 * g, WATER);
      f.tank(k, 0.2, -0.18, 0.11, 0.46 * g, WATER);
      k.prism({ x: 0.03, z: 0.36, rx: 0.32, rz: 0.025, h: 0.06, color: WATER });
      k.prism({ x: 0.37, z: 0, rx: 0.025, rz: 0.36, h: 0.06, color: WATER });
    },
    part(k, f, x, z, i) {
      if (i % 2 === 0) { f.tank(k, x, z, 0.07, 0.2, WATER); return; }
      k.prism({ n: 12, x, z, rx: 0.1, h: 0.045, color: k.s.wall, roof: WATER });
      k.prism({ x, z, y: 0.045, rx: 0.1, rz: 0.01, h: 0.016, color: k.s.accent });
    },
  },
  gas: {
    main(k, f, g) {
      f.stack(k, 0, 0, 0.1, 1.1 * g);
      k.prism({ n: 10, x: 0, z: 0, y: 0.55 * g, rx: 0.18, h: 0.04, color: k.s.accent });
      f.hall(k, -0.26, 0.14, 0.12, 0.17, 0.2);
      f.tank(k, 0.27, -0.16, 0.12, 0.4 * g, GAS);
      f.tank(k, 0.24, 0.22, 0.1, 0.32 * g, GAS);
    },
    part(k, f, x, z, i) {
      if (i % 4 === 3) { f.mast(k, x, z, 0.36); return; }
      k.prism({ n: 8, x, z, rx: 0.045, h: 0.06, color: k.s.dark });
      k.prism({ n: 8, x, z, y: 0.06, rx: 0.05, h: 0.06, top: 1.6, color: GAS, cap: false });
      k.dome({ n: 8, x, z, y: 0.12, r: 0.08, h: 0.07, steps: 2, color: k.s.roof });
    },
  },
  refinery: {
    main(k, f, g, lvl) {
      f.hall(k, -0.1, 0.12, 0.26, 0.2, 0.4 * g);
      for (let i = 0; i < Math.min(4, 1 + Math.floor(lvl / 5)); i++) f.stack(k, 0.28 - i * 0.16, -0.26, 0.05, (0.85 - i * 0.1) * g);
      f.tank(k, 0.3, 0.12, 0.1, 0.4 * g, FUEL);
    },
    part(k, f, x, z, i) {
      if (i % 5 === 4) f.stack(k, x, z, 0.034, 0.38);
      else if (i % 2) f.tank(k, x, z, 0.06, 0.24, FUEL);
      else f.hall(k, x, z, 0.085, 0.07, 0.13);
    },
  },
  solar: {
    main(k, f, g) {
      const h = 0.8 * g;
      k.prism({ n: 8, rx: 0.1, h, top: 0.5, color: k.s.wall });
      k.prism({ n: 8, y: h, rx: 0.1, h: 0.12, color: '#ffe9a8', glow: 1, roof: k.s.roof });
      f.hall(k, 0.26, 0.14, 0.11, 0.09, 0.15);
      for (const a of [1.5, 2.8, 4.1, 5.4]) k.panel({ x: Math.cos(a) * 0.3, z: Math.sin(a) * 0.3, w: 0.1, d: 0.075, color: CELL, frame: k.s.wall });
    },
    part(k, f, x, z) { k.panel({ x, z, w: 0.115, d: 0.085, color: CELL, frame: k.s.wall }); },
  },
  geothermal: {
    main(k, f, g, lvl) {
      for (let i = 0; i < (lvl >= 12 ? 2 : 1); i++) {
        const x = i ? 0.22 : -0.16, z = i ? 0.2 : -0.04, h = (i ? 0.5 : 0.72) * g, r = i ? 0.14 : 0.2;
        k.prism({ n: 14, x, z, rx: r, h: h * 0.65, top: 0.62, color: k.s.wall, cap: false });
        k.prism({ n: 14, x, z, y: h * 0.65, rx: r * 0.62, h: h * 0.35, top: 1.2, color: k.s.wall, roof: k.s.dark });
        k.prism({ n: 14, x, z, y: h * 0.6, rx: r * 0.7, h: h * 0.06, color: HOT, glow: 1 });
        k.puff(x, h, z, r * 0.6, true);
      }
      f.hall(k, 0.18, -0.22, 0.17, 0.11, 0.2);
    },
    part(k, f, x, z, i) {
      k.prism({ n: 8, x, z, rx: 0.07, h: 0.05, color: k.s.dark, roof: HOT, roofGlow: 1 });
      k.prism({ x, z, rx: 0.02, h: 0.14 + hash01(i) * 0.08, color: k.s.accent });
      k.prism({ x, z, y: 0.1, rx: 0.09, rz: 0.016, rot: i, h: 0.03, color: k.s.wall });
      if (i % 4 === 3) k.puff(x, 0.18, z, 0.04, true);
    },
  },
  fusion: {
    main(k, f, g) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        k.prism({ x: Math.cos(a) * 0.3, z: Math.sin(a) * 0.3, rx: 0.07, rz: 0.08, rot: a, h: 0.24 * g + 0.08, color: i % 3 ? k.s.wall : k.s.accent, roof: k.s.roof });
      }
      k.prism({ n: 16, y: 0.1 * g, rx: 0.22, h: 0.03, color: PLASMA, glow: 1, roofGlow: 1 });
      f.tank(k, 0, 0, 0.12, 0.75 * g, PLASMA);
      f.mast(k, 0, 0, 0.2, 0.75 * g);
    },
    part(k, f, x, z, i) {
      k.prism({ n: 8, x, z, rx: 0.06, h: 0.12, color: k.s.wall });
      k.prism({ n: 8, x, z, y: 0.12, rx: 0.045, h: 0.08, color: PLASMA, glow: 1 });
      k.prism({ n: 8, x, z, y: 0.2, rx: 0.06, h: 0.03 + hash01(i) * 0.05, color: k.s.roof });
    },
  },
  synth: {
    main(k, f, g) {
      f.dome(k, -0.12, 0.05, 0.22, k.s.wall, 0);
      f.stack(k, 0.24, -0.18, 0.07, 0.9 * g);
      f.tank(k, 0.24, 0.18, 0.12, 0.5 * g, PLASMA);
      k.prism({ x: 0.1, z: -0.06, y: 0.12, rx: 0.2, rz: 0.018, rot: -0.6, h: 0.035, color: PLASMA, glow: 1 });
    },
    part(k, f, x, z, i) {
      if (i % 3 === 2) f.dome(k, x, z, 0.075, k.s.wall, 0);
      else f.tank(k, x, z, 0.055, 0.22 + hash01(i) * 0.1, PLASMA);
    },
  },
  farm: {
    main(k, f, g) {
      f.dome(k, -0.1, 0.04, 0.24 * (0.7 + 0.3 * g), GREEN, 2);
      f.tank(k, 0.26, -0.14, 0.08, 0.6 * g, GREEN);
      f.hall(k, 0.26, 0.2, 0.12, 0.08, 0.15);
    },
    part(k, f, x, z, i) {
      if (i % 4 === 3) { f.dome(k, x, z, 0.085, GREEN, 2); return; }
      k.prism({ x, z, rx: 0.125, rz: 0.075, h: 0.035, color: k.s.wall });
      for (const o of [-0.045, 0, 0.045]) k.prism({ x, z: z + o, y: 0.035, rx: 0.115, rz: 0.015, h: 0.045, color: '#4f9a3c', roof: i % 2 ? GREEN : '#a6d64a' });
    },
  },
  foundry: {
    main(k, f, g, lvl) {
      f.hall(k, 0, 0.1, 0.32, 0.18, 0.46 * g);
      k.prism({ x: 0, z: 0.31, rx: 0.2, rz: 0.03, h: 0.1, color: HOT, glow: 1 });
      for (let i = 0; i < Math.min(4, 1 + Math.floor(lvl / 5)); i++) f.stack(k, -0.27 + i * 0.18, -0.22, 0.06, (0.78 + (i % 2) * 0.14) * g);
    },
    part(k, f, x, z, i) {
      if (i % 5 === 4) f.stack(k, x, z, 0.04, 0.36);
      else if (i % 2) k.prism({ n: 10, x, z, rx: 0.07, h: 0.1, top: 1.2, color: k.s.wall, roof: HOT, roofGlow: 1 });
      else f.hall(k, x, z, 0.1, 0.065, 0.14);
    },
  },
  chipfab: {
    main(k, f, g) {
      f.hall(k, -0.06, 0.06, 0.3, 0.24, 0.3 * g + 0.04);
      f.mass(k, 0.26, -0.26, 0.09, 0.09, 0.7 * g);
      k.prism({ x: -0.06, z: 0.06, y: 0.3 * g + 0.04, rx: 0.16, rz: 0.02, h: 0.02, color: ICE, glow: 1, roofGlow: 1 });
    },
    part(k, f, x, z, i) {
      f.hall(k, x, z, 0.095, 0.08, 0.1 + hash01(i) * 0.05);
      k.prism({ x, z, rx: 0.02, rz: 0.11, h: 0.03, color: ICE, glow: 1 });
    },
  },
  lab: {
    main(k, f, g, lvl) {
      f.dome(k, -0.1, 0.08, 0.23, k.s.glass, 2);
      f.mass(k, 0.24, -0.16, 0.09, 0.09, 0.95 * g);
      if (lvl >= 8) f.dome(k, 0.24, 0.24, 0.12, k.s.glass, 2);
      f.mast(k, -0.28, -0.26, 0.55 * g);
    },
    part(k, f, x, z, i) {
      if (i % 3 === 0) f.dome(k, x, z, 0.08, k.s.glass, 2);
      else if (i % 3 === 1) f.mass(k, x, z, 0.05, 0.05, 0.2 + hash01(i) * 0.14);
      else { k.prism({ x, z, rx: 0.014, h: 0.12, color: k.s.accent }); k.prism({ n: 10, x, z, y: 0.11, rx: 0.02, h: 0.05, top: 4.2, lx: 0.03, color: k.s.roof, roof: k.s.wall }); }
    },
  },
  shipyard: {
    main(k, f, g) {
      const h = 0.62 * g;
      for (const z of [-0.26, 0, 0.26]) {
        for (const a of [-1, 1]) k.prism({ x: a * 0.33, z, rx: 0.035, h, color: k.s.wall });
        k.prism({ x: 0, z, y: h, rx: 0.37, rz: 0.035, h: 0.06, color: k.s.accent });
      }
      // Rumpf im Dock
      k.prism({ z: 0, y: 0.06, rx: 0.12, rz: 0.36, h: 0.1, color: k.s.roof });
      k.prism({ z: 0.02, y: 0.16, rx: 0.1, rz: 0.26, h: 0.1, top: 0.6, color: k.s.wall });
      k.prism({ z: -0.37, y: 0.07, rx: 0.07, rz: 0.015, h: 0.07, color: PLASMA, glow: 1 });
      f.mast(k, 0.33, 0.26, 0.22, h + 0.06);
    },
    part(k, f, x, z, i) {
      if (i % 3 !== 1) { f.hall(k, x, z, 0.1, 0.085, 0.17); return; }
      k.prism({ n: 12, x, z, rx: 0.11, h: 0.025, color: k.s.dark, roof: k.s.roof });
      k.prism({ x, z, y: 0.03, rx: 0.03, rz: 0.07, h: 0.05, top: 0.4, color: k.s.wall });
      k.prism({ x, z, y: 0.025, rx: 0.085, rz: 0.008, h: 0.006, color: k.s.light, glow: 1, roofGlow: 1 });
    },
  },
  warehouse: {
    main(k, f, g) {
      f.hall(k, 0, -0.18, 0.34, 0.14, 0.34 * g + 0.06);
      f.hall(k, 0, 0.2, 0.34, 0.14, 0.28 * g + 0.06);
    },
    part(k, f, x, z, i) {
      const tint = [k.s.accent, k.s.roof, '#b5532e', '#3f78a8'];
      for (let j = 0; j < 3; j++) k.prism({ x: x + [-0.052, 0.052, 0][j], z, y: j === 2 ? 0.062 : 0, rx: 0.046, rz: 0.09, h: 0.06, color: tint[(i + j) % 4] });
    },
  },
  tanks: {
    main(k, f, g) {
      f.tank(k, -0.16, 0.02, 0.22, 0.62 * g, FUEL);
      f.tank(k, 0.25, -0.18, 0.13, 0.5 * g, PLASMA);
      f.tank(k, 0.25, 0.18, 0.13, 0.42 * g, WATER);
      k.prism({ x: 0.06, z: 0.02, rx: 0.2, rz: 0.018, h: 0.05, color: k.s.accent });
    },
    part(k, f, x, z, i) { f.tank(k, x, z, 0.085, 0.16 + hash01(i) * 0.12, [FUEL, PLASMA, WATER, GAS][i % 4]); },
  },
};
/** Bekannte Gebäudedarstellungen (Schlüssel `asset` in config/buildings). */
export const ASSETS = Object.keys(TYPE);

/** Plätze der Anbauten in drei Ringen von innen nach außen; je Ausbaustufe einer. */
const PART_SLOTS = [];
for (const [n, step, r, o] of [[10, 3, 0.56, 0.25], [14, 5, 0.74, 0], [16, 3, 0.92, 0.25]]) {
  // Die Reihenfolge springt um den Ring, damit der Platz gleichmäßig zuwächst
  for (let i = 0; i < n; i++) { const a = (((i * step) % n + o) / n) * TAU; PART_SLOTS.push([Math.cos(a) * r, Math.sin(a) * r]); }
}
export const MAX_PARTS = PART_SLOTS.length;

/** Oberkante der Grundplatte; im Wasser steht sie auf einem Sockel. */
export const padHeight = (water) => (water ? 0.07 : 0.012);
const PAD_SIDES = { block: 24, bastion: 8, blade: 20, cube: 4, depot: 12, crystal: 6 };

/**
 * Gebäude einer Stufe samt Grundplatte.
 * @param {string} asset Darstellung aus config/buildings
 * @param {number} level Ausbaustufe; 0 = nur Grundplatte (Baustelle der ersten Stufe)
 * @param {object} style `architecture` der Spezies
 * @param {{max?: number, water?: boolean}} o max: Höchststufe, water: auf Stelzen im Wasser
 * @returns {Kit}
 */
export function buildingModel(asset, level, style, { max = 40, water = false } = {}) {
  const k = new Kit(style), f = FORM[style.form] || FORM.block, t = TYPE[asset] || TYPE.warehouse;
  const n = PAD_SIDES[style.form] || 24, r = n === 4 ? 0.92 : 1.06, base = padHeight(water);
  if (water) k.prism({ n, rx: r * 0.86, y: -0.06, h: 0.08, color: style.dark });
  k.prism({ n, rx: r, y: base - 0.05, h: 0.05, top: 0.97, color: water ? style.dark : style.pad, roof: style.pad });
  k.prism({ n, rx: r * 0.5, y: base, h: 0.002, color: style.road });
  k.oy = base;
  // Umlaufendes Lichtband der Grundplatte
  for (let i = 0; i < n; i += n > 8 ? 2 : 1) {
    const a = ((n === 4 ? i + 0.5 : i) / n) * TAU, rr = r * 0.96 * (n === 4 ? Math.SQRT2 : 1);
    k.prism({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, rx: 0.016, h: 0.03, color: style.light, glow: 1, roofGlow: 1 });
  }
  if (level >= 1) {
    t.main(k, f, 0.45 + 0.55 * Math.sqrt(Math.min(1, level / max)), level);
    for (let i = 0; i < Math.min(MAX_PARTS, level); i++) t.part(k, f, PART_SLOTS[i][0], PART_SLOTS[i][1], i);
  }
  return k;
}

/** Gerüst einer laufenden Baustelle um das Hauptgebäude; der Kran wird getrennt gezeichnet. */
export function scaffoldModel(style) {
  const k = new Kit(style), c = '#e0a030', h = 0.5;
  k.oy = padHeight(false);
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) k.prism({ x: a * 0.42, z: b * 0.42, rx: 0.012, h, color: c });
  for (const y of [0.17, 0.34, 0.49]) for (const a of [-1, 1]) {
    k.prism({ z: a * 0.42, y, rx: 0.42, rz: 0.012, h: 0.012, color: c });
    k.prism({ x: a * 0.42, y, rx: 0.012, rz: 0.42, h: 0.012, color: c });
  }
  for (const [a, b] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) k.prism({ x: a * 0.42, z: b * 0.42, y: h, rx: 0.022, h: 0.035, color: '#ffb040', glow: 3 });
  return k;
}

/** Baukran; dreht sich um die eigene Hochachse. */
export function craneModel(style) {
  const k = new Kit(style), c = '#e8a82c';
  k.prism({ rx: 0.03, h: 1.15, color: c });
  k.prism({ x: 0.22, y: 1.1, rx: 0.42, rz: 0.022, h: 0.04, color: c });
  k.prism({ x: -0.16, y: 1.0, rx: 0.06, rz: 0.05, h: 0.1, color: '#50545c' });
  k.prism({ x: 0.5, y: 0.71, rx: 0.006, h: 0.39, color: '#20242c' });
  k.prism({ x: 0.5, y: 0.64, rx: 0.06, rz: 0.04, h: 0.07, color: '#9aa4b0' });
  k.prism({ y: 1.15, rx: 0.02, h: 0.05, color: '#ff4a3a', glow: 3 });
  return k;
}

// ------------------------------------------------------------ Verkehr

const VEHICLE = {
  rover(k) { k.prism({ y: 0.12, rx: 0.5, rz: 0.26, h: 0.2, color: k.s.roof }); k.prism({ x: 0.08, y: 0.32, rx: 0.28, rz: 0.22, h: 0.16, top: 0.8, color: k.s.accent }); },
  crawler(k) { k.prism({ rx: 0.6, rz: 0.36, h: 0.26, top: 0.86, color: k.s.accent }); k.prism({ x: -0.08, y: 0.26, rx: 0.34, rz: 0.24, h: 0.24, top: 0.6, color: k.s.roof }); },
  glider(k) { k.prism({ n: 8, y: 0.2, rx: 0.7, rz: 0.2, h: 0.14, top: 0.5, lx: -0.12, color: k.s.roof }); k.prism({ x: -0.2, y: 0.22, rx: 0.14, rz: 0.46, h: 0.05, color: k.s.accent }); },
  cube(k) { k.prism({ y: 0.16, rx: 0.32, h: 0.46, color: k.s.roof }); k.prism({ y: 0.36, rx: 0.34, h: 0.07, color: k.s.light, glow: 1 }); },
  hauler(k) { k.prism({ x: 0.5, y: 0.08, rx: 0.16, rz: 0.24, h: 0.36, color: k.s.roof }); for (const x of [0.06, -0.5]) k.prism({ x, y: 0.08, rx: 0.25, rz: 0.25, h: 0.34, color: k.s.accent }); },
  shard(k) { k.prism({ n: 6, y: 0.1, rx: 0.36, rz: 0.15, h: 0.1, top: 1.35, color: k.s.light, glow: 1 }); k.prism({ n: 6, y: 0.2, rx: 0.5, rz: 0.2, h: 0.2, top: 0, lx: 0.2, color: k.s.roof }); },
};
export const VEHICLES = Object.keys(VEHICLE);

/** Fahrzeug des Volkes; Fahrtrichtung +x, Länge etwa 1. Vorn weißes, hinten farbiges Licht. */
export function vehicleModel(style) {
  const k = new Kit(style);
  (VEHICLE[style.vehicle] || VEHICLE.rover)(k);
  k.prism({ x: 0.6, y: 0.18, rx: 0.07, rz: 0.2, h: 0.14, color: '#fff2c8', glow: 1, roofGlow: 1 });
  k.prism({ x: -0.66, y: 0.18, rx: 0.05, rz: 0.2, h: 0.12, color: style.light, glow: 1, roofGlow: 1 });
  return k;
}

/**
 * Verkehr eines Gebäudes. Jede Stufe bringt drei Bodenfahrzeuge (eines auf der Straße, zwei auf dem Werksgelände),
 * jede zweite eine Flugdrohne, jede fünfte ein Orbitalshuttle.
 * Die Reihenfolge ist fest: Beim Ausbau kommen nur Einheiten dazu.
 * @returns {Array<'road'|'yard'|'drone'|'shuttle'>}
 */
export function trafficUnits(level) {
  const out = [];
  for (let l = 1; l <= level; l++) {
    out.push('road', 'yard', 'yard');
    if (l % 2 === 0) out.push('drone');
    if (l % 5 === 0) out.push('shuttle');
  }
  return out;
}

// ------------------------------------------------------------ Umland: Wohnhäuser und Natur

const HOUSE = {
  house(k, f) { f.hall(k, 0, 0, 0.12, 0.09, 0.12); },
  block(k, f) { f.mass(k, 0, 0, 0.1, 0.1, 0.24); },
  tower(k, f) { f.mass(k, 0, 0, 0.1, 0.1, 0.6); },
  habitat(k, f) { f.dome(k, 0, 0, 0.13, k.s.glass, GLOW.windows); },
};
export const HOUSES = Object.keys(HOUSE);

/** Wohnhaus im Baustil des Volkes, gleicher Maßstab wie die Gebäude. Das Fundament reicht in den Hang. */
export function houseModel(kind, style) {
  const k = new Kit(style);
  k.prism({ y: -0.35, rx: 0.145, h: 0.365, color: style.pad, roof: style.pad });
  k.oy = 0.015;
  HOUSE[kind](k, FORM[style.form] || FORM.block);
  return k;
}

// Bauten der Städte auf Wasser und in besonderen Umgebungen; Eckenzahl und Farben je Volk
const SIDES = { block: 14, bastion: 8, blade: 12, cube: 4, depot: 10, crystal: 6 };
const CIVIC = {
  // Plattform auf Pfeilern: Deck mit hellem Rand und Positionslichtern
  deck(k, n) {
    const r = n === 4 ? 0.7 : 0.8, q = n === 4 ? Math.SQRT2 : 1, m = Math.max(8, n);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.prism({ n: 6, x: Math.cos(a) * r * 0.62, z: Math.sin(a) * r * 0.62, y: -0.25, rx: 0.07, h: 0.3, color: k.s.dark, cap: false }); }
    k.prism({ n, rx: r * 0.9, y: 0.025, h: 0.04, top: 1.1, color: k.s.dark, cap: false });
    k.prism({ n, rx: r, y: 0.065, h: 0.035, color: k.s.accent, roof: k.s.pad });
    for (let i = 0; i < m; i++) { const a = (i + 0.5) / m * TAU, e = n === 4 ? r * q * 0.7 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * 0.98 : r * 0.97; k.prism({ x: Math.cos(a) * e, z: Math.sin(a) * e, y: 0.1, rx: 0.012, h: 0.035, color: k.s.light, glow: 1, roofGlow: 1 }); }
  },
  // Rundes Wohnhaus, unten verglast
  pod(k, n) {
    k.prism({ n, rx: 0.2, h: 0.04, color: k.s.wall });
    k.prism({ n, rx: 0.175, y: 0.04, h: 0.13, color: k.s.glass, glow: 2, cap: false });
    k.prism({ n, rx: 0.21, y: 0.17, h: 0.03, color: k.s.accent, roof: k.s.roof });
    k.prism({ n, rx: 0.19, y: 0.2, h: 0.09, top: 0.35, color: k.s.roof });
  },
  // Turm aus versetzten Ringen mit Landedeck
  spire(k, n) {
    let y = 0;
    for (const [r, h] of [[0.2, 0.22], [0.165, 0.26], [0.13, 0.24]]) {
      k.prism({ n, rx: r, y, h, top: 0.94, color: k.s.glass, glow: 2, roof: k.s.roof });
      k.prism({ n, rx: r * 1.12, y: y + h, h: 0.025, color: k.s.wall, roof: k.s.roof });
      y += h + 0.025;
    }
    k.prism({ n, rx: 0.16, y, h: 0.02, top: 1.15, color: k.s.accent, roof: k.s.pad });
    k.prism({ x: 0.1, y, rx: 0.01, h: 0.2, top: 0.3, color: k.s.wall });
    k.prism({ x: 0.1, y: y + 0.2, rx: 0.014, h: 0.025, color: '#ff4a3a', glow: 3 });
  },
  turbine(k) {
    k.prism({ n: 8, rx: 0.035, h: 0.72, top: 0.5, color: '#e8edf2' });
    k.prism({ y: 0.7, rx: 0.06, rz: 0.028, h: 0.05, color: k.s.accent });
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU + 0.3, c = Math.cos(a), s = Math.sin(a), at = (d, e) => [0.07, 0.725 + c * d - s * e, s * d + c * e], col = rgb('#f4f7fa'), o = [0, 0];
      const p = [at(0.02, -0.02), at(0.02, 0.025), at(0.34, 0.006), at(0.34, -0.006)];
      for (const t of [[0, 1, 2], [0, 2, 3], [2, 1, 0], [3, 2, 0]]) k._tri(p[t[0]], p[t[1]], p[t[2]], col, 0, o, o, o);
    }
  },
  // Hafen: Lagerhalle, Container und Kran
  dock(k) {
    (FORM[k.s.form] || FORM.block).hall(k, -0.1, 0.12, 0.24, 0.15, 0.2);
    for (const [x, z, c] of [[0.24, -0.16, k.s.accent], [0.24, -0.06, '#c8743a'], [0.12, -0.22, k.s.roof], [-0.02, -0.22, '#4f8a5a']]) k.prism({ x, z, rx: 0.055, rz: 0.035, h: 0.07, color: c });
    k.prism({ x: 0.34, z: 0.16, rx: 0.025, h: 0.42, color: '#e8a82c' });
    k.prism({ x: 0.46, z: 0.16, y: 0.4, rx: 0.22, rz: 0.018, h: 0.03, color: '#e8a82c' });
  },
  // Gewächshaus: grünes Glas, nachts beleuchtet
  greenhouse(k, n) {
    k.prism({ n, rx: 0.17, h: 0.04, color: k.s.wall });
    k.dome({ n: Math.max(6, n), y: 0.04, r: 0.155, h: 0.13, steps: 3, color: '#5fae4e', glow: 2 });
  },
  solar(k) {
    for (const z of [-0.09, 0.03]) k.panel({ x: 0, z, y: 0.07, w: 0.15, d: 0.05, color: '#1c4fa0', frame: k.s.wall });
    k.prism({ x: 0.1, z: 0.12, rx: 0.04, h: 0.07, color: k.s.accent, roof: k.s.roof });
  },
  // Luftreiniger für Gift- und Vulkanwelten
  filter(k, n) {
    k.prism({ n, rx: 0.13, h: 0.1, color: k.s.dark });
    for (let i = 0; i < 3; i++) k.prism({ n, rx: 0.1, y: 0.1 + i * 0.12, h: 0.08, top: 1.2, color: k.s.wall, roof: k.s.dark });
    k.prism({ n, rx: 0.09, y: 0.46, h: 0.03, color: '#7dffc0', glow: 1, roofGlow: 1 });
  },
  pier(k) { for (const z of [-0.05, 0.05]) k.prism({ z, y: -0.2, rx: 0.02, h: 0.3, color: k.s.dark }); k.prism({ y: 0.06, rx: 0.03, rz: 0.1, h: 0.03, color: k.s.pad }); },
  // Schwimmende Algenfarm
  algae(k) {
    for (const z of [-0.2, 0, 0.2]) k.prism({ z, y: -0.05, rx: 0.3, rz: 0.07, h: 0.062, color: k.s.pad, roof: z ? '#3f7d3a' : '#5f9a3c' });
    for (const x of [-0.34, 0.34]) k.prism({ n: 6, x, rx: 0.02, h: 0.06, color: '#ffb040', glow: 1, roofGlow: 1 });
  },
  ferry(k) { boat(k); },
};
export const CIVIC_MODELS = Object.keys(CIVIC);

/** Stadtbau bzw. Hafenbau im Stil des Volkes, gleicher Maßstab wie die Gebäude (Fähre: Länge etwa 2). */
export function civicModel(kind, style) {
  const k = new Kit(style);
  CIVIC[kind](k, SIDES[style.form] || 12);
  return k;
}

function boat(k) {
  const s = k.s;
  k.prism({ n: 6, y: -0.1, rx: 1, rz: 0.3, h: 0.26, top: 1.08, color: s.accent, roof: s.pad });
  k.prism({ x: -0.15, y: 0.16, rx: 0.48, rz: 0.2, h: 0.2, color: s.glass, glow: 2, roof: s.roof });
  k.prism({ x: 0.05, y: 0.36, rx: 0.16, rz: 0.15, h: 0.14, top: 0.8, color: s.wall, roof: s.roof });
  k.prism({ x: -0.3, y: 0.36, rx: 0.02, h: 0.3, color: s.wall });
  k.prism({ x: -0.3, y: 0.66, rx: 0.035, h: 0.05, color: s.light, glow: 1, roofGlow: 1 });
}
/** Fahrendes Boot mit Kielwasser; Fahrtrichtung +x. */
export function boatModel(style) {
  const k = new Kit(style), foam = rgb('#dff2f7'), o = [0, 0];
  boat(k);
  for (const e of [1, -1]) { const t = [[0.4, 0.015, e * 0.22], [-2.6, 0.015, e * 0.75], [-2.6, 0.015, e * 0.5]]; if (e < 0) t.reverse(); k._tri(t[0], t[2], t[1], foam, 0, o, o, o); k._tri(t[0], t[1], t[2], foam, 0, o, o, o); }
  return k;
}

/**
 * Häuser passen sich dem Standort an: Schnee auf den Dächern kalter Welten, Wände und Beläge aus
 * örtlichem Gestein auf trockenen und lebensfeindlichen Welten.
 */
export function localStyle(style, dna) {
  const c = dna.visual?.colors || {}, t = dna.temperature ?? 280, cold = dna.type === 'ice' || t < 250;
  const dry = ['desert', 'barren', 'dwarf', 'volcanic', 'toxic'].includes(dna.type);
  return {
    ...style,
    ...(cold ? { roof: mixHex(style.roof, '#f4f9ff', 0.85), pad: mixHex(style.pad, '#e4eef6', 0.5) } : {}),
    ...(dry ? { wall: mixHex(style.wall, c.mid || '#a08060', 0.45), roof: mixHex(style.roof, c.low || '#a08060', 0.3), pad: mixHex(style.pad, c.mid || '#a08060', 0.45) } : {}),
  };
}

const NATURE = {
  tree(k, c) {
    k.prism({ n: 5, y: -0.2, rx: 0.07, h: 0.55, color: '#4a3622', cap: false });
    k.prism({ n: 6, y: 0.25, rx: 0.28, h: 0.28, top: 1.5, color: c.leaf, cap: false });
    k.prism({ n: 6, y: 0.53, rx: 0.42, h: 0.4, top: 0.45, lx: 0.05, color: c.leaf });
  },
  conifer(k, c) {
    k.prism({ n: 4, y: -0.2, rx: 0.05, h: 0.4, color: '#3d2d1e', cap: false });
    k.prism({ n: 6, y: 0.15, rx: 0.34, h: 0.55, top: 0.25, color: c.needle });
    k.prism({ n: 6, y: 0.5, rx: 0.24, h: 0.65, top: 0, color: c.needle });
  },
  cactus(k, c) {
    k.prism({ n: 6, y: -0.2, rx: 0.1, h: 1, top: 0.8, color: c.cactus });
    k.prism({ n: 5, x: 0.2, y: 0.3, rx: 0.06, h: 0.35, color: c.cactus });
    k.prism({ x: 0.12, y: 0.3, rx: 0.1, rz: 0.04, h: 0.08, color: c.cactus });
  },
  boulder(k, c) {
    k.prism({ n: 6, y: -0.2, rx: 0.5, rz: 0.4, h: 0.5, top: 0.72, lx: 0.06, color: c.rock, cap: false });
    k.prism({ n: 6, x: 0.06, y: 0.3, rx: 0.36, rz: 0.288, h: 0.2, top: 0.35, lz: 0.06, color: c.rock });
  },
  ice(k, c) {
    for (const [x, z, r, h, l] of [[0, 0, 0.18, 1.1, 0.1], [0.24, 0.1, 0.12, 0.6, 0.22], [-0.16, 0.2, 0.12, 0.45, -0.2]]) k.prism({ n: 5, x, z, y: -0.2, rx: r, h: h + 0.2, top: 0, lx: l, color: c.ice });
  },
  basalt(k, c) {
    for (const [x, z, h] of [[0, 0, 0.8], [0.25, 0.04, 0.5], [-0.12, 0.23, 0.6], [-0.16, -0.2, 0.35], [0.12, -0.22, 0.66]]) k.prism({ n: 6, x, z, y: -0.2, rx: 0.145, h: h + 0.2, color: c.rock });
  },
  vent(k, c) {
    k.prism({ n: 9, y: -0.2, rx: 0.65, h: 0.65, top: 0.36, color: c.rock, cap: false });
    k.prism({ n: 9, y: 0.43, rx: 0.235, h: 0.03, color: c.lava, glow: 1, roofGlow: 1 });
  },
  fungus(k, c) {
    for (const [x, z, s] of [[0, 0, 1], [0.34, 0.12, 0.55]]) {
      k.prism({ n: 5, x, z, y: -0.2, rx: 0.07 * s, h: 0.2 + 0.6 * s, color: c.stem, cap: false });
      k.prism({ n: 8, x, z, y: 0.55 * s, rx: 0.36 * s, h: 0.24 * s, top: 0.3, color: c.cap });
    }
  },
  shard(k, c) {
    for (const [x, z, r, h, l] of [[0, 0, 0.16, 0.95, 0.12], [0.22, -0.1, 0.1, 0.55, 0.2], [-0.18, 0.12, 0.11, 0.6, -0.22]]) {
      k.prism({ n: 6, x, z, y: -0.2, rx: r * 0.7, h: 0.2 + h * 0.6, top: 1.4, lx: l * 0.5, color: c.crystal, cap: false });
      k.prism({ n: 6, x: x + l * 0.5, z, y: h * 0.6, rx: r * 0.98, h: h * 0.4, top: 0, lx: l * 0.5, color: c.glint });
    }
  },
};
export const NATURE_MODELS = Object.keys(NATURE);

const mixHex = (a, b, t) => {
  const n = (s, i) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) * (1 - t) + n(b, i) * t).toString(16).padStart(2, '0')).join('')}`;
};

/** Naturmodell in den Farben des Planeten (`visual` der DNA), Höhe etwa 1. */
export function natureModel(kind, visual = {}) {
  const c = visual.colors || {}, low = c.low || '#546827', high = c.high || '#8a8278', peak = c.peak || '#e9edf1';
  const k = new Kit({});
  NATURE[kind](k, {
    leaf: mixHex(low, '#3f7a2a', 0.55), needle: mixHex(low, '#1f4a2c', 0.65), cactus: mixHex(low, '#4f7a3a', 0.75), rock: mixHex(high, '#77726c', 0.25),
    ice: '#bfe4f2', lava: visual.lava_color || '#ff5a1f', stem: mixHex(peak, '#d8d0b8', 0.5), cap: mixHex(high, visual.atmosphere_color || '#b8d040', 0.6),
    crystal: high, glint: peak,
  });
  return k;
}
