// Prozeduraler Planetenrenderer (Three.js / WebGL).
// Die Darstellung wird vollständig aus der serverseitigen Planet-DNA abgeleitet:
// gleiche DNA → gleiches Erscheinungsbild bei jedem Besuch.
import * as THREE from 'three';
import { PLANET_VERT, PLANET_FRAG, CLOUD_FRAG, ATMO_VERT, ATMO_FRAG, RING_VERT, RING_FRAG } from './shaders.js';
import { graphics } from '../core/settings.js';

const col = (hex, fallback = '#888888') => new THREE.Color(hex || fallback);
const SUN_DIR = new THREE.Vector3(-1.0, 0.25, 0.65).normalize();

function qualityParams() {
  const q = graphics().quality;
  return {
    low: { seg: 64, oct: 4, pr: 1 },
    medium: { seg: 128, oct: 5, pr: 1.5 },
    high: { seg: 192, oct: 7, pr: 2 },
  }[q] || { seg: 128, oct: 5, pr: 1.5 };
}

/** Entwicklungsstufe → Intensität der Stadtlichter (0..1). */
export function cityIntensity(stage) {
  if (!stage) return 0;
  return Math.min(1, 0.12 + (stage - 1) * 0.13);
}

/** Baut die Szene-Objekte eines Planeten aus der DNA. */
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
    uCity: { value: opts.city ?? 0 },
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

  // Achsneigung
  const tilt = THREE.MathUtils.degToRad(Math.min(dna.axial_tilt ?? 15, 40));
  group.rotation.z = tilt * 0.6;

  const rotSpeed = (2 * Math.PI) / Math.max(8, dna.rotation_hours || 24) / 40; // Darstellung: stark beschleunigt
  return {
    group, surface, clouds, atmo, ring, uniforms,
    update(t) {
      uniforms.uTime.value = t;
      surface.rotation.y = t * rotSpeed;
      if (clouds) {
        clouds.rotation.y = t * rotSpeed * 1.25;
        clouds.material.uniforms.uTime.value = t;
      }
      if (ring) ring.material.uniforms.uPlanetPos.value.setFromMatrixPosition(group.matrixWorld);
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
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
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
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
    el.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, y: e.clientY, rx: this.rot.x, ry: this.rot.y }; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.rot.y = this.drag.ry + (e.clientX - this.drag.x) * 0.006;
      this.rot.x = Math.max(-1.2, Math.min(1.2, this.drag.rx + (e.clientY - this.drag.y) * 0.006));
    });
    const up = () => { this.drag = null; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = Math.max(0.45, Math.min(2.5, this.zoom * (1 + Math.sign(e.deltaY) * 0.08)));
    }, { passive: false });
  }

  setPlanet(dna, opts = {}) {
    if (this.planet) {
      this.pivot.remove(this.planet.group);
      this.planet.dispose();
    }
    this.planet = buildPlanetGroup(dna, opts);
    this.pivot.add(this.planet.group);
    this.boundRadius = dna.ring ? Math.max(1.06, dna.ring.outer * 0.92) : 1.06;
    this.fitCamera();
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
    this.camera.position.set(this.offsetX * this.distance * 0.25, 0, this.distance);
    this.camera.lookAt(this.offsetX * this.distance * 0.25, 0, 0);
    this.planet?.update(t);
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
const THUMB_VERSION = 5;

function thumbKey(dna, stage, size) {
  return `aet.thumb.${THUMB_VERSION}.${dna.seed}.${dna.type}.${stage || 0}.${size}`;
}

/**
 * Rendert ein statisches Vorschaubild (Data-URL) mit einer gemeinsam genutzten WebGL-Instanz
 * und speichert es im Asset-Cache (Speicher + localStorage).
 */
export function planetThumbnail(dna, { size = 96, stage = 0 } = {}) {
  if (dna.type === 'asteroid_belt') return beltThumb(size);
  const key = thumbKey(dna, stage, size);
  if (memCache.has(key)) return memCache.get(key);
  try {
    const stored = localStorage.getItem(key);
    if (stored) { memCache.set(key, stored); return stored; }
  } catch { /* localStorage nicht verfügbar */ }
  if (!thumbRenderer) {
    thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.setClearColor(0x000000, 0);
    thumbScene = new THREE.Scene();
    thumbCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  }
  thumbRenderer.setSize(size, size, false);
  const hasRing = !!dna.ring;
  thumbCamera.position.set(0, 0, hasRing ? 4.6 + dna.ring.outer * 0.9 : 4.1);
  thumbCamera.lookAt(0, 0, 0);
  const p = buildPlanetGroup(dna, { quality: { seg: 64, oct: 5, pr: 1 }, city: cityIntensity(stage) });
  p.group.rotation.x = 0.15;
  thumbScene.add(p.group);
  p.update(3);
  p.group.updateMatrixWorld(true);
  p.update(3);
  thumbRenderer.render(thumbScene, thumbCamera);
  const url = thumbRenderer.domElement.toDataURL('image/webp', 0.85);
  thumbScene.remove(p.group);
  p.dispose();
  memCache.set(key, url);
  try { localStorage.setItem(key, url); } catch { pruneThumbCache(); }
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
