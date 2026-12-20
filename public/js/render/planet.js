// Prozeduraler Planetenrenderer (Three.js / WebGL).
// Die Darstellung wird vollständig aus der serverseitigen Planet-DNA abgeleitet:
// gleiche DNA → gleiches Erscheinungsbild bei jedem Besuch.
import * as THREE from 'three';
import { PLANET_VERT, PLANET_FRAG, CLOUD_FRAG, ATMO_VERT, ATMO_FRAG, RING_VERT, RING_FRAG } from './shaders.js';
import { graphics } from '../core/settings.js';
import { settlementsFor, habitatFor, devFraction, MAX_SETTLEMENTS } from './settlements.js';
import { buildDistrict, buildingMaterial, kitGeometry } from './colonyDistrict.js';
import { buildLand } from './colonyLand.js';
import { buildingModel } from './colonyKit.js';
import { frameAt, SITE_SCALE } from './colonyLayout.js';

const col = (hex, fallback = '#888888') => new THREE.Color(hex || fallback);
/** Siedlungsstil → Shaderwert: 1 = realistisch (Terraner), 0 = Standard. */
export const styleValue = (style) => (style === 'realistic' ? 1 : 0);
/** Sonnenrichtung relativ zur Kamera (Licht kommt von links vorne). */
export const SUN_DIR = new THREE.Vector3(-1.0, 0.25, 0.45).normalize();
/** Seitlicheres Licht für Vorschaubilder bewohnter Planeten: Tag- und Nachtseite gleichzeitig sichtbar. */
const THUMB_SUN = new THREE.Vector3(-1.0, 0.22, 0.28).normalize();
const TAU = Math.PI * 2;

function qualityParams() {
  const q = graphics().quality;
  return {
    low: { seg: 64, oct: 4, pr: 1 },
    medium: { seg: 128, oct: 5, pr: 1.5 },
    high: { seg: 192, oct: 7, pr: 2 },
  }[q] || { seg: 128, oct: 5, pr: 1.5 };
}

/** Deterministischer Startwinkel der Rotation (gleicher Planet → gleiche Ortszeit). */
function spinPhase(dna) {
  return (((dna.seed ?? 0) * 0.6180339887) % 1) * TAU;
}

/**
 * Baut die Szene-Objekte eines Planeten aus der DNA.
 * opts.development: Entwicklungswert der Kolonie (1,0 … 8,0, 0 = unbewohnt).
 * opts.style: Siedlungsstil des Volkes (`settlement_style` der Spezies; 'realistic' oder Standard).
 * opts.satellites / opts.aircraft: Stufen der Satellitentechnik und Flugkontrolle des Besitzers
 *   (Feld `orbital` der API: satellites, air_traffic). opts.static: Standbild ohne Flugverkehr.
 * opts.colony: Kolonieviertel mit einzelnen Gebäuden { defs, architecture, levels, construction },
 *   siehe colonyDistrict.js. Ohne `levels` (fremde Kolonien, deren Ausbau der Client nicht kennt) entstehen nur
 *   Gelände und Wohnstädte nach dem Entwicklungswert.
 */
export function buildPlanetGroup(dna, opts = {}) {
  const v = dna.visual || {};
  const q = opts.quality || qualityParams();
  const group = new THREE.Group();
  const mode = dna.type === 'gas_giant' || dna.type === 'ice_giant' ? 1 : (dna.type === 'barren' || dna.type === 'dwarf' ? 2 : 0);
  const c = v.colors || {};
  const off = v.noise_offset || [0, 0, 0];
  const uniforms = {
    uMode: { value: mode },
    uOctaves: { value: q.oct },
    uOffset: { value: new THREE.Vector3(off[0] * 0.05, off[1] * 0.05, off[2] * 0.05) },
    uScale: { value: v.continent_scale ?? 1.4 },
    uRough: { value: v.roughness ?? 0.5 },
    uMountain: { value: v.mountain ?? 0.5 },
    uSea: { value: v.sea_level ?? -1 },
    uIce: { value: v.ice_caps ?? 0 },
    uLava: { value: v.lava ?? 0 },
    uGlow: { value: v.emissive_glow ?? 0 },
    uCraters: { value: v.craters ?? 0 },
    cDeep: { value: col(c.deep) }, cShallow: { value: col(c.shallow) }, cLow: { value: col(c.low) },
    cMid: { value: col(c.mid) }, cHigh: { value: col(c.high) }, cPeak: { value: col(c.peak, '#ffffff') },
    cLava: { value: col(v.lava_color, '#ff5a1f') }, cAtm: { value: col(v.atmosphere_color, '#88aaff') },
    cB1: { value: col(c.band1) }, cB2: { value: col(c.band2) }, cB3: { value: col(c.band3) }, cB4: { value: col(c.band4) },
    uBands: { value: v.bands || 12 }, uTurb: { value: v.turbulence || 0.5 },
    uStorm: { value: v.storm ? new THREE.Vector4(v.storm.lat * 1.2, v.storm.lon, v.storm.size, 1) : new THREE.Vector4(0, 0, 0.1, 0) },
    uAtm: { value: mode === 1 ? 0.6 : (v.atmosphere_strength ?? 0.4) },
    uSettle: { value: settleUniform(dna) },
    uDev: { value: devFraction(opts.development) },
    uInhabited: { value: (opts.development ?? 0) >= 1 ? 1 : 0 },
    uSettleKind: { value: Array.from({ length: MAX_SETTLEMENTS }, (_, i) => settlementsFor(dna)[i]?.[4] ?? 0) },
    uMarine: { value: habitatFor(dna).marine },
    uDomes: { value: habitatFor(dna).domes },
    uArid: { value: habitatFor(dna).arid },
    uIceWorld: { value: habitatFor(dna).iceWorld },
    uStyle: { value: styleValue(opts.style) },
    uPaint: { value: 1 },
    uTemp: { value: dna.temperature ?? 280 },
    uTime: { value: 0 },
    uSun: { value: SUN_DIR.clone() },
    uSunColor: { value: col(v.star_tint, '#fff6ea').multiplyScalar(1.35) },
    uPollution: { value: opts.pollution ?? 0 },
  };
  const geo = new THREE.SphereGeometry(1, q.seg, Math.round(q.seg * 0.75));
  const surface = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, uniforms,
  }));
  group.add(surface);

  let clouds = null;
  const coverage = v.cloud_coverage ?? 0;
  if (mode !== 1 && coverage > 0.03) {
    clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, Math.max(48, q.seg / 2), Math.max(36, q.seg * 0.375)), new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false,
      uniforms: {
        uOffset: { value: new THREE.Vector3(off[2] * 0.03, off[0] * 0.03, off[1] * 0.03) },
        cCloud: { value: col(v.cloud_color, '#ffffff') }, uSun: uniforms.uSun,
        uCoverage: { value: coverage }, uScale: { value: v.cloud_scale ?? 2.5 }, uTime: { value: 0 },
        uOctaves: { value: Math.max(3, q.oct - 1) },
        uClear: { value: new THREE.Vector4(0, 1, 0, 0) },
      },
    }));
    group.add(clouds);
  }

  let atmo = null;
  const atmStrength = mode === 1 ? 0.7 : (v.atmosphere_strength ?? 0);
  if (atmStrength > 0.04) {
    const s = 1.0 + 0.025 + atmStrength * 0.035;
    atmo = new THREE.Mesh(new THREE.SphereGeometry(s, 64, 48), new THREE.ShaderMaterial({
      vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false,
      uniforms: { cAtm: uniforms.cAtm, uSun: uniforms.uSun, uStrength: { value: Math.min(1, 0.35 + atmStrength) }, uLimbZ: { value: Math.sqrt(1 - 1 / (s * s)) } },
    }));
    group.add(atmo);
  }

  let ring = null;
  if (dna.ring) {
    const r = dna.ring;
    ring = new THREE.Mesh(new THREE.RingGeometry(r.inner, r.outer, 160, 1), new THREE.ShaderMaterial({
      vertexShader: RING_VERT, fragmentShader: RING_FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      uniforms: {
        uInner: { value: r.inner }, uOuter: { value: r.outer }, uOpacity: { value: r.opacity }, uBands: { value: r.bands },
        uSeed: { value: (dna.seed % 1000) * 0.37 }, cRing: { value: col(r.color) }, uSun: uniforms.uSun,
        uPlanetPos: { value: new THREE.Vector3() }, uPlanetRadius: { value: 1.0 },
      },
    }));
    ring.rotation.x = -Math.PI / 2 + 0.35 + r.tilt;
    group.add(ring);
  }

  // Orbitale Infrastruktur: Satelliten je Stufe Satellitentechnik, ein Orbitalring ab Stufe 7
  const dev = uniforms.uDev.value;
  const inhabited = uniforms.uInhabited.value > 0 && mode !== 1;
  const orbit = inhabited ? buildOrbitals(dna, dev, opts.satellites ?? 0) : null;
  if (orbit) group.add(orbit.group);

  // Flugverkehr je Stufe Flugkontrolle: vorerst nur realistischer Siedlungsstil (Terraner),
  // nicht unter Kuppeln (keine nutzbare Atmosphäre) und nicht in Vorschaubildern.
  const air = inhabited && !opts.static && mode === 0 && styleValue(opts.style) === 1 && habitatFor(dna).domes < 0.5
    ? buildAirTraffic(dna, uniforms, opts.aircraft ?? 0) : null;
  if (air) surface.add(air.group);

  // Kolonieviertel: einzelne Gebäude, Straßen und Verkehr rund um die Hauptstadt
  const district = inhabited && !opts.static && opts.colony?.architecture && opts.colony.levels
    ? buildDistrict(dna, uniforms, { defs: opts.colony.defs, style: opts.colony.architecture, shadows: graphics().quality !== 'low' }) : null;
  if (district) {
    district.set(opts.colony.levels, opts.colony.construction || {});
    surface.add(district.group);
  }
  // Umland dazu: Geländerelief, Bewuchs und Wohnstadt, damit die Gebäude nicht auf einer glatten Kugel stehen
  const land = inhabited && !opts.static && opts.colony?.architecture ? buildLand(dna, uniforms, { defs: opts.colony.defs, style: opts.colony.architecture, quality: graphics().quality, octaves: q.oct, sites: district?.builtSites, siteRoads: district?.siteRoads }) : null;
  if (land) {
    surface.add(land.group);
    surface.material.visible = false;
    uniforms.uPaint.value = 0;       // Städte stehen als Modelle da, nichts mehr aufmalen
  }

  // Achsneigung
  const tilt = THREE.MathUtils.degToRad(Math.min(dna.axial_tilt ?? 15, 40));
  group.rotation.z = tilt * 0.6;

  const rotSpeed = TAU / Math.max(8, dna.rotation_hours || 24) / 40; // Zeitraffer-Darstellung
  const phase = spinPhase(dna);
  const capital = inhabited ? settlementsFor(dna)[0] || null : null;
  const tmp = { cap: new THREE.Vector3(), axis: new THREE.Vector3(), sun: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() };
  return {
    group, surface, clouds, atmo, ring, uniforms, capital, district, land,
    extent: orbit?.extent ?? 1.06,
    /** Rotationsperiode in Weltzeit-Millisekunden. */
    periodMs: Math.max(1, dna.rotation_hours || 24) * 3_600_000,
    phase,
    /**
     * @param {number} t Sekunden seit Start (Wolkendrift, Satelliten)
     * @param {number|undefined} spin Rotationswinkel (Echtzeitmodus); ohne Angabe Zeitraffer
     * @param {number} focus 0 = Blick aus dem Orbit, 1 = Nahansicht einer Stadt
     * @param {number[]} center betrachtete Stadt (dort lichten sich die Wolken)
     */
    update(t, spin, focus = 0, center = capital) {
      uniforms.uTime.value = t;
      const angle = spin ?? t * rotSpeed;
      surface.rotation.y = angle;
      if (clouds) {
        clouds.rotation.y = spin === undefined ? t * rotSpeed * 1.25 : angle + t * 0.004;
        clouds.material.uniforms.uTime.value = t;
        // Über dem Kolonieviertel lichtet sich die Wolkendecke, in der Nahansicht vollständig
        if (land) {
          const c = tmp.a.set(center[0], center[1], center[2]).applyAxisAngle(tmp.axis.set(0, 1, 0), angle - clouds.rotation.y);
          clouds.material.uniforms.uClear.value.set(c.x, c.y, c.z, 0.7 + 0.3 * focus);
        }
      }
      orbit?.update(t);
      air?.update(t);
      if (ring) ring.material.uniforms.uPlanetPos.value.setFromMatrixPosition(group.matrixWorld);
    },
    /**
     * Ortszeit der Hauptstadt aus dem Stundenwinkel zwischen Sonne und Hauptstadt
     * um die geneigte Rotationsachse. sunLocal: Sonnenrichtung im Bezugssystem der Gruppe.
     * @returns {{hours: number, daylight: number}|null} daylight: −1 (Mitternacht) … 1 (Mittag)
     */
    localTime(sunLocal = SUN_DIR) {
      if (!capital) return null;
      const { cap, axis, sun, a, b } = tmp;
      cap.set(capital[0], capital[1], capital[2]).applyAxisAngle(axis.set(0, 1, 0), surface.rotation.y).applyQuaternion(group.quaternion);
      axis.set(0, 1, 0).applyQuaternion(group.quaternion);
      sun.copy(sunLocal).normalize();
      a.copy(sun).addScaledVector(axis, -sun.dot(axis));
      b.copy(cap).addScaledVector(axis, -cap.dot(axis));
      const phi = Math.atan2(axis.dot(a.clone().cross(b)), a.dot(b));
      const hours = (((12 + (phi / TAU) * 24) % 24) + 24) % 24;
      return { hours, daylight: cap.dot(sun) };
    },
    /** Rotationswinkel, bei dem die Hauptstadt der Kamera (+z) zugewandt kurz hinter der Abendgrenze liegt. */
    showcaseSpin() {
      if (!capital) return 3 * rotSpeed;
      return -Math.atan2(capital[0], capital[2]) + 0.45;
    },
    dispose() {
      district?.dispose();
      land?.dispose();
      group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    },
  };
}

function settleUniform(dna) {
  const list = settlementsFor(dna);
  const out = [];
  for (let i = 0; i < MAX_SETTLEMENTS; i++) {
    const s = list[i];
    out.push(s ? new THREE.Vector4(s[0], s[1], s[2], s[3]) : new THREE.Vector4(0, 1, 0, 9)); // 9 = nie gegründet
  }
  return out;
}

function seeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Satelliten je Stufe Satellitentechnik (bis 20 Stufen auf bis zu 4 Bahnebenen). */
export const SATELLITES_PER_LEVEL = 7;
/** Flüge je Stufe Flugkontrolle und gegründeter Stadt (Obergrenze MAX_FLIGHTS). */
export const FLIGHTS_PER_LEVEL = 4;
const MAX_FLIGHTS = 64;

/** Satelliten (mehrere Bahnebenen) und ab Entwicklungsstufe 7 ein Orbitalring mit Positionslichtern. */
function buildOrbitals(dna, dev, satLevel) {
  const count = Math.max(0, Math.round(satLevel)) * SATELLITES_PER_LEVEL;
  const hasRing = dev >= 6 / 7 - 1e-6;
  if (count === 0 && !hasRing) return null;
  const group = new THREE.Group();
  const rnd = seeded((dna.seed ?? 7) ^ 0x5a17e);
  const planes = [];
  const shells = count === 0 ? 0 : Math.min(4, 1 + Math.floor(satLevel / 5));
  for (let k = 0; k < shells; k++) {
    const n = Math.ceil(count / shells);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, r = 1.07 + rnd() * 0.13;
      pos.set([Math.cos(a) * r, (rnd() - 0.5) * 0.012, Math.sin(a) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xe6eeff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }));
    const plane = new THREE.Group();
    plane.rotation.set((rnd() - 0.5) * 1.6, rnd() * TAU, (rnd() - 0.5) * 0.8);
    plane.add(pts);
    group.add(plane);
    planes.push({ obj: pts, speed: 0.05 + rnd() * 0.08 });
  }
  let extent = 1.06;
  if (hasRing) {
    const R = 1.26;
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(R, 0.006, 6, 220), new THREE.MeshBasicMaterial({ color: 0x8c96a3, transparent: true, opacity: 0.9 }));
    ringMesh.rotation.x = Math.PI / 2;
    group.add(ringMesh);
    const n = 90, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pos.set([Math.cos(a) * R, 0, Math.sin(a) * R], i * 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    group.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffc97a, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false })));
    extent = R + 0.02;
  }
  return {
    group, extent,
    update(t) { for (const p of planes) p.obj.rotation.y = t * p.speed; },
  };
}

const AIR_VERT = /* glsl */`
attribute float aFade;   // 0 = Flugzeug, 1 = Ende des Kondensstreifens
attribute float aAlpha;  // Ein- und Ausblenden beim Start und bei der Landung
attribute float aPhase;
uniform vec3 uSun;
uniform float uTime;
uniform float uPx;
varying float vA;
varying vec3 vCol;
void main() {
  vec3 n = normalize(mat3(modelMatrix) * position);
  float day = smoothstep(-0.05, 0.3, dot(n, normalize(uSun)));
  #ifdef HEAD
    // Positionslicht weiß, Antikollisionslicht rot blinkend; tagsüber ein heller Rumpf
    float blink = step(0.82, fract(uTime * 1.1 + aPhase));
    vCol = mix(mix(vec3(1.0, 0.9, 0.75), vec3(1.0, 0.16, 0.1), blink), vec3(0.95, 0.96, 0.98), day);
    vA = aAlpha * mix(1.0 + blink * 0.3, 0.6, day);
    gl_PointSize = uPx * mix(2.6, 1.0, day);
  #else
    // Kondensstreifen im Sonnenlicht, nachts eine schwache warme Lichtspur
    vCol = mix(vec3(1.0, 0.82, 0.55), vec3(0.95, 0.97, 1.0), day);
    vA = aAlpha * (1.0 - aFade) * mix(0.22, 0.5, day);
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const AIR_FRAG = /* glsl */`
varying float vA;
varying vec3 vCol;
void main() {
  float a = vA;
  #ifdef HEAD
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    a *= exp(-d * 13.0) * 1.3;  // heller Kern mit Lichthof
  #endif
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol * a, a);
}`;

/**
 * Flugverkehr: Flugzeuge auf Großkreisbahnen zwischen den gegründeten Städten (ohne zweite
 * Stadt zu Zielen im Umland), tagsüber mit Kondensstreifen, nachts mit Positionslichtern.
 * Die Anzahl wächst mit der Stufe der Flugkontrolle und der Zahl der Städte.
 */
function buildAirTraffic(dna, uniforms, level) {
  if (level <= 0) return null;
  const dev = uniforms.uDev.value;
  const cities = settlementsFor(dna).filter((s) => dev >= s[3]).map((s) => new THREE.Vector3(s[0], s[1], s[2]).normalize());
  if (!cities.length) return null;
  const rnd = seeded((dna.seed ?? 7) ^ 0xa1f7);
  const n = Math.min(MAX_FLIGHTS, Math.round(level * FLIGHTS_PER_LEVEL * (1 + 0.5 * (cities.length - 1))));
  const ALT = 1.03, TRAIL = 10, TRAIL_RAD = 0.07;
  const flights = [];
  for (let i = 0; i < n; i++) {
    // Hauptstadt als Drehkreuz bevorzugt
    const a = cities[rnd() < 0.45 ? 0 : Math.floor(rnd() * cities.length)];
    let b = null;
    if (cities.length > 1 && rnd() < 0.8) {
      b = cities[Math.floor(rnd() * cities.length)];
      if (b === a) b = null;
    }
    if (!b) {
      // Ziel im Umland bzw. auf anderen Kontinenten: zufällige Richtung, 0,3–1,2 rad entfernt
      const t = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(a).normalize();
      b = a.clone().applyAxisAngle(t, 0.3 + rnd() * 0.9);
    }
    const omega = Math.acos(Math.max(-1, Math.min(1, a.dot(b))));
    if (omega < 0.05) continue;
    flights.push({ a, b, omega, dur: 12 + omega * 26 + rnd() * 6, phase: rnd() * 10 });
  }
  if (!flights.length) return null;
  const m = flights.length;

  const trailPos = new Float32Array(m * (TRAIL - 1) * 2 * 3);
  const trailFade = new Float32Array(m * (TRAIL - 1) * 2);
  const trailAlpha = new Float32Array(m * (TRAIL - 1) * 2);
  for (let i = 0; i < m; i++) {
    for (let k = 0; k < TRAIL - 1; k++) {
      const o = (i * (TRAIL - 1) + k) * 2;
      trailFade[o] = k / (TRAIL - 1);
      trailFade[o + 1] = (k + 1) / (TRAIL - 1);
    }
  }
  const headPos = new Float32Array(m * 3);
  const headAlpha = new Float32Array(m);
  const headPhase = Float32Array.from(flights, (f) => f.phase % 1);

  // Punktgröße in Bildschirmpixeln: mit der Pixeldichte des Renderers skalieren
  const px = 2.8 * Math.min(globalThis.devicePixelRatio || 1, qualityParams().pr);
  const common = { uSun: uniforms.uSun, uTime: uniforms.uTime, uPx: { value: px } };
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('aFade', new THREE.BufferAttribute(trailFade, 1));
  trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(trailAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(trailFade.length), 1));
  const trails = new THREE.LineSegments(trailGeo, new THREE.ShaderMaterial({
    vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, uniforms: common,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.BufferAttribute(headPos, 3).setUsage(THREE.DynamicDrawUsage));
  headGeo.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(m), 1));
  headGeo.setAttribute('aAlpha', new THREE.BufferAttribute(headAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  headGeo.setAttribute('aPhase', new THREE.BufferAttribute(headPhase, 1));
  const heads = new THREE.Points(headGeo, new THREE.ShaderMaterial({
    vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, uniforms: common, defines: { HEAD: '' },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, // vormultipliziert, additiv
  }));
  trails.frustumCulled = false;
  heads.frustumCulled = false;
  const group = new THREE.Group();
  group.add(trails, heads);

  const out = new THREE.Vector3();
  // Punkt auf dem Großkreis von a nach b (s = 0 … 1, rückwärts bei ungeraden Umläufen)
  const at = (f, s, back) => {
    const u = back ? 1 - s : s;
    const w = Math.sin(f.omega);
    out.copy(f.a).multiplyScalar(Math.sin((1 - u) * f.omega) / w).addScaledVector(f.b, Math.sin(u * f.omega) / w);
    return out.multiplyScalar(ALT);
  };
  return {
    group,
    update(t) {
      for (let i = 0; i < m; i++) {
        const f = flights[i];
        const cyc = t / f.dur + f.phase;
        const c = Math.floor(cyc);
        const s = cyc - c;
        const back = (c & 1) === 1;
        const env = Math.min(1, s / 0.06, (1 - s) / 0.06);
        headAlpha[i] = env;
        at(f, s, back).toArray(headPos, i * 3);
        const ds = TRAIL_RAD / f.omega / (TRAIL - 1);
        for (let k = 0; k < TRAIL - 1; k++) {
          const o = (i * (TRAIL - 1) + k) * 2;
          at(f, Math.max(0, s - k * ds), back).toArray(trailPos, o * 3);
          at(f, Math.max(0, s - (k + 1) * ds), back).toArray(trailPos, (o + 1) * 3);
          trailAlpha[o] = env;
          trailAlpha[o + 1] = env;
        }
      }
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.attributes.aAlpha.needsUpdate = true;
      headGeo.attributes.position.needsUpdate = true;
      headGeo.attributes.aAlpha.needsUpdate = true;
    },
  };
}

/**
 * Interaktive Planetenansicht (eine WebGL-Instanz je Ansicht).
 * Pausiert automatisch, wenn unsichtbar.
 */
export class PlanetView {
  /**
   * @param {HTMLElement} container
   * @param {{interactive?: boolean, fill?: number, offsetX?: number}} opts
   *   fill: Anteil der kleineren Ansichtsdimension, den der Planet (inkl. Ringe/Atmosphäre) einnimmt.
   */
  constructor(container, { interactive = true, fill = 0.8, offsetX = 0 } = {}) {
    this.container = container;
    const q = qualityParams();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    this.renderer.setClearColor(0x000000, 0);
    container.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.02, 100);
    this.fill = fill;
    this.zoom = 1;
    this.boundRadius = 1.06;
    this.fitDistance = 3;
    this.offsetX = offsetX;
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.planet = null;
    this.running = false;
    this.visible = true;
    this.t0 = performance.now();
    this.drag = null;
    this.rot = { x: 0.15, y: 0 };
    // Nahansicht des Kolonieviertels: Ziel (0/1), aktueller Übergang, Blickwinkel und Abstand
    this.focusTarget = 0;
    this.focus = 0;
    this.near = { az: 1.1, el: 0.6, zoom: 1 };
    // Betrachtete Stadt (Index in towns) und laufender Flug dorthin; center folgt auch dem freien Verschieben
    this.town = 0;
    this.spot = { center: new THREE.Vector3(0, 0, 1), radius: 0.17, flight: null };
    this.onFocus = null;
    this.resize();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this._io = new IntersectionObserver((e) => { this.visible = e[0]?.isIntersecting ?? true; });
    this._io.observe(container);
    if (interactive) this._bindControls();
    this._loop = this._loop.bind(this);
  }

  _bindControls() {
    const el = this.renderer.domElement;
    el.style.cursor = 'grab';
    el.addEventListener('contextmenu', (e) => { if (this.focusTarget) e.preventDefault(); });
    el.addEventListener('pointerdown', (e) => { this.drag = { pan: e.button === 2 || e.shiftKey, px: e.clientX, py: e.clientY, x: e.clientX, y: e.clientY, rx: this.rot.x, ry: this.rot.y, az: this.near.az, el: this.near.el }; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      if (this.focusTarget && this.drag.pan) {
        this.panBy(e.clientX - this.drag.px, e.clientY - this.drag.py);
        this.drag.px = e.clientX; this.drag.py = e.clientY;
        return;
      }
      if (this.focusTarget) {
        this.near.az = this.drag.az + (e.clientX - this.drag.x) * 0.005;
        this.near.el = Math.max(0.14, Math.min(1.45, this.drag.el + (e.clientY - this.drag.y) * 0.004));
        return;
      }
      this.rot.y = this.drag.ry + (e.clientX - this.drag.x) * 0.006;
      this.rot.x = Math.max(-1.2, Math.min(1.2, this.drag.rx + (e.clientY - this.drag.y) * 0.006));
    });
    const up = () => { this.drag = null; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = 1 + Math.sign(e.deltaY) * 0.08;
      if (this.focusTarget) {
        if (f > 1 && this.near.zoom >= 1.6) this.setFocus(false);   // weiter heraus: zurück in den Orbit
        else this.near.zoom = Math.max(0.3, Math.min(1.6, this.near.zoom * f));
        return;
      }
      if (f < 1 && this.zoom <= 0.45 && this.planet?.land) { this.setFocus(true, false, this.townAt(e.clientX, e.clientY, Infinity) ?? 0); return; }
      this.zoom = Math.max(0.45, Math.min(2.5, this.zoom * f));
    }, { passive: false });
  }

  /**
   * @param {object} dna
   * @param {{development?: number, spin?: 'real'|'fast', clock?: () => number, speed?: number}} opts
   *   spin 'real': Rotation folgt der Weltzeit (clock, ms) – Tag und Nacht entsprechen der Ortszeit.
   *   spin 'fast': beschleunigte Schaudarstellung. Standard aus den Grafikeinstellungen.
   *   faceCapital: Startblick auf die Hauptstadt statt auf den Nullmeridian.
   */
  setPlanet(dna, opts = {}) {
    if (this.planet) {
      this.pivot.remove(this.planet.group);
      this.planet.dispose();
    }
    this.planet = buildPlanetGroup(dna, opts);
    this.town = 0;
    const home = this._townView(0);
    if (home) Object.assign(this.spot, { center: new THREE.Vector3(...home.center), radius: home.radius, flight: null });
    this.pivot.add(this.planet.group);
    this.spinMode = opts.spin || graphics().rotation || 'real';
    this.clock = opts.clock || (() => Date.now());
    this.speed = Math.max(1, opts.speed || 1);
    this.boundRadius = Math.max(this.planet.extent, dna.ring ? dna.ring.outer * 0.92 : 1.06);
    this.fitCamera();
    if (opts.faceCapital && this.planet.capital) {
      this.planet.update(0, this._spin());
      const c = this._capitalLocal();
      this.rot.y = -Math.atan2(c.x, c.z);
      this.rot.x = Math.max(-1.2, Math.min(1.2, Math.atan2(c.y, Math.hypot(c.x, c.z))));
    }
  }

  /** Richtung der Hauptstadt vor der Drehung durch die Ansicht. */
  _capitalLocal() { return this._toView(this.planet.capital); }

  /** Punkt der Oberfläche vor der Drehung durch die Ansicht. */
  _toView(c) {
    return new THREE.Vector3(c[0], c[1], c[2]).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.planet.surface.rotation.y).applyQuaternion(this.planet.group.quaternion);
  }

  /** Aktualisiert Ausbaustufen und Baustellen des Kolonieviertels, ohne den Planeten neu zu bauen. */
  setColony(levels, construction = {}) {
    const { district, land } = this.planet || {}, changed = district?.set(levels, construction) ?? false;
    if (changed) land?.setSites(district.builtSites, district.siteRoads);   // Häuser räumen den Platz für neue Gebäude
    return changed;
  }

  /** Städte des Planeten, die sich aus der Nähe ansehen lassen; die erste ist die Hauptstadt. */
  get towns() { return this.planet?.land?.towns ?? []; }

  /** Mitte und Ausdehnung einer Stadt; bei der eigenen Hauptstadt das bebaute Kolonieviertel. */
  _townView(i) { return (i === 0 && this.planet.district?.view) || this.towns[i]; }

  /** Fliegt in der Nahansicht zur Stadt i. */
  setTown(i, instant = false) {
    const v = this._townView(i);
    if (!v) return;
    this.town = i;
    const to = new THREE.Vector3(...v.center), { center, radius } = this.spot;
    if (instant) Object.assign(this.spot, { center: to, radius: v.radius, flight: null });
    else this.spot.flight = { from: center.clone(), to, r0: radius, r1: v.radius, angle: center.angleTo(to), t: 0 };
    this.onFocus?.(!!this.focusTarget);
  }

  /** Verschiebt den Blickpunkt der Nahansicht um Bildschirmpixel über die Oberfläche. */
  panBy(dx, dy) {
    const c = this.spot.center, f = frameAt(c.toArray()), { az } = this.near, k = (0.12 + this.spot.radius * 2) * this.near.zoom * 0.573 / Math.min(1, this.camera.aspect / 1.3) / this.container.clientHeight;
    // Blickrichtung am Boden zeigt von der Kamera weg, rechts davon liegt die zweite Achse
    const x = new THREE.Vector3(...f.x), z = new THREE.Vector3(...f.z);
    const ahead = x.clone().multiplyScalar(-Math.cos(az)).addScaledVector(z, -Math.sin(az)), right = ahead.clone().cross(c);
    this.spot.flight = null;
    c.addScaledVector(right, -dx * k).addScaledVector(ahead, dy * k / Math.max(0.35, Math.sin(this.near.el))).normalize();
  }

  /** Index der sichtbaren Stadt nahe dem Mauszeiger (höchstens reach Pixel entfernt) oder null. */
  townAt(clientX, clientY, reach = 0) {
    const r = this.renderer.domElement.getBoundingClientRect(), p = new THREE.Vector3();
    let best = null, bd = Infinity;
    this.towns.forEach(({ center, radius }, i) => {
      p.set(...center).applyMatrix4(this.planet.surface.matrixWorld);
      const view = this.camera.position.clone().sub(p), dist = view.length();
      if (p.dot(view) <= 0) return;                                  // Rückseite
      const size = radius * this._pxPerUnit() / dist / this.renderer.getPixelRatio();
      p.project(this.camera);
      const px = Math.hypot(r.left + (p.x + 1) / 2 * r.width - clientX, r.top + (1 - p.y) / 2 * r.height - clientY);
      if (px < Math.max(14, size, reach) && px < bd) { bd = px; best = i; }
    });
    return best;
  }

  /** Wechselt zwischen Orbit (false) und Nahansicht einer Stadt (true). */
  setFocus(on, instant = false, town = this.town) {
    const next = on && this.planet?.land ? 1 : 0;
    if (next && !this.focusTarget) this.setTown(town, true);
    if (next === this.focusTarget) return;
    this.focusTarget = next;
    if (next) this.near.zoom = Math.min(1, this.near.zoom);
    else this.zoom = Math.max(this.zoom, 0.6);
    if (instant) this.focus = next;
    this.onFocus?.(!!next);
  }

  /** Gebäude unter dem Mauszeiger (Fensterkoordinaten) oder null. */
  pick(clientX, clientY) {
    const d = this.planet?.district;
    if (!d) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const [id, s] of Object.entries(d.sites)) {
      if (!d.shown.has(id)) continue;
      p.set(...s.p).multiplyScalar(1.006).applyMatrix4(this.planet.surface.matrixWorld);
      const dist = p.distanceTo(this.camera.position);
      if (up.copy(p).normalize().dot(q.copy(this.camera.position).sub(p)) <= 0) continue;   // Rückseite
      const radius = SITE_SCALE * this._pxPerUnit() / dist / this.renderer.getPixelRatio();
      p.project(this.camera);
      const px = Math.hypot(r.left + (p.x + 1) / 2 * r.width - clientX, r.top + (1 - p.y) / 2 * r.height - clientY);
      if (px < Math.max(8, radius) && px < bd) { bd = px; best = id; }
    }
    return best;
  }

  _pxPerUnit() { return this.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)); }

  /** Kamera setzen: Orbit, Nahansicht oder Übergang dazwischen (auf einem Bogen um den Planeten). */
  _placeCamera() {
    const ox = this.offsetX * this.distance * 0.25;
    const pos = new THREE.Vector3(ox, 0, this.distance), look = new THREE.Vector3(ox, 0, 0), up = new THREE.Vector3(0, 1, 0);
    if (this.focus > 0) {
      const e = this.focus * this.focus * (3 - 2 * this.focus);
      const center = this.spot.center.toArray(), { radius, flight } = this.spot;
      const c = this._toView(center).applyQuaternion(this.pivot.quaternion);
      const f = frameAt(center);
      const dir = (v) => new THREE.Vector3(...v).transformDirection(this.planet.surface.matrixWorld);
      const { az, el, zoom } = this.near, dist = ((0.12 + radius * 2.0) * zoom + (flight ? Math.sin(Math.PI * flight.t) * flight.angle * 0.7 : 0)) / Math.min(1, this.camera.aspect / 1.3);
      const near = c.clone().addScaledVector(c, Math.sin(el) * dist)
        .addScaledVector(dir(f.x), Math.cos(el) * Math.cos(az) * dist).addScaledVector(dir(f.z), Math.cos(el) * Math.sin(az) * dist);
      const r = THREE.MathUtils.lerp(pos.length(), near.length(), e);
      const turn = new THREE.Quaternion().setFromUnitVectors(pos.clone().normalize(), near.clone().normalize());
      pos.normalize().applyQuaternion(new THREE.Quaternion().slerp(turn, e)).multiplyScalar(r);
      look.lerp(c, e);
      up.lerp(c, e).normalize();
    }
    if (this.focus > 0 && this.planet.land) {
      // Nicht in Berge oder unter die Oberfläche tauchen
      const min = 1.012 + this.planet.land.heightAt(this.planet.surface.worldToLocal(pos.clone()));
      if (pos.length() < min) pos.setLength(min);
    }
    this.camera.position.copy(pos);
    this.camera.up.copy(up);
    this.camera.lookAt(look);
  }

  /** Führt den Flug zur nächsten Stadt auf einem Großkreis fort. */
  _fly(dt) {
    const s = this.spot, f = s.flight;
    if (!f) return;
    f.t = Math.min(1, f.t + dt / (0.9 + f.angle * 0.8));
    const e = f.t * f.t * (3 - 2 * f.t);
    const turn = new THREE.Quaternion().setFromUnitVectors(f.from, f.to);
    s.center.copy(f.from).applyQuaternion(new THREE.Quaternion().slerp(turn, e)).normalize();
    s.radius = THREE.MathUtils.lerp(f.r0, f.r1, e);
    if (f.t >= 1) s.flight = null;
  }

  /** Aktueller Rotationswinkel im Echtzeitmodus (undefined = Zeitraffer). */
  _spin() {
    if (this.spinMode !== 'real' || !this.planet) return undefined;
    const period = this.planet.periodMs / this.speed;
    return this.planet.phase + ((this.clock() % period) / period) * TAU;
  }

  /** Ortszeit der Hauptstadt ({hours, daylight}) oder null bei unbewohnten Planeten. */
  localTime() {
    return this.planet?.localTime(SUN_DIR) ?? null;
  }

  /** Kameraabstand so wählen, dass der Planet vollständig und formatfüllend sichtbar ist. */
  fitCamera() {
    const halfV = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const halfH = Math.atan(Math.tan(halfV) * this.camera.aspect);
    const half = Math.min(halfV, halfH);
    this.fitDistance = this.boundRadius / Math.sin(half * this.fill);
  }

  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitCamera();
  }

  get distance() { return this.fitDistance * this.zoom; }

  start() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this._loop);
  }

  stop() { this.running = false; }

  _loop() {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    if (!this.visible || document.hidden) return;
    const t = (performance.now() - this.t0) / 1000;
    this.pivot.rotation.x = this.rot.x;
    this.pivot.rotation.y = this.rot.y;
    const dt = Math.min(0.1, t - (this._last ?? t));
    this._last = t;
    this.focus = this.focusTarget > this.focus ? Math.min(1, this.focus + dt / 1.4) : Math.max(this.focusTarget, this.focus - dt / 1.4);
    if (this.planet) {
      // Die Sonne dreht mit: Ziehen ändert den Blickwinkel, nicht die Tageszeit.
      this.planet.uniforms.uSun.value.copy(SUN_DIR).applyQuaternion(this.pivot.quaternion);
      this._fly(dt);
      this.planet.update(t, this._spin(), this.focus, this.planet.land ? this.spot.center.toArray() : undefined);
      this.pivot.updateMatrixWorld(true);
    }
    this._placeCamera();
    if (this.planet?.district) {
      const d = this._toView(this.planet.district.view.center).applyQuaternion(this.pivot.quaternion).distanceTo(this.camera.position);
      this.planet.district.update(t, d, this._pxPerUnit());
    }
    this.planet?.land?.update?.(this._pxPerUnit());
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop();
    this._ro.disconnect();
    this._io.disconnect();
    this.planet?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.renderer.domElement.remove();
  }
}

// ---------------------------------------------------------------- Vorschaubilder

let thumbRenderer = null;
let thumbScene = null;
let thumbCamera = null;
const memCache = new Map();
const THUMB_VERSION = 9;

function thumbKey(dna, dev, size, style, sats) {
  return `aet.thumb.${THUMB_VERSION}.${dna.seed}.${dna.type}.${dev}.${styleValue(style)}.${sats}.${size}`;
}

/**
 * Rendert ein statisches Vorschaubild (Data-URL) mit einer gemeinsam genutzten WebGL-Instanz
 * und speichert es im Asset-Cache (Speicher + localStorage).
 * development: Entwicklungswert (1,0 … 8,0); bewohnte Planeten zeigen die Hauptstadt an der Abendgrenze.
 * style: Siedlungsstil des Volkes (siehe buildPlanetGroup); satellites: Stufe Satellitentechnik.
 */
export function planetThumbnail(dna, { size = 96, development = 0, style, satellites = 0 } = {}) {
  if (dna.type === 'asteroid_belt') return beltThumb(size);
  const dev = development >= 1 ? Math.round(development * 10) / 10 : 0; // 0,1-Schritte begrenzen den Cache
  const key = thumbKey(dna, dev, size, style, satellites);
  if (memCache.has(key)) return memCache.get(key);
  try {
    const stored = localStorage.getItem(key);
    if (stored) { memCache.set(key, stored); return stored; }
  } catch { /* localStorage nicht verfügbar */ }
  setupThumbs(size);
  const hasRing = !!dna.ring;
  thumbCamera.position.set(0, 0, hasRing ? 4.6 + dna.ring.outer * 0.9 : 4.1);
  thumbCamera.lookAt(0, 0, 0);
  const p = buildPlanetGroup(dna, { quality: { seg: 64, oct: 5, pr: 1 }, development: dev, style, satellites, static: true });
  p.group.rotation.x = 0.15;
  thumbScene.add(p.group);
  if (p.capital) p.uniforms.uSun.value.copy(THUMB_SUN);
  const spin = p.showcaseSpin();
  p.update(3, spin);
  p.group.updateMatrixWorld(true);
  p.update(3, spin);
  thumbRenderer.render(thumbScene, thumbCamera);
  const url = thumbRenderer.domElement.toDataURL('image/webp', 0.85);
  thumbScene.remove(p.group);
  p.dispose();
  memCache.set(key, url);
  try { localStorage.setItem(key, url); } catch { pruneThumbCache(); }
  return url;
}

function setupThumbs(size) {
  if (!thumbRenderer) {
    thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.setClearColor(0x000000, 0);
    thumbScene = new THREE.Scene();
    thumbCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  }
  thumbRenderer.setSize(size, size, false);
}

const BUILDING_LIGHT = { uSun: { value: new THREE.Vector3(-0.55, 0.75, 0.6) }, uSunColor: { value: new THREE.Color(1.35, 1.3, 1.2) }, uTime: { value: 0 } };

/**
 * Bild eines Gebäudes (Data-URL): dasselbe Modell, das im Kolonieviertel auf dem Planeten steht.
 * @param {{asset: string, max_level: number}} def
 * @param {number} level @param {object} architecture `architecture` der Spezies
 */
export function buildingImage(def, level, architecture, size = 184) {
  const key = `b.${def.asset}.${level}.${architecture.form}.${architecture.wall}.${size}`;
  if (memCache.has(key)) return memCache.get(key);
  setupThumbs(size);
  const geo = kitGeometry(buildingModel(def.asset, level, architecture, { max: def.max_level }));
  geo.translate(0, 1, 0);                        // Shader liest die Hochachse aus der Lage zum Ursprung
  const mat = buildingMaterial(BUILDING_LIGHT, architecture);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  thumbScene.add(mesh);
  thumbCamera.position.set(1.75, 2.8, 2.75);
  thumbCamera.lookAt(0, 1.24, 0);
  thumbRenderer.render(thumbScene, thumbCamera);
  const url = thumbRenderer.domElement.toDataURL('image/webp', 0.9);
  thumbScene.remove(mesh);
  geo.dispose();
  mat.dispose();
  memCache.set(key, url);
  return url;
}

function pruneThumbCache() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith('aet.thumb.')) keys.push(k);
    }
    keys.slice(0, Math.ceil(keys.length / 2)).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignorieren */ }
}

function beltThumb(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  let s = 1234;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 160; i++) {
    const a = rnd() * Math.PI * 2, r = size * (0.28 + rnd() * 0.16);
    g.fillStyle = `rgba(${150 + rnd() * 60},${140 + rnd() * 50},${120 + rnd() * 40},${0.5 + rnd() * 0.5})`;
    g.beginPath();
    g.arc(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r * 0.45, 0.5 + rnd() * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  return c.toDataURL();
}
