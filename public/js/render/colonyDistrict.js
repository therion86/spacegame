// Kolonieviertel: alle Gebäude der Kolonie als 3D-Modelle auf der Planetenoberfläche, samt
// Straßen, Schatten, Rauch, Baustellen und Verkehr (docs/GRAPHICS.md).
//
// Eingaben sind ausschließlich Spielwerte: Ausbaustufen, laufender Bauauftrag, Architektur des Volkes.
// Die gesamte Bebauung liegt in einem Mesh, der Verkehr in einem instanzierten Mesh; bewegt wird
// alles im Vertex-Shader über die Zeit.
import * as THREE from 'three';
import { buildingModel, scaffoldModel, craneModel, vehicleModel, trafficUnits, padHeight, hash01, hashText, rgb } from './colonyKit.js';
import { addTransit, meshData, hoverOf, transitStyle, stageOf } from './colonyTransit.js';
import { districtSites, roadTree, frameAt, angle, SITE_SCALE as S } from './colonyLayout.js';

const GROW_SECONDS = 1.8;  // Dauer der Aufbauanimation nach einem Ausbau
const ROAD_WIDTH = 0.0024; // halbe Straßenbreite
const ROAD_LIFT = 1.0007;
export const VEHICLE = 0.0021;     // Fahrzeuglänge
const RISE = 1.25;         // Überhöhung, damit Gebäude auch aus dem Orbit Kontur haben
const PUFFS = 5;           // Rauchballen je Quelle

export const LIGHT = /* glsl */`
uniform vec3 uSun, uSunColor, cWindow;
uniform float uTime;
varying vec3 vCol, vN, vUp;
varying vec2 vGlow, vWin;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 L = normalize(uSun);
  float upl = dot(normalize(vUp), L);
  float day = smoothstep(-0.12, 0.25, upl);
  float diff = max(dot(normalize(vN), L), 0.0) * smoothstep(-0.06, 0.1, upl);
  float foot = mix(0.62, 1.0, smoothstep(0.0, 0.1, vGlow.y));
  vec3 base = vCol, emit = vec3(0.0);
  float kind = floor(vGlow.x + 0.5);
  if (kind == 2.0) {
    vec2 f = fract(vWin), fw = fwidth(vWin);
    float aa = max(fw.x, fw.y);
    float win = smoothstep(0.14, 0.14 + aa, f.x) * smoothstep(0.86, 0.86 - aa, f.x) * smoothstep(0.22, 0.22 + aa, f.y) * smoothstep(0.8, 0.8 - aa, f.y);
    float on = step(0.42, hash(floor(vWin)));
    // weit entfernt: Raster durch den Mittelwert ersetzen, damit nichts flimmert
    float far = smoothstep(0.35, 0.9, aa);
    win = mix(win, 0.42, far); on = mix(on, 0.58, far);
    base *= mix(1.0, 0.42, win);
    emit = cWindow * win * on * mix(1.9, 0.08, day);
  } else if (kind == 1.0) {
    emit = vCol * mix(2.2, 0.6, day);
    base *= 0.4;
  } else if (kind == 3.0) {
    emit = vCol * (0.25 + 1.6 * smoothstep(0.55, 0.9, sin(uTime * 3.2 + vUp.x * 900.0)));
  }
  vec3 color = base * uSunColor * (0.035 + 0.24 * day + 0.95 * diff) * foot + emit;
  color += base * cWindow * 0.12 * (1.0 - day);          // Streulicht der nächtlichen Beleuchtung
  color = color / (1.0 + color * 0.18);
  gl_FragColor = vec4(pow(max(color, 0.0), vec3(1.0 / 1.9)), 1.0);
}
`;

export const VARY = /* glsl */`
varying vec3 vCol, vN, vUp;
varying vec2 vGlow, vWin;
`;

const BUILD_VERT = /* glsl */`
attribute vec3 aCol, aBase;
attribute vec2 aGlow;
attribute float aBorn;
uniform float uGrow;
${VARY}
void main(){
  // Neue Gebäude wachsen aus ihrem Bauplatz
  vec3 p = mix(aBase, position, mix(1.0, uGrow, aBorn));
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vCol = aCol; vGlow = aGlow; vWin = uv; vUp = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// Schlagschatten: Geometrie entlang der Sonnenrichtung auf den Boden gelegt. Gemischt wird mit dem
// Minimum, damit sich überlappende Schatten nicht aufaddieren.
const SHADOW_VERT = /* glsl */`
attribute vec3 aBase;
attribute vec2 aGlow;
attribute float aBorn;
uniform float uGrow;
uniform vec3 uSun;
varying float vDay, vRise;
void main(){
  vec3 p = mix(aBase, position, mix(1.0, uGrow, aBorn));
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec3 up = normalize((modelMatrix * vec4(aBase, 1.0)).xyz), L = normalize(uSun);
  float c = dot(up, L), hgt = max(0.0, dot(wp.xyz, up) - length((modelMatrix * vec4(aBase, 1.0)).xyz));
  vec3 flat_ = wp.xyz - up * hgt - (L - up * c) * hgt / max(c, 0.22);
  vRise = hgt;
  vDay = smoothstep(0.02, 0.2, c);
  gl_Position = projectionMatrix * viewMatrix * vec4(flat_ + up * 0.00014, 1.0);
}
`;
const SHADOW_FRAG = /* glsl */`
uniform vec3 cShade;
varying float vDay, vRise;
void main(){
  if (vRise < 0.00012) discard;   // Grundplatten und Straßen werfen keinen Schatten
  gl_FragColor = vec4(mix(vec3(1.0), cShade, vDay), 1.0);
}
`;

// Verkehr. iM = (Art, Phase, Geschwindigkeit, Spur bzw. Flughöhe)
const TRAFFIC_VERT = /* glsl */`
attribute vec3 aCol, iA, iB;
attribute vec2 aGlow;
attribute vec4 iM;
uniform float uTime, uSize, uHover;
${VARY}
vec3 path(float t){
  float u = fract(iM.y + t * iM.z);
  vec3 up = normalize(iA);
  if (iM.x < 0.5) {                                   // Straße: hin und zurück, Rechtsverkehr
    float s = u < 0.5 ? u * 2.0 : 2.0 - u * 2.0;
    vec3 p = normalize(mix(iA, iB, s));
    vec3 side = normalize(cross(iB - iA, p)) * (u < 0.5 ? 1.0 : -1.0);
    return p * (mix(length(iA), length(iB), s) + uHover) + side * iM.w;
  }
  if (iM.x < 1.5) {                                   // Werksgelände: Runde um das Gebäude
    float a = u * 6.2831853;
    vec3 d = iB - iA;
    return iA * (1.0 + iM.w) + d * cos(a) + cross(up, d) * sin(a);
  }
  float s = u < 0.5 ? u * 2.0 : 2.0 - u * 2.0;
  if (iM.x < 2.5) {                                   // Drohne: Bogen zwischen zwei Gebäuden
    float e = smoothstep(0.0, 1.0, s);
    return normalize(mix(iA, iB, e)) * (1.008 + iM.w * 4.0 * e * (1.0 - e));
  }
  vec3 side = normalize(iB - iA + up * 0.0001);       // Shuttle: steigt auf und kehrt zurück
  float e = s * s * (3.0 - 2.0 * s);
  return up * (1.004 + iM.w * e) + (side * e * e * 0.9 + cross(up, side) * sin(u * 6.2831853) * 0.12) * iM.w;
}
void main(){
  vec3 c = path(uTime), n = path(uTime + 0.06);
  vec3 up = normalize(c);
  vec3 fw = n - c;
  fw = length(fw) > 1e-8 ? normalize(fw) : normalize(cross(up, vec3(0.0, 1.0, 0.01)));
  vec3 sd = normalize(cross(fw, up)), hd = cross(sd, fw);
  float size = uSize * (iM.x > 2.5 ? 1.7 : (iM.x > 1.5 ? 1.0 : 1.15));
  vec3 p = c + (fw * position.x + hd * position.y + sd * position.z) * size;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vCol = aCol; vGlow = vec2(aGlow.x, 1.0); vWin = uv; vUp = wp.xyz;
  vN = normalize(mat3(modelMatrix) * (fw * normal.x + hd * normal.y + sd * normal.z));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SMOKE_VERT = /* glsl */`
attribute vec4 aPuff;   // Phase, Größe, Dampf, Windwinkel
uniform float uTime, uPx;
uniform vec3 uSun;
varying float vLife, vSteam, vDay;
void main(){
  vLife = fract(uTime * 0.11 + aPuff.x);
  vSteam = aPuff.z;
  vec3 up = normalize(position), e = normalize(cross(vec3(0.0, 1.0, 0.01), up));
  vec3 wind = e * cos(aPuff.w) + cross(up, e) * sin(aPuff.w);
  vec3 p = position + (up * vLife * 0.016 + wind * vLife * vLife * 0.014) * (0.6 + aPuff.y * 5.0);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vDay = smoothstep(-0.12, 0.25, dot(normalize(wp.xyz), normalize(uSun)));
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPx * ${S.toFixed(4)} * aPuff.y * (1.6 + vLife * 5.0) / -mv.z, 0.0, 90.0);
}
`;
const SMOKE_FRAG = /* glsl */`
precision highp float;
uniform vec3 cSmoke;
varying float vLife, vSteam, vDay;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.2, r) * smoothstep(0.0, 0.12, vLife) * (1.0 - vLife) * 0.42;
  vec3 c = mix(cSmoke, vec3(0.9, 0.94, 1.0), vSteam) * mix(0.12, 1.0, vDay);
  gl_FragColor = vec4(pow(c, vec3(1.0 / 1.9)), a);
}
`;

/** Fügt Dreiecke eines Bausatzes in Planetenkoordinaten an die Sammelfelder an. */
function place(out, kit, site, born) {
  const f = site.frame, n = kit.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const x = kit.pos[i * 3] * S, y = 1 + kit.pos[i * 3 + 1] * S * RISE, z = kit.pos[i * 3 + 2] * S;
    const nx = kit.nor[i * 3], ny = kit.nor[i * 3 + 1], nz = kit.nor[i * 3 + 2];
    for (let k = 0; k < 3; k++) {
      out.position.push(f.y[k] * y + f.x[k] * x + f.z[k] * z);
      out.normal.push(f.y[k] * ny + f.x[k] * nx + f.z[k] * nz);
      out.aCol.push(kit.col[i * 3 + k]);
      out.aBase.push(site.p[k] * (1 + padHeight(site.water) * S * RISE));
    }
    out.aGlow.push(kit.glow[i * 2], kit.glow[i * 2 + 1]);
    out.uv.push(kit.uv[i * 2], kit.uv[i * 2 + 1]);
    out.aBorn.push(born);
  }
}

/** Höhe der Werksstraße an einem Platz: an Land auf dem Boden, im Wasser auf Höhe der Plattform. */
const roadLevel = (site) => (site.water ? 1 + padHeight(true) * S * RISE + 0.0002 : ROAD_LIFT);

/** Werksstraße zwischen zwei Plätzen im Verkehrssystem des Volkes. */
function road(out, from, to, style) {
  const SEG = 10, [a, b] = [from, to].map((s) => new THREE.Vector3(...s.p).multiplyScalar(roadLevel(s))), way = { left: [], right: [], lit: true };
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), a).normalize();
  for (let i = 0; i <= SEG; i++) {
    const s = i / SEG, p = new THREE.Vector3().lerpVectors(a, b, s).normalize().multiplyScalar(a.length() * (1 - s) + b.length() * s);
    way.left.push(p.clone().addScaledVector(side, ROAD_WIDTH).toArray()); way.right.push(p.clone().addScaledVector(side, -ROAD_WIDTH).toArray());
  }
  const data = addTransit(meshData(), way, style), n = data.position.length / 3;
  for (const k of ['position', 'normal', 'aCol', 'aGlow']) for (const x of data[k]) out[k].push(x);
  for (let i = 0; i < n; i++) {
    const p = data.position.slice(i * 3, i * 3 + 3), l = Math.hypot(...p);
    out.aBase.push(p[0] / l * ROAD_LIFT, p[1] / l * ROAD_LIFT, p[2] / l * ROAD_LIFT); out.uv.push(0, 0); out.aBorn.push(0);
  }
}

const geometryFrom = (out, sizes) => {
  const g = new THREE.BufferGeometry();
  for (const [k, n] of Object.entries(sizes)) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], n));
  return g;
};
const SIZES = { position: 3, normal: 3, uv: 2, aCol: 3, aGlow: 2, aBase: 3, aBorn: 1 };

/** Einzelner Bausatz als Geometrie in eigenen Koordinaten (Kran, Fahrzeug, Gebäudebild). */
export function kitGeometry(kit) {
  const n = kit.pos.length / 3;
  return geometryFrom({ position: kit.pos, normal: kit.nor, uv: kit.uv, aCol: kit.col, aGlow: kit.glow, aBase: new Float32Array(n * 3), aBorn: new Float32Array(n) }, SIZES);
}

/** Material der Gebäude. shared: Uniforms des Planeten (uSun, uSunColor, uTime). */
export function buildingMaterial(shared, style, grow = { value: 1 }) {
  return new THREE.ShaderMaterial({
    vertexShader: BUILD_VERT, fragmentShader: LIGHT,
    uniforms: { uSun: shared.uSun, uSunColor: shared.uSunColor, uTime: shared.uTime, uGrow: grow, cWindow: { value: new THREE.Vector3(...rgb(style.window)) } },
  });
}

/**
 * @param {object} dna Planet-DNA
 * @param {object} shared Uniforms des Planeten (uSun, uSunColor, uTime)
 * @param {{defs: Array<{id: string, asset: string, max_level: number}>, style: object, shadows?: boolean}} cfg
 *   defs: alle Gebäudetypen in Definitionsreihenfolge, style: `architecture` der Spezies
 * @returns {null|object} null, wenn der Himmelskörper keine Oberfläche hat
 */
export function buildDistrict(dna, shared, { defs, style: full, shadows = true }) {
  const style = transitStyle(full, stageOf(shared.uDev?.value ?? 1));
  const sites = districtSites(dna, defs);
  if (!Object.keys(sites).length) return null;
  for (const s of Object.values(sites)) s.frame = frameAt(s.p);
  const byId = Object.fromEntries(defs.map((d) => [d.id, d]));
  const group = new THREE.Group();
  const defaultCenter = Object.values(sites)[0].p;
  const uGrow = { value: 1 }, uSize = { value: VEHICLE }, uPx = { value: 1000 };
  const mat = buildingMaterial(shared, style, uGrow);
  const shadowMat = new THREE.ShaderMaterial({
    vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: { uSun: shared.uSun, uGrow, cShade: { value: new THREE.Vector3(...rgb(style.pad).map((x) => (x * 0.3) ** (1 / 1.9))) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const trafficMat = new THREE.ShaderMaterial({ vertexShader: TRAFFIC_VERT, fragmentShader: LIGHT, uniforms: { ...mat.uniforms, uSize, uHover: { value: hoverOf(style) } } });
  const smokeMat = new THREE.ShaderMaterial({
    vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false,
    uniforms: { uSun: shared.uSun, uTime: shared.uTime, uPx, cSmoke: { value: new THREE.Vector3(...rgb(style.smoke || '#8a8f98')) } },
  });
  const vehicle = kitGeometry(vehicleModel(style));
  const craneGeo = kitGeometry(craneModel(style));
  let pairs = [];      // Werksstraßen: Endpunkte
  let parts = [];      // austauschbare Objekte der aktuellen Ausbaustufe
  let cranes = [];
  let levels = null, work = {}, growStart = null, units = 0, shown = new Set(), view = { center: defaultCenter, radius: S };

  const clear = () => {
    for (const o of parts) { group.remove(o); if (o.geometry !== craneGeo) o.geometry.dispose(); }
    parts = []; cranes = [];
  };
  const add = (o) => { o.frustumCulled = false; group.add(o); parts.push(o); return o; };

  /** Übernimmt Ausbaustufen und laufende Baustellen. Nur geänderte Werte lösen einen Neuaufbau aus. */
  function set(next, construction = {}) {
    const lv = {};
    for (const d of defs) if ((next[d.id] ?? 0) >= 1) lv[d.id] = next[d.id];
    const key = JSON.stringify([lv, construction]);
    if (levels && key === JSON.stringify([levels, work])) return false;
    const before = levels;
    levels = lv; work = { ...construction };
    clear();
    const out = Object.fromEntries(Object.keys(SIZES).map((k) => [k, []]));
    shown = new Set(defs.map((d) => d.id).filter((id) => lv[id] || construction[id]));
    // Mittelpunkt und Ausdehnung des bebauten Gebiets für die Nahansicht
    if (shown.size) {
      const m = new THREE.Vector3();
      for (const id of shown) m.add(new THREE.Vector3(...sites[id].p));
      const center = m.normalize().toArray();
      view = { center, radius: Math.max(...[...shown].map((id) => angle(center, sites[id].p))) + S };
    }
    const puffs = [];
    let grown = false;
    for (const id of shown) {
      const s = sites[id], changed = before !== null && (before[id] ?? 0) < (lv[id] ?? 0);
      grown ||= changed;
      const kit = buildingModel(byId[id].asset, lv[id] ?? 0, style, { max: byId[id].max_level, water: s.water });
      place(out, kit, s, changed ? 1 : 0);
      kit.smoke.forEach((q, i) => {
        for (let j = 0; j < PUFFS; j++) {
          const y = 1 + q[1] * S * RISE;
          puffs.push({ p: [0, 1, 2].map((k) => s.frame.y[k] * y + s.frame.x[k] * q[0] * S + s.frame.z[k] * q[2] * S), m: [(j + hash01(i * 11 + hashText(id))) / PUFFS, q[3], q[4], hash01(dna.seed ?? 1) * 6.28] });
        }
      });
      if (construction[id]) {
        place(out, scaffoldModel(style), s, 0);
        const c = add(new THREE.Mesh(craneGeo, mat));
        const f = s.frame;
        c.userData.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.z)));
        c.position.set(...s.p).addScaledVector(new THREE.Vector3(...f.x), 0.46 * S).addScaledVector(new THREE.Vector3(...f.z), 0.46 * S);
        c.scale.setScalar(S * 1.1);
        cranes.push(c);
      }
    }
    const parent = roadTree(sites, [...shown]);
    pairs = Object.entries(parent).filter(([, p]) => p).map(([id, p]) => [sites[id].p, sites[p].p]);
    for (const [id, p] of Object.entries(parent)) if (p) road(out, sites[id], sites[p], style);
    if (out.position.length) {
      const geo = geometryFrom(out, SIZES);
      add(new THREE.Mesh(geo, mat));
      if (shadows) { const m = new THREE.Mesh(geo, shadowMat); m.renderOrder = 1; add(m); }
    }
    buildTraffic(lv, parent);
    if (puffs.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(puffs.flatMap((q) => q.p), 3));
      geo.setAttribute('aPuff', new THREE.Float32BufferAttribute(puffs.flatMap((q) => q.m), 4));
      add(new THREE.Points(geo, smokeMat)).renderOrder = 4;
    }
    growStart = grown ? shared.uTime.value : null;
    uGrow.value = grown ? 0 : 1;
    return true;
  }

  function buildTraffic(lv, parent) {
    const ids = Object.keys(lv), a = [], b = [], m = [];
    const kinds = { road: 0, yard: 1, drone: 2, shuttle: 3 };
    for (const id of ids) {
      const s = sites[id], seed = hashText(id);
      // Straßen bis zum Verwaltungssitz; der Sitz selbst nutzt die Straßen seiner Nachbarn
      const edges = [];
      for (let c = id; parent[c]; c = parent[c]) edges.push([c, parent[c]]);
      if (!edges.length) for (const [c, p] of Object.entries(parent)) if (p === id) edges.push([c, p]);
      trafficUnits(lv[id]).forEach((type, i) => {
        const r = (k) => hash01(seed + i * 101 + k * 7919);
        let kind = kinds[type], from = s.p, to, speed, w;
        const others = ids.filter((o) => o !== id);
        if (kind === 2 && !others.length) kind = 1;
        if (kind === 0 && !edges.length) kind = 1;
        if (kind === 0) {
          const e = edges[Math.floor(r(1) * edges.length)];
          [from, to] = e.map((x) => sites[x].p.map((v) => v * roadLevel(sites[x]))); speed = 0.028 + r(2) * 0.03; w = ROAD_WIDTH * 0.45;
        } else if (kind === 1) {
          const radius = [0.45, 0.65, 0.83, 1.0][Math.floor(r(1) * 4)] * S;
          to = [0, 1, 2].map((k) => s.p[k] + s.frame.x[k] * radius); speed = (0.02 + r(2) * 0.04) * (r(3) < 0.5 ? -1 : 1); w = (padHeight(s.water) + 0.003) * S * RISE;
        } else if (kind === 2) {
          to = sites[others[Math.floor(r(1) * others.length)]].p; speed = 0.03 + r(2) * 0.04; w = 0.012 + r(3) * 0.02;
        } else {
          const ang = r(1) * 6.28; to = [0, 1, 2].map((k) => s.p[k] + s.frame.x[k] * Math.cos(ang) + s.frame.z[k] * Math.sin(ang)); speed = 0.022 + r(2) * 0.018; w = 0.09 + r(3) * 0.08;
        }
        a.push(...from); b.push(...to); m.push(kind, r(4), speed, w);
      });
    }
    units = m.length / 4;
    if (!units) return;
    const geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'aCol', 'aGlow']) geo.setAttribute(k, vehicle.attributes[k]);
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 3));
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 3));
    geo.setAttribute('iM', new THREE.InstancedBufferAttribute(new Float32Array(m), 4));
    geo.instanceCount = units;
    add(new THREE.Mesh(geo, trafficMat));
  }

  const turn = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  return {
    group, sites, set,
    /** Gebäudetypen mit Gebäude oder Baustelle. */
    get shown() { return shown; },
    /** Bebaute Plätze und die Straßen zwischen ihnen. */
    get builtSites() { return [...shown].map((id) => sites[id]); },
    get siteRoads() { return pairs; },
    /** Bebautes Gebiet: Mittelpunkt (Planetenkoordinaten) und Winkelradius. */
    get view() { return view; },
    /** Anzahl der Fahrzeuge, Drohnen und Shuttles. */
    get units() { return units; },
    /** Gezeigte Gebäude: {id: Stufe} */
    get levels() { return { ...levels }; },
    /**
     * @param {number} t Sekunden
     * @param {number} distance Abstand der Kamera zum Viertel
     * @param {number} px Pixel je Längeneinheit in Abstand 1
     */
    update(t, distance, px) {
      uPx.value = px;
      // Von weitem größer zeichnen, damit der Verkehr als Lichtpunkte sichtbar bleibt
      uSize.value = VEHICLE * THREE.MathUtils.clamp(distance / 0.5, 0.5, 1.6);
      if (growStart !== null) {
        const g = Math.min(1, Math.max(0, (t - growStart) / GROW_SECONDS));
        uGrow.value = 1 - (1 - g) ** 3;
        if (g >= 1) growStart = null;
      }
      for (const c of cranes) c.quaternion.copy(c.userData.q).multiply(turn.setFromAxisAngle(yAxis, Math.sin(t * 0.35) * 1.5 + 3.9));
    },
    dispose() { clear(); for (const o of [vehicle, craneGeo, mat, shadowMat, trafficMat, smokeMat]) o.dispose(); },
  };
}

