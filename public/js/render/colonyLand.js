// Umland der Kolonie in Three.js: Geländerelief mit dem Oberflächen-Shader des Planeten sowie
// Bewuchs, Häuser, Plattformen, Straßen und Stadtverkehr (docs/GRAPHICS.md).
import * as THREE from 'three';
import { buildTerrain, townsOf } from './colonyTerrain.js';
import { planCity, LANE_POINTS } from './colonyCity.js';
import { addTransit, meshData, hoverOf, transitStyle, stageOf } from './colonyTransit.js';
import { HOUSES, CIVIC_MODELS, houseModel, civicModel, natureModel, vehicleModel, boatModel, localStyle, hash01, rgb } from './colonyKit.js';
import { kitGeometry, buildingMaterial, LIGHT, VARY, VEHICLE } from './colonyDistrict.js';
import { frameAt, SITE_SCALE } from './colonyLayout.js';
import { PLANET_VERT, PLANET_FRAG } from './shaders.js';

/** Aufwand je Grafikstufe. */
const DETAIL = {
  low: { rings: 120, segments: 240, nature: 700, townNature: 120, houses: 600, townHouses: 150, vehicles: 120 },
  medium: { rings: 200, segments: 400, nature: 2000, townNature: 500, houses: 1300, townHouses: 320, vehicles: 420 },
  high: { rings: 260, segments: 520, nature: 3600, townNature: 900, houses: 2200, townHouses: 500, vehicles: 800 },
};

const ITEM_VERT = /* glsl */`
attribute vec3 aCol, iP;
attribute vec2 aGlow;
attribute vec4 iD;        // Drehung, Größe, Höhenfaktor, Helligkeit
${VARY}
void main(){
  vec3 up = normalize(iP), e = normalize(cross(abs(up.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), up)), s = cross(e, up);
  vec3 ax = e * cos(iD.x) + s * sin(iD.x), az = s * cos(iD.x) - e * sin(iD.x);
  vec3 p = iP + (ax * position.x + az * position.z + up * position.y * iD.z) * iD.y;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vCol = aCol * iD.w; vGlow = aGlow; vWin = uv + floor(iD.wx * 40.0); vUp = wp.xyz;
  vN = normalize(mat3(modelMatrix) * (ax * normal.x + up * normal.y + az * normal.z));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// Schlagschatten als Ellipse auf dem Hang, von der Sonne weg gestreckt
const BLOB_VERT = /* glsl */`
attribute vec3 iP, iN;
attribute vec4 iD;
attribute vec2 iH;        // Höhe und Breite des Modells
uniform vec3 uSun;
varying float vA, vR;
void main(){
  vec3 n = normalize(mat3(modelMatrix) * iN), L = normalize(uSun);
  float c = dot(n, L);
  vec3 away = n * c - L;
  float l = length(away);
  away = l > 0.001 ? away / l : normalize(cross(n, vec3(0.0, 1.0, 0.01)));
  float w = iD.y * iH.y, half_ = min(2.5, l / max(c, 0.15)) * iD.y * iD.z * iH.x * 0.5;
  vec3 q = (modelMatrix * vec4(iP, 1.0)).xyz + n * 0.00035 + away * (position.x * (w + half_) + half_) + cross(n, away) * position.y * w;
  vR = length(position.xy);
  vA = smoothstep(0.03, 0.2, c) * 0.55;
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}
`;
const BLOB_FRAG = /* glsl */`
varying float vA, vR;
void main(){ gl_FragColor = vec4(vec3(1.0 - vA * smoothstep(1.0, 0.6, vR)), 1.0); }
`;

// Stadtverkehr: Fahrzeuge und Boote folgen Wegen, deren Stützpunkte in einer Textur liegen
const LANE_VERT = /* glsl */`
attribute vec3 aCol;
attribute vec2 aGlow;
attribute vec4 iM;        // Weg (Zeile), Phase, Umläufe je Sekunde, Spurversatz
attribute vec2 iS;        // Größe, Rundkurs
uniform sampler2D tLanes;
uniform float uTime, uHover;
${VARY}
vec3 at(float s){
  float x = clamp(s, 0.0, 1.0) * ${(LANE_POINTS - 1).toFixed(1)}, i = min(floor(x), ${(LANE_POINTS - 2).toFixed(1)});
  return mix(texelFetch(tLanes, ivec2(int(i), int(iM.x)), 0).xyz, texelFetch(tLanes, ivec2(int(i) + 1, int(iM.x)), 0).xyz, x - i);
}
void main(){
  float u = fract(iM.y + uTime * iM.z), s = u, way = 1.0;
  if (iS.y < 0.5) { way = u < 0.5 ? 1.0 : -1.0; s = u < 0.5 ? u * 2.0 : 2.0 - u * 2.0; }   // hin und zurück, Rechtsverkehr
  vec3 c = at(s), up = normalize(c), fw = at(min(1.0, s + 0.012)) - at(max(0.0, s - 0.012));
  fw = normalize(fw) * way;
  vec3 sd = normalize(cross(fw, up)), hd = cross(sd, fw);
  c += sd * iM.w + up * uHover * step(iM.w, 0.0009) * step(0.0006, iM.w);   // Boote schweben nicht
  float size = iS.x * clamp(distance(cameraPosition, (modelMatrix * vec4(c, 1.0)).xyz) / 0.5, 0.6, 1.6);
  vec4 wp = modelMatrix * vec4(c + (fw * position.x + hd * position.y + sd * position.z) * size, 1.0);
  vCol = aCol; vGlow = vec2(aGlow.x, 1.0); vWin = uv; vUp = wp.xyz;
  vN = normalize(mat3(modelMatrix) * (fw * normal.x + hd * normal.y + sd * normal.z));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
// Nachtlichter: ein weicher Lichthof je Laterne, Haus, Plattform und Werk. Additiv, nur auf der Nachtseite.
// Aus der Ferne fallen die Höfe zu den Lichtern der Stadt zusammen und bleiben mindestens zwei Pixel groß.
const HALO_VERT = /* glsl */`
attribute vec4 aHalo;     // Farbe, Größe
uniform vec3 uSun;
uniform float uPx;
varying vec3 vC;
varying float vCore;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0), mv = viewMatrix * wp;
  float night = 1.0 - smoothstep(-0.16, 0.1, dot(normalize(wp.xyz), normalize(uSun))), l = length(mv.xyz);
  float px = uPx * aHalo.w / l;
  vCore = smoothstep(6.0, 22.0, px);                     // Glühpunkt nur, wo der Hof groß genug ist
  vC = aHalo.rgb * night * min(1.0, 0.35 + px / 9.0);
  mv.xyz *= 1.0 - min(0.2, 0.0035 / l);                  // etwas zur Kamera, damit die eigene Wand den Hof nicht schneidet
  gl_Position = night > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(px, 2.0, 160.0);
}
`;
const HALO_FRAG = /* glsl */`
varying vec3 vC;
varying float vCore;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float g = exp(-r * r * 4.5) - 0.011;
  gl_FragColor = vec4(vC * g * 0.42 + (vC + 0.25 * length(vC)) * exp(-r * r * 160.0) * 0.8 * vCore, 1.0);
}
`;
const HALO_GAP = 0.0085;  // Abstand der Laternen

const FLAT_MODELS = new Set(['deck', 'pier', 'algae']);   // werfen keinen Schattenfleck

/** Alle Verkehrswege als ein Mesh. */
function roadGeometry(roads, style) {
  const data = meshData();
  for (const r of roads) addTransit(data, r, style);
  const g = new THREE.BufferGeometry(), n = data.position.length / 3;
  for (const [k, list, size] of [['position', data.position, 3], ['normal', data.normal, 3], ['aCol', data.aCol, 3], ['aGlow', data.aGlow, 2], ['uv', new Float32Array(n * 2), 2], ['aBase', new Float32Array(n * 3), 3], ['aBorn', new Float32Array(n), 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(list, size));
  return g;
}

// Zuletzt gebautes Gelände: Ausbauten ändern nur die Städte, nicht das Relief
let last = { key: '', terrain: null };

/**
 * @param {object} dna
 * @param {object} uniforms Uniforms der Planetenoberfläche (gemeinsam genutzt)
 * @param {{defs: Array<object>, style: object, quality: string, octaves: number, sites?: Array<object>, siteRoads?: Array<object>}} cfg sites, siteRoads: bebaute Plätze und Werksstraßen des Kolonieviertels
 * @returns {null|{group: THREE.Group, setSites: (sites: Array<object>, siteRoads: Array<object>) => void, heightAt: (p: THREE.Vector3) => number, items: Record<string, number>, dispose: () => void}}
 */
export function buildLand(dna, uniforms, { defs, style: full, quality = 'medium', octaves = 5, sites = [], siteRoads = [] }) {
  const d = DETAIL[quality] || DETAIL.medium, style = transitStyle(full, stageOf(uniforms.uDev.value));
  const dev = uniforms.uDev.value, key = [dna.seed, dna.type, quality, octaves, dev, defs.length].join();
  if (last.key !== key) last = { key, terrain: buildTerrain(dna, defs, { rings: d.rings, segments: d.segments, octaves, dev }) };
  const { terrain } = last;
  if (!terrain) return null;
  const group = new THREE.Group();
  let parts = [];
  const mesh = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; group.add(m); return m; };
  const add = (...a) => parts.push(mesh(...a));
  const instanced = (attributes) => {
    const g = new THREE.InstancedBufferGeometry();
    for (const [k, [data, n]] of Object.entries(attributes)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(data), n));
    return g;
  };

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(terrain.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(terrain.normal, 3));
  geo.setAttribute('aLand', new THREE.BufferAttribute(terrain.land, 3));
  geo.setIndex(new THREE.BufferAttribute(terrain.index, 1));
  // Ersetzt die glatte Kugel vollständig
  mesh(geo, new THREE.ShaderMaterial({ vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, uniforms, defines: { RELIEF: '' } }));

  const local = localStyle(style, dna), light = { uSun: uniforms.uSun, uSunColor: uniforms.uSunColor, uTime: uniforms.uTime, cWindow: { value: new THREE.Vector3(...rgb(style.window)) } };
  const itemMat = new THREE.ShaderMaterial({ vertexShader: ITEM_VERT, fragmentShader: LIGHT, uniforms: light });
  const roadMat = buildingMaterial(uniforms, style);
  roadMat.side = THREE.DoubleSide;
  const blobMat = new THREE.ShaderMaterial({
    vertexShader: BLOB_VERT, fragmentShader: BLOB_FRAG, uniforms: { uSun: uniforms.uSun }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
  });
  const laneMat = new THREE.ShaderMaterial({ vertexShader: LANE_VERT, fragmentShader: LIGHT, uniforms: { ...light, tLanes: { value: null }, uHover: { value: hoverOf(style) } } });
  const haloMat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, uniforms: { uSun: uniforms.uSun, uPx: { value: 1000 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const vehicles = [kitGeometry(vehicleModel(style)), kitGeometry(boatModel(style))], kits = new Map();
  const info = { items: {}, roads: 0, vehicles: 0, boats: 0 };
  let current = null;

  const clear = () => {
    for (const m of parts) { group.remove(m); m.geometry.dispose(); }
    parts = [];
    laneMat.uniforms.tLanes.value?.dispose();
    laneMat.uniforms.tLanes.value = null;
  };

  /** Baut Städte, Straßen und Natur um die bebauten Plätze herum; nur geänderte Plätze lösen etwas aus. */
  function setSites(next, links = []) {
    const key = next.map(({ p }) => p.map((x) => x.toFixed(4)).join()).sort().join(';');
    if (key === current) return;
    current = key;
    clear();
    const plan = planCity(dna, terrain, { ...d, sites: next, siteRoads: links }), blobs = { p: [], n: [], d: [], h: [] };
    info.items = {};
    for (const [model, o] of Object.entries(plan.items)) {
      if (!kits.has(model)) {
        const kit = HOUSES.includes(model) ? houseModel(model, local) : (CIVIC_MODELS.includes(model) ? civicModel(model, local) : natureModel(model, dna.visual));
        let top = 0, wide = 0;
        for (let i = 0; i < kit.pos.length; i += 3) { top = Math.max(top, kit.pos[i + 1]); wide = Math.max(wide, Math.abs(kit.pos[i])); }
        kits.set(model, { src: kitGeometry(kit), top, wide });
      }
      const { src, top, wide } = kits.get(model), g = instanced({ iP: [o.p, 3], iD: [o.d, 4] });
      for (const k of ['position', 'normal', 'uv', 'aCol', 'aGlow']) g.setAttribute(k, src.attributes[k]);
      g.instanceCount = info.items[model] = o.count;
      add(g, itemMat);
      if (FLAT_MODELS.has(model)) continue;
      for (const k of ['p', 'n', 'd']) for (const x of o[k]) blobs[k].push(x);
      for (let i = 0; i < o.count; i++) blobs.h.push(top, wide);
    }
    info.roads = plan.roads.length;
    if (plan.roads.length) add(roadGeometry(plan.roads, local), roadMat);
    if (quality !== 'low' && blobs.h.length) {
      const g = instanced({ iP: [blobs.p, 3], iN: [blobs.n, 3], iD: [blobs.d, 4], iH: [blobs.h, 2] }), disc = new THREE.CircleGeometry(1, 10);
      g.setIndex(disc.index); g.setAttribute('position', disc.attributes.position);
      g.instanceCount = blobs.h.length / 2;
      add(g, blobMat, 1);
    }
    halos(plan, next, links);
    traffic(plan.lanes);
  }

  /** Nachtlichter an allem, was bewohnt, befahren oder in Betrieb ist. */
  function halos({ items, roads }, pads, links) {
    const position = [], data = [], window = rgb(style.window), lamp = style.transit === 'road' ? window : rgb(style.light);
    const put = (p, lift, color, size, power = 1) => { const l = Math.hypot(...p), k = (l + lift) / l; position.push(p[0] * k, p[1] * k, p[2] * k); data.push(color[0] * power, color[1] * power, color[2] * power, size); };
    const along = (pts) => {
      let gap = HALO_GAP / 2;
      pts.forEach((p, i) => { if (i) gap += Math.hypot(...p.map((x, j) => x - pts[i - 1][j])); if (gap >= HALO_GAP) { gap = 0; put(p, 0.0016, lamp, 0.0095, 0.7); } });
    };
    for (const r of roads) if (!r.disc) along(r.left.map((a, i) => a.map((x, j) => (x + r.right[i][j]) / 2)));
    for (const [a, b] of links) along(Array.from({ length: 24 }, (_, i) => { const q = a.map((x, j) => x + (b[j] - x) * i / 23), l = Math.hypot(...q); return q.map((x) => x / l * 1.001); }));
    for (const [model, o] of Object.entries(items)) {
      const home = HOUSES.includes(model) || model === 'pod' || model === 'spire', works = ['dock', 'greenhouse', 'filter'].includes(model);
      if (!home && !works) continue;
      const { top } = kits.get(model);
      for (let i = 0; i < o.count; i++) {
        if (home && hash01(i * 13 + 5) < 0.25) continue;      // nicht jedes Haus ist wach
        const tall = top * o.d[i * 4 + 1] * o.d[i * 4 + 2];
        put(o.p.slice(i * 3, i * 3 + 3), tall * 0.45, window, 0.009 + tall * 0.9, 0.75);
      }
    }
    for (const { p } of pads) {
      const f = frameAt(p);
      put(p, 0.006, window, 0.05, 0.6);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; put([0, 1, 2].map((j) => p[j] + (f.x[j] * Math.cos(a) + f.z[j] * Math.sin(a)) * SITE_SCALE * 0.95), 0.003, lamp, 0.013); }
    }
    info.halos = position.length / 3;
    if (!info.halos) return;
    const g = new THREE.BufferGeometry(), m = new THREE.Points(g, haloMat);
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('aHalo', new THREE.Float32BufferAttribute(data, 4));
    m.frustumCulled = false; m.renderOrder = 3;
    group.add(m); parts.push(m);
  }

  /** Fahrzeuge nach Straßenlänge verteilt, dichter mit der Entwicklung; höchstens d.vehicles. */
  function traffic(lanes) {
    info.vehicles = info.boats = 0;
    if (!lanes.length) return;
    const data = new Float32Array(lanes.length * LANE_POINTS * 4);
    lanes.forEach((l, y) => l.points.forEach((p, x) => data.set(p, (y * LANE_POINTS + x) * 4)));
    const tex = new THREE.DataTexture(data, LANE_POINTS, lanes.length, THREE.RGBAFormat, THREE.FloatType);
    tex.needsUpdate = true;
    laneMat.uniforms.tLanes.value = tex;
    const wish = lanes.map((l) => (l.boat ? Math.max(1, Math.min(4, l.length / 0.15)) : l.length * (14 + 26 * dev)));
    const scale = Math.min(1, d.vehicles / wish.reduce((a, b) => a + b, 0)), m = [[], []], s = [[], []];
    lanes.forEach((l, y) => {
      const n = Math.floor(wish[y] * scale + hash01(y * 7 + 3)), kind = l.boat ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const r = (k) => hash01(y * 131 + i * 17 + k * 7919);
        const speed = (l.boat ? 0.004 + r(1) * 0.004 : 0.006 + r(1) * 0.005) / l.length / (l.loop ? 1 : 2);
        m[kind].push(y, (i + r(2) * 0.8) / n, l.loop && r(3) < 0.5 && !l.boat ? -speed : speed, l.boat ? (r(4) - 0.5) * 0.006 : 0.00075);
        // Güterbahn: Lok und zwei Wagen dicht hintereinander
        const cars = !l.boat && style.transit === 'rail' ? 2 : 0;
        for (let k = 1; k <= cars; k++) { m[kind].push(y, m[kind][m[kind].length - 3 - (k - 1) * 4] - k * VEHICLE * 1.25 / l.length / (l.loop ? 1 : 2), speed, 0.00075); s[kind].push(VEHICLE * 0.85, l.loop ? 1 : 0); }
        s[kind].push(l.boat ? 0.0055 + r(5) * 0.003 : VEHICLE * 0.85, l.loop ? 1 : 0);
      }
    });
    [info.vehicles, info.boats] = s.map((x) => x.length / 2);
    vehicles.forEach((src, k) => {
      if (!s[k].length) return;
      const g = instanced({ iM: [m[k], 4], iS: [s[k], 2] });
      for (const a of ['position', 'normal', 'uv', 'aCol', 'aGlow']) g.setAttribute(a, src.attributes[a]);
      g.instanceCount = s[k].length / 2;
      add(g, laneMat);
    });
  }

  setSites(sites, siteRoads);
  return {
    group, info, setSites,
    /** px: Pixel je Längeneinheit in Abstand 1 */
    update(px) { haloMat.uniforms.uPx.value = px; },
    /** Gegründete Städte für die Nahansicht: Mitte und Winkelradius; die erste ist die Hauptstadt. */
    towns: townsOf(dna, dev).map(({ p, radius }, i) => ({ center: p, radius: i ? Math.max(0.06, radius) : 0.19 })),
    /** Geländehöhe unter einem Punkt in Planetenkoordinaten. */
    heightAt(p) { const l = p.length() || 1; return terrain.sample([p.x / l, p.y / l, p.z / l]).height; },
    dispose() { clear(); for (const o of [...vehicles, ...[...kits.values()].map((k) => k.src), itemMat, roadMat, blobMat, laneMat, haloMat]) o.dispose(); },
  };
}
