// Umland der Kolonie in Three.js: Geländerelief mit dem Oberflächen-Shader des Planeten sowie
// Bewuchs, Gestein und Wohnhäuser als instanzierte Modelle (docs/GRAPHICS.md).
import * as THREE from 'three';
import { buildTerrain, scatter, townsOf } from './colonyTerrain.js';
import { HOUSES, houseModel, natureModel, rgb } from './colonyKit.js';
import { kitGeometry, LIGHT, VARY } from './colonyDistrict.js';
import { PLANET_VERT, PLANET_FRAG } from './shaders.js';

/** Aufwand je Grafikstufe. */
const DETAIL = {
  low: { rings: 120, segments: 240, nature: 700, townNature: 120, houses: 600, townHouses: 150 },
  medium: { rings: 200, segments: 400, nature: 2000, townNature: 500, houses: 1300, townHouses: 320 },
  high: { rings: 260, segments: 520, nature: 3600, townNature: 900, houses: 2200, townHouses: 500 },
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

// Zuletzt berechnetes Gelände: Beim Zurückkehren zur Übersicht entfällt die Rechenzeit
let last = { key: '', terrain: null };

/**
 * @param {object} dna
 * @param {object} uniforms Uniforms der Planetenoberfläche (gemeinsam genutzt)
 * @param {{defs: Array<object>, style: object, quality: string, octaves: number, filled?: boolean}} cfg
 * @returns {null|{group: THREE.Group, heightAt: (p: THREE.Vector3) => number, items: Record<string, number>, dispose: () => void}}
 */
export function buildLand(dna, uniforms, { defs, style, quality = 'medium', octaves = 5, filled = false }) {
  const d = DETAIL[quality] || DETAIL.medium;
  const dev = uniforms.uDev.value, key = [dna.seed, dna.type, quality, octaves, dev, defs.length].join();
  if (last.key !== key) last = { key, terrain: buildTerrain(dna, defs, { rings: d.rings, segments: d.segments, octaves, dev }) };
  const { terrain } = last;
  if (!terrain) return null;
  const group = new THREE.Group();
  const add = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; group.add(m); };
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
  add(geo, new THREE.ShaderMaterial({ vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, uniforms, defines: { RELIEF: '' } }));

  const itemMat = new THREE.ShaderMaterial({
    vertexShader: ITEM_VERT, fragmentShader: LIGHT,
    uniforms: { uSun: uniforms.uSun, uSunColor: uniforms.uSunColor, uTime: uniforms.uTime, cWindow: { value: new THREE.Vector3(...rgb(style.window)) } },
  });
  const blobs = { p: [], n: [], d: [], h: [] }, items = {};
  for (const [model, o] of Object.entries(scatter(dna, terrain, { ...d, filled }))) {
    const kit = HOUSES.includes(model) ? houseModel(model, style) : natureModel(model, dna.visual);
    const src = kitGeometry(kit), g = instanced({ iP: [o.p, 3], iD: [o.d, 4] });
    for (const k of ['position', 'normal', 'uv', 'aCol', 'aGlow']) g.setAttribute(k, src.attributes[k]);
    g.instanceCount = items[model] = o.count;
    add(g, itemMat);
    let top = 0, wide = 0;
    for (let i = 0; i < kit.pos.length; i += 3) { top = Math.max(top, kit.pos[i + 1]); wide = Math.max(wide, Math.abs(kit.pos[i])); }
    for (const k of ['p', 'n', 'd']) for (const x of o[k]) blobs[k].push(x);
    for (let i = 0; i < o.count; i++) blobs.h.push(top, wide);
  }
  if (quality !== 'low' && blobs.h.length) {
    const g = instanced({ iP: [blobs.p, 3], iN: [blobs.n, 3], iD: [blobs.d, 4], iH: [blobs.h, 2] }), disc = new THREE.CircleGeometry(1, 10);
    g.setIndex(disc.index); g.setAttribute('position', disc.attributes.position);
    g.instanceCount = blobs.h.length / 2;
    add(g, new THREE.ShaderMaterial({
      vertexShader: BLOB_VERT, fragmentShader: BLOB_FRAG, uniforms: { uSun: uniforms.uSun }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    }), 1);
  }
  return {
    group, items,
    /** Gegründete Städte für die Nahansicht: Mitte und Winkelradius; die erste ist die Hauptstadt. */
    towns: townsOf(dna, dev).map(({ p, radius }, i) => ({ center: p, radius: i ? Math.max(0.05, radius) : 0.17 })),
    /** Geländehöhe unter einem Punkt in Planetenkoordinaten. */
    heightAt(p) { const l = p.length() || 1; return terrain.sample([p.x / l, p.y / l, p.z / l]).height; },
  };
}
