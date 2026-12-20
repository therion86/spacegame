// Verkehrswege der Völker: Straße, Dammweg, Leuchtspur, Magnetschiene, Güterbahn, Kristallpfad
// (docs/GRAPHICS.md). Reine Geometrie ohne Three.js. Ein Weg ist ein Band aus linken und rechten
// Randpunkten; jedes Volk legt darauf sein eigenes Querprofil.
import { rgb } from './colonyKit.js';

/** Flughöhe der Fahrzeuge über dem Weg je Verkehrssystem. */
const HOVER = { road: 0.0001, rampart: 0.0001, current: 0.0012, conduit: 0.0009, rail: 0.0003, arc: 0.0014 };
export const TRANSITS = Object.keys(HOVER);
export const hoverOf = (style) => HOVER[style.transit] ?? HOVER.road;

/**
 * Verkehrssystem der Entwicklungsstufe: Vor `transit_from` nutzt ein Volk gewöhnliche Straßen und
 * Wagen in seinen Farben, danach sein eigenes System samt Fahrzeugen.
 */
export function transitStyle(style, stage) {
  return stage >= (style.transit_from ?? 1) ? style : { ...style, transit: 'road', vehicle: 'rover' };
}
/** Entwicklungsanteil (0 … 1) → Stufe 1 … 8. */
export const stageOf = (dev) => Math.floor(1 + 7 * dev + 1e-6);

export const meshData = () => ({ position: [], normal: [], aCol: [], aGlow: [] });

/**
 * Hängt einen Weg an die Sammelfelder an.
 * @param {{left: number[][], right: number[][], lit: boolean, disc?: boolean}} way disc: Wendeplatz statt Fahrbahn
 */
export function addTransit(out, { left, right, lit, disc }, style) {
  const base = rgb(style.road), edge = rgb(style.pad), light = rgb(style.light), accent = rgb(style.accent), metal = rgb(style.roof), dark = rgb(style.dark), white = rgb('#d8d4c4');
  for (let i = 0; i < left.length - 1; i++) {
    const at = (s, t, h) => {
      const p = [0, 1, 2].map((j) => (left[i][j] * (1 - t) + left[i + 1][j] * t) * (1 - s) + (right[i][j] * (1 - t) + right[i + 1][j] * t) * s), k = 1 + h;
      return [p[0] * k, p[1] * k, p[2] * k];
    };
    const quad = (a, b, c, d, color, g) => {
      const l = Math.hypot(...a);
      for (const p of [a, b, c, b, d, c]) { out.position.push(...p); out.normal.push(a[0] / l, a[1] / l, a[2] / l); out.aCol.push(...color); out.aGlow.push(g, 1); }
    };
    const flat = (s0, s1, t0, t1, h, color, g = 0) => quad(at(s0, t0, h), at(s1, t0, h), at(s0, t1, h), at(s1, t1, h), color, g);
    // Balken: Oberseite und beide Flanken, von h0 bis h1
    const beam = (s0, s1, t0, t1, h0, h1, color, g = 0, side = color) => {
      flat(s0, s1, t0, t1, h1, color, g);
      for (const s of [s0, s1]) quad(at(s, t0, h0), at(s, t0, h1), at(s, t1, h0), at(s, t1, h1), side, 0);
    };
    if (disc) {
      // Wendeplatz: gefüllte Scheibe im Belag des Volkes mit hellem Rand
      const fill = { road: base, rampart: edge, current: accent, conduit: dark, rail: edge, arc: metal }[style.transit] || base;
      flat(0.14, 1, 0, 1, 0.00005, fill);
      flat(0, 0.14, 0, 1, 0.00005, style.transit === 'road' || style.transit === 'rail' ? edge : light, style.transit === 'road' || style.transit === 'rail' ? 0 : 1);
      continue;
    }
    switch (style.transit) {
      case 'rampart':                                             // Dammweg: Steinplatten zwischen Mauern mit Glutschlitzen
        flat(0.1, 0.9, 0, 0.94, 0, edge); flat(0.1, 0.9, 0.94, 1, 0, dark);
        for (const s of [0, 0.9]) beam(s, s + 0.1, 0, 1, -0.0004, 0.0005, dark);
        if (lit && i % 2) for (const s of [0.02, 0.92]) flat(s, s + 0.06, 0.3, 0.7, 0.00056, light, 1);
        break;
      case 'current':                                             // Leuchtspur: kein Belag, zwei Leitlinien im Bewuchs
        flat(0.16, 0.34, 0, 1, 0.0001, accent); flat(0.66, 0.84, 0, 1, 0.0001, accent);
        flat(0.23, 0.27, 0, 1, 0.00018, light, 1); flat(0.73, 0.77, 0, 1, 0.00018, light, 1);
        break;
      case 'conduit':                                             // Magnetschiene: zwei erhöhte Träger mit Lichtfuge
        for (const s of [0.12, 0.62]) { beam(s, s + 0.26, 0, 1, -0.0005, 0.0007, metal, 0, dark); flat(s + 0.1, s + 0.16, 0, 1, 0.00076, light, 1); }
        if (i % 2) beam(0.1, 0.9, 0.42, 0.58, -0.0005, 0.0004, dark);
        break;
      case 'rail':                                                // Güterbahn: Schotter, Schwellen, zwei Gleise
        flat(0.02, 0.98, 0, 1, 0, edge);
        for (const t of [0.1, 0.35, 0.6, 0.85]) flat(0.08, 0.92, t, t + 0.09, 0.00008, dark);
        for (const s of [0.14, 0.34, 0.62, 0.82]) beam(s, s + 0.04, 0, 1, 0, 0.0002, metal);
        if (lit && i % 4 === 1) beam(0.46, 0.54, 0.45, 0.55, 0, 0.0012, light, 1, dark);
        break;
      case 'arc':                                                 // Kristallpfad: schwebende Platten über einem Lichtband
        for (const t of [0.04, 0.54]) beam(0.1, 0.9, t, t + 0.4, 0.0007, 0.0011, metal, 0, edge);
        flat(0.47, 0.53, 0, 1, 0.0004, light, 1);
        if (lit && i % 2) for (const s of [0.1, 0.82]) flat(s, s + 0.08, 0.2, 0.28, 0.00118, light, 1);
        break;
      default:                                                    // Straße: Asphalt, Bordstein, Mittelstreifen, Laternen
        flat(0, 0.14, 0, 1, 0, edge); flat(0.14, 0.86, 0, 1, 0, base); flat(0.86, 1, 0, 1, 0, edge);
        if (lit) { flat(0.47, 0.53, 0.3, 0.7, 0.00008, white); const s = i % 2 ? 0 : 0.86; flat(s, s + 0.14, 0.44, 0.56, 0.0001, light, 1); }
    }
  }
  return out;
}
