// Raumstationen: prozedurale Module (visual.shape) in Stationskoordinaten, Vorschaubilder je config_hash.
// Lage und Drehung stammen vom Server (position, rotation in Grad XYZ); hier wird nur gezeichnet.
import * as THREE from 'three';

/** Gestaltung je Spezies: Rumpfton, Rundung und Lichtfarbe; Akzente kommen aus den Imperiumsfarben. */
const SPECIES_STYLE = {
  terran: { hull: 0xb9bec6, dark: 0x4a5059, seg: 24, light: 0xffe2a8 },
  kharvok: { hull: 0x8c7a6b, dark: 0x3b302a, seg: 6, light: 0xff8a4c },
  vaelorian: { hull: 0xd8dde8, dark: 0x6d7690, seg: 32, light: 0xa8d8ff },
  nexus: { hull: 0x5b6470, dark: 0x22262c, seg: 8, light: 0x7dffcf },
  zorathi: { hull: 0x9aa58a, dark: 0x3d4535, seg: 12, light: 0xd8ff7a },
  elyndra: { hull: 0xe6d8ef, dark: 0x7a6488, seg: 32, light: 0xffb8f0 },
};
const styleFor = (species) => SPECIES_STYLE[species] || SPECIES_STYLE.terran;

const DEG = Math.PI / 180;

/** Materialsatz je Station (Farben der Spezies und des Imperiums). */
function materials(view) {
  const st = styleFor(view.species_design);
  const accent = new THREE.Color(view.color_primary || '#4aa3ff');
  const second = new THREE.Color(view.color_secondary || '#223344');
  return {
    seg: st.seg,
    hull: new THREE.MeshStandardMaterial({ color: st.hull, metalness: 0.55, roughness: 0.45 }),
    dark: new THREE.MeshStandardMaterial({ color: st.dark, metalness: 0.6, roughness: 0.6 }),
    accent: new THREE.MeshStandardMaterial({ color: accent, metalness: 0.4, roughness: 0.5 }),
    second: new THREE.MeshStandardMaterial({ color: second, metalness: 0.4, roughness: 0.6 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x1a2a55, metalness: 0.8, roughness: 0.25, emissive: 0x0a1430, emissiveIntensity: 0.6 }),
    glow: new THREE.MeshStandardMaterial({ color: st.light, emissive: st.light, emissiveIntensity: 1.6 }),
    energy: new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.2 }),
    shield: new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.5, transparent: true, opacity: 0.18, depthWrite: false }),
  };
}

// ---------------------------------------------------------------- Formen (lokale Achsen: Länge entlang z)

function cyl(r, len, mat, seg, axis = 'z') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  return m;
}
function box(x, y, z, mat) { return new THREE.Mesh(new THREE.BoxGeometry(x, y, z), mat); }
function at(obj, x, y, z) { obj.position.set(x, y, z); return obj; }

const SHAPES = {
  core(d, M) {
    const g = new THREE.Group();
    g.add(cyl(d[0] * 0.42, d[2] * 0.82, M.hull, M.seg));
    g.add(at(cyl(d[0] * 0.5, 0.5, M.accent, M.seg), 0, 0, d[2] * 0.3));
    g.add(at(cyl(d[0] * 0.5, 0.5, M.accent, M.seg), 0, 0, -d[2] * 0.3));
    g.add(at(cyl(d[0] * 0.44, 0.25, M.glow, M.seg), 0, 0, 0));
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const port = cyl(0.8, 0.6, M.dark, 12, x ? 'x' : (y ? 'y' : 'z'));
      g.add(at(port, x * (d[0] / 2 - 0.3), y * (d[1] / 2 - 0.3), z * (d[2] / 2 - 0.3)));
    }
    return g;
  },
  corridor(d, M) {
    const g = new THREE.Group();
    g.add(cyl(d[0] * 0.42, d[2], M.hull, M.seg));
    for (const z of [-d[2] / 2 + 0.3, 0, d[2] / 2 - 0.3]) g.add(at(cyl(d[0] * 0.5, 0.35, M.dark, M.seg), 0, 0, z));
    g.add(at(box(0.12, 0.12, d[2] * 0.7, M.glow), 0, d[1] * 0.42, 0));
    return g;
  },
  junction(d, M) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(d[0] * 0.42, M.seg, Math.max(6, M.seg / 2)), M.hull));
    g.add(cyl(d[0] * 0.46, 0.3, M.accent, M.seg, 'y'));
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      g.add(at(cyl(0.7, 0.5, M.dark, 12, x ? 'x' : (y ? 'y' : 'z')), x * (d[0] / 2 - 0.25), y * (d[1] / 2 - 0.25), z * (d[2] / 2 - 0.25)));
    }
    return g;
  },
  truss(d, M) {
    const g = new THREE.Group();
    const w = d[0] / 2 - 0.08;
    for (const [x, y] of [[w, w], [-w, w], [w, -w], [-w, -w]]) g.add(at(box(0.12, 0.12, d[2], M.dark), x, y, 0));
    const n = Math.round(d[2] / 2);
    for (let i = 0; i <= n; i++) {
      const z = -d[2] / 2 + (i * d[2]) / n;
      g.add(at(box(d[0], 0.08, 0.08, M.hull), 0, w, z), at(box(d[0], 0.08, 0.08, M.hull), 0, -w, z));
      g.add(at(box(0.08, d[1], 0.08, M.hull), w, 0, z), at(box(0.08, d[1], 0.08, M.hull), -w, 0, z));
    }
    return g;
  },
  solar(d, M) {
    const g = new THREE.Group();
    g.add(at(box(0.3, 0.3, d[2], M.dark), 0, 0, 0));
    const wing = (d[0] - 0.6) / 2;
    for (const s of [-1, 1]) {
      g.add(at(box(wing, d[1] * 0.6, d[2] * 0.92, M.panel), s * (0.3 + wing / 2), 0, 0));
      for (let i = 1; i < 4; i++) g.add(at(box(0.04, d[1] * 0.7, d[2] * 0.92, M.dark), s * (0.3 + (wing * i) / 4), 0, 0));
    }
    return g;
  },
  reactor(d, M) {
    const g = new THREE.Group();
    g.add(cyl(d[0] * 0.4, d[2] * 0.9, M.hull, M.seg));
    g.add(at(cyl(d[0] * 0.47, 0.6, M.energy, M.seg), 0, 0, d[2] * 0.15));
    for (let i = 0; i < 4; i++) {
      const fin = box(0.15, d[1] * 0.95, d[2] * 0.5, M.dark);
      fin.rotation.z = (i * Math.PI) / 4;
      g.add(fin);
    }
    return g;
  },
  fusion(d, M) {
    const g = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(d[0] * 0.34, d[0] * 0.1, 12, Math.max(16, M.seg * 2)), M.hull);
    g.add(torus);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(d[0] * 0.18, 20, 12), M.energy));
    g.add(at(cyl(0.6, d[2] * 0.5, M.dark, 12), 0, 0, -d[2] * 0.25));
    for (let i = 0; i < 3; i++) {
      const spoke = box(d[0] * 0.68, 0.2, 0.2, M.accent);
      spoke.rotation.z = (i * Math.PI) / 3;
      g.add(spoke);
    }
    return g;
  },
  dock(d, M) {
    const g = new THREE.Group();
    g.add(at(box(d[0] * 0.5, d[1] * 0.5, d[2] * 0.85, M.hull), 0, 0, -d[2] * 0.06));
    g.add(at(cyl(d[0] * 0.5, 0.4, M.accent, M.seg), 0, 0, d[2] / 2 - 0.4));
    g.add(at(box(0.1, 0.1, d[2] * 0.8, M.glow), d[0] * 0.3, 0, 0), at(box(0.1, 0.1, d[2] * 0.8, M.glow), -d[0] * 0.3, 0, 0));
    return g;
  },
  container(d, M) {
    const g = new THREE.Group();
    g.add(box(d[0] * 0.9, d[1] * 0.9, d[2] * 0.95, M.hull));
    for (const z of [-d[2] * 0.3, 0, d[2] * 0.3]) g.add(at(box(d[0], d[1], 0.25, M.dark), 0, 0, z));
    g.add(at(box(d[0] * 0.92, 0.3, d[2] * 0.5, M.accent), 0, d[1] * 0.45, 0));
    return g;
  },
  tanks(d, M) {
    const g = new THREE.Group();
    const r = d[0] * 0.24;
    for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.add(at(new THREE.Mesh(new THREE.SphereGeometry(r, M.seg, Math.max(6, M.seg / 2)), M.hull), x * r, y * r, d[2] * 0.12));
    g.add(at(box(0.5, 0.5, d[2] * 0.9, M.dark), 0, 0, 0));
    g.add(at(cyl(d[0] * 0.5, 0.3, M.accent, M.seg), 0, 0, -d[2] * 0.3));
    return g;
  },
  turret(d, M) {
    const g = new THREE.Group();
    g.add(at(cyl(d[0] * 0.45, d[1] * 0.35, M.dark, M.seg, 'y'), 0, -d[1] * 0.3, 0));
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(d[0] * 0.32, M.seg, Math.max(6, M.seg / 2)), M.hull), 0, 0.1, 0));
    for (const x of [-0.3, 0.3]) g.add(at(cyl(0.12, d[2] * 0.75, M.accent, 8), x, 0.2, d[2] * 0.3));
    return g;
  },
  shield(d, M) {
    const g = new THREE.Group();
    g.add(at(cyl(d[0] * 0.25, d[2] * 0.6, M.dark, M.seg), 0, 0, -d[2] * 0.15));
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(d[0] * 0.3, 20, 12), M.energy), 0, 0, d[2] * 0.15));
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(d[0] * 0.48, 24, 16), M.shield), 0, 0, d[2] * 0.1));
    return g;
  },
  extractor(d, M) {
    const g = new THREE.Group();
    g.add(at(box(d[0] * 0.6, d[1] * 0.6, d[2] * 0.6, M.hull), 0, 0, -d[2] * 0.2));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(d[0] * 0.4, d[2] * 0.4, M.seg), M.dark);
    cone.rotation.x = Math.PI / 2;
    g.add(at(cone, 0, 0, d[2] * 0.3));
    g.add(at(cyl(d[0] * 0.45, 0.3, M.accent, M.seg), 0, 0, 0.1));
    return g;
  },
  collector(d, M) {
    const g = new THREE.Group();
    g.add(at(cyl(d[0] * 0.2, d[2] * 0.6, M.hull, M.seg), 0, 0, -d[2] * 0.2));
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(d[0] * 0.48, d[0] * 0.18, d[2] * 0.4, M.seg, 1, true), M.dark.clone());
    funnel.material.side = THREE.DoubleSide;
    funnel.rotation.x = Math.PI / 2;
    g.add(at(funnel, 0, 0, d[2] * 0.3));
    g.add(at(cyl(d[0] * 0.3, 0.3, M.accent, M.seg), 0, 0, 0));
    return g;
  },
  sensor(d, M) {
    const g = new THREE.Group();
    g.add(at(cyl(0.3, d[2] * 0.6, M.dark, 10), 0, 0, -d[2] * 0.2));
    const dish = new THREE.Mesh(new THREE.SphereGeometry(d[0] * 0.48, M.seg, 8, 0, Math.PI * 2, 0, Math.PI / 3.2), M.hull.clone());
    dish.material.side = THREE.DoubleSide;
    dish.rotation.x = -Math.PI / 2;
    g.add(at(dish, 0, 0, d[2] * 0.05));
    g.add(at(cyl(0.08, d[2] * 0.4, M.accent, 6), 0, 0, d[2] * 0.25));
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), M.glow), 0, 0, d[2] * 0.46));
    return g;
  },
};

/** Zustand sichtbar machen: im Bau als Drahtgitter, ohne Energie/abgeschaltet ohne Leuchten. */
function applyStatus(group, status) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.material;
    if (status === 'building') {
      o.material = new THREE.MeshBasicMaterial({ color: 0x7fc8ff, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false });
    } else if (status === 'offline' || status === 'disabled') {
      if (src.emissive && src.emissiveIntensity > 0) {
        o.material = src.clone();
        o.material.emissiveIntensity = 0;
        o.material.color.multiplyScalar(0.45);
      }
    }
  });
}

/**
 * Baut die Station als THREE.Group. Jedes Modul trägt userData.moduleId.
 * opts.highlight: Modul-ID mit Hervorhebung.
 */
export function buildStationGroup(view, opts = {}) {
  const M = materials(view);
  const root = new THREE.Group();
  for (const m of view.modules) {
    const make = SHAPES[m.visual?.shape] || ((d) => box(d[0], d[1], d[2], M.hull));
    const g = new THREE.Group();
    const body = make(m.dimensions, M);
    g.add(body);
    applyStatus(body, m.status);
    g.position.set(m.position[0], m.position[1], m.position[2]);
    g.rotation.set(m.rotation[0] * DEG, m.rotation[1] * DEG, m.rotation[2] * DEG, 'XYZ');
    g.userData.moduleId = m.id;
    // unsichtbare Trefferfläche für die Auswahl
    const hit = new THREE.Mesh(new THREE.BoxGeometry(m.dimensions[0], m.dimensions[1], m.dimensions[2]), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.moduleId = m.id;
    hit.userData.hit = true;
    g.add(hit);
    if (opts.highlight === m.id) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(hit.geometry), new THREE.LineBasicMaterial({ color: 0xffd36b }));
      g.add(edges);
    }
    root.add(g);
  }
  root.userData.materials = M;
  return root;
}

/** Einzelnes Modul als Geistermodell (Platzierungsvorschau). */
export function ghostModule(view, def, position, rotation, ok = true) {
  const M = materials(view);
  const g = new THREE.Group();
  const body = (SHAPES[def.visual?.shape] || ((d) => box(d[0], d[1], d[2], M.hull)))(def.dimensions, M);
  body.traverse((o) => {
    if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: ok ? 0x7dffb0 : 0xff6b6b, transparent: true, opacity: 0.45, depthWrite: false });
  });
  g.add(body);
  g.position.set(position[0], position[1], position[2]);
  g.rotation.set(rotation[0] * DEG, rotation[1] * DEG, rotation[2] * DEG, 'XYZ');
  return g;
}

/** Radius der Hülle aller Module (für Kamera und Vorschaubild). */
export function stationRadius(view) {
  let r = 4;
  for (const m of view.modules) {
    const half = Math.hypot(m.dimensions[0], m.dimensions[1], m.dimensions[2]) / 2;
    r = Math.max(r, Math.hypot(m.position[0], m.position[1], m.position[2]) + half);
  }
  return r;
}

export function disposeGroup(group) {
  const seen = new Set();
  group.traverse((o) => {
    o.geometry?.dispose();
    if (o.material && !seen.has(o.material)) { seen.add(o.material); o.material.dispose(); }
  });
}

export function addLights(scene) {
  scene.add(new THREE.AmbientLight(0x8090a8, 0.55));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  sun.position.set(-30, 25, 18);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x6688ff, 0.6);
  rim.position.set(20, -10, -25);
  scene.add(rim);
}

// ---------------------------------------------------------------- Vorschaubilder

let thumbRenderer = null;
const thumbCache = new Map();
const THUMB_VERSION = 1;

/** Statisches Vorschaubild (Data-URL); neu gerendert nur, wenn sich config_hash ändert. */
export function stationThumbnail(view, size = 128) {
  const key = `aet.station.${THUMB_VERSION}.${view.id}.${view.config_hash}.${size}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  try {
    const stored = localStorage.getItem(key);
    if (stored) { thumbCache.set(key, stored); return stored; }
  } catch { /* localStorage nicht verfügbar */ }
  if (!thumbRenderer) {
    thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.setClearColor(0x000000, 0);
  }
  thumbRenderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  addLights(scene);
  const group = buildStationGroup(view);
  scene.add(group);
  const r = stationRadius(view);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, r * 10);
  const dir = new THREE.Vector3(0.9, 0.6, 1.1).normalize();
  cam.position.copy(dir.multiplyScalar(r / Math.sin((35 * DEG) / 2) * 0.95));
  cam.lookAt(0, 0, 0);
  thumbRenderer.render(scene, cam);
  const url = thumbRenderer.domElement.toDataURL('image/webp', 0.85);
  disposeGroup(group);
  thumbCache.set(key, url);
  try {
    localStorage.setItem(key, url);
  } catch { /* voll: Vorschaubilder sind jederzeit neu erzeugbar */ }
  return url;
}
