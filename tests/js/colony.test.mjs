import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildingModel, scaffoldModel, craneModel, vehicleModel, trafficUnits, padHeight, ASSETS, FORMS, VEHICLES, MAX_PARTS } from '../../public/js/render/colonyKit.js';
import { districtSites, roadTree, angle, frameAt, SPACING } from '../../public/js/render/colonyLayout.js';
import { settlementsFor } from '../../public/js/render/settlements.js';

// Definitionen direkt aus der Konfiguration lesen (kein PHP im Node-Container)
const cfg = (f) => readFileSync(new URL(`../../config/${f}`, import.meta.url), 'utf8');
const defs = cfg('buildings/buildings.php').split(/\n {8}'(?=[a-z_]+' => \[\n)/).slice(1).map((b) => ({
  id: b.match(/^[a-z_]+/)[0], asset: b.match(/'asset' => '(\w+)'/)[1], max_level: Number(b.match(/'max_level' => (\d+)/)[1]),
}));
const styles = [...cfg('species/species.php').matchAll(/'architecture' => \[(.*?)\]/g)].map(([, a]) =>
  Object.fromEntries([...a.matchAll(/'(\w+)' => (?:'([^']*)'|null)/g)].map(([, k, v]) => [k, v ?? null])));

const dna = (seed, sea = 0.02, type = 'terrestrial') => ({
  seed, type, visual: { sea_level: sea, continent_scale: 1.5, roughness: 0.5, ice_caps: 0.2, noise_offset: [seed % 97, (seed * 7) % 89, (seed * 13) % 83] },
});

test('Konfiguration: jede Darstellung und jede Bauform ist zeichenbar, jedes Volk baut anders', () => {
  assert.equal(defs.length, 17);
  assert.equal(styles.length, 6);
  for (const d of defs) assert.ok(ASSETS.includes(d.asset), `Darstellung ${d.asset} fehlt`);
  for (const s of styles) { assert.ok(FORMS.includes(s.form), s.form); assert.ok(VEHICLES.includes(s.vehicle), s.vehicle); }
  assert.equal(new Set(styles.map((s) => s.form)).size, 6);
  assert.equal(new Set(styles.map((s) => s.vehicle)).size, 6);
  for (const d of defs) {
    const shapes = new Set(styles.map((s) => buildingModel(d.asset, 5, s, { max: d.max_level }).pos.map((v) => v.toFixed(3)).join()));
    assert.equal(shapes.size, 6, `${d.id}: gleiche Form bei mehreren Völkern`);
  }
});

test('Jede Ausbaustufe verändert das Gebäude sichtbar: mehr Flächen, nie weniger Höhe', () => {
  for (const s of styles) for (const d of defs) {
    let tris = buildingModel(d.asset, 0, s, { max: d.max_level }).triangles, top = 0;
    for (let l = 1; l <= d.max_level; l++) {
      const k = buildingModel(d.asset, l, s, { max: d.max_level });
      let t = 0;
      for (let i = 1; i < k.pos.length; i += 3) t = Math.max(t, k.pos[i]);
      assert.ok(k.triangles > tris, `${s.form}/${d.id} Stufe ${l}: kein neuer Anbau`);
      assert.ok(t >= top - 1e-9, `${s.form}/${d.id} Stufe ${l}: niedriger als zuvor`);
      tris = k.triangles; top = t;
    }
    assert.ok(tris < 9000, `${s.form}/${d.id}: ${tris} Dreiecke`);
  }
  assert.ok(defs.every((d) => d.max_level <= MAX_PARTS), 'für jede Stufe gibt es einen Anbauplatz');
});

test('Geometrie ist gültig: endliche Werte, Einheitsnormalen, passende Feldlängen, innerhalb des Platzes', () => {
  for (const s of styles) {
    const kits = [...defs.map((d) => buildingModel(d.asset, d.max_level, s, { max: d.max_level, water: true })), scaffoldModel(s), craneModel(s), vehicleModel(s)];
    for (const k of kits) {
      const n = k.pos.length / 3;
      assert.ok(n > 0 && k.pos.every(Number.isFinite) && k.col.every((c) => c >= 0 && c <= 1));
      assert.equal(k.nor.length, n * 3); assert.equal(k.col.length, n * 3); assert.equal(k.glow.length, n * 2); assert.equal(k.uv.length, n * 2);
      for (let i = 0; i < n; i++) {
        assert.ok(Math.abs(Math.hypot(k.nor[i * 3], k.nor[i * 3 + 1], k.nor[i * 3 + 2]) - 1) < 1e-6);
        assert.ok(Math.hypot(k.pos[i * 3], k.pos[i * 3 + 2]) < 1.35);
      }
    }
  }
});

test('Verkehr wächst mit jeder Stufe und behält die vorhandenen Einheiten', () => {
  assert.deepEqual(trafficUnits(0), []);
  for (let l = 1; l <= 40; l++) {
    const a = trafficUnits(l - 1), b = trafficUnits(l);
    assert.ok(b.length >= a.length + 3);
    assert.deepEqual(b.slice(0, a.length), a);
  }
  assert.ok(trafficUnits(2).includes('drone'));
  assert.ok(trafficUnits(5).includes('shuttle'));
});

test('Bebauungsplan: fester Platz je Gebäudetyp, Abstand, Verwaltung im Zentrum, Wasserlage richtig erkannt', () => {
  for (const seed of [11, 4242, 98765, 31337, 777]) for (const sea of [-1, 0.02, 0.3, 2]) {
    const d = dna(seed, sea, sea === 2 ? 'ocean' : 'terrestrial');
    const sites = districtSites(d, defs);
    assert.deepEqual(Object.keys(sites).sort(), defs.map((x) => x.id).sort());
    assert.deepEqual(districtSites(d, defs), sites);
    assert.equal(Object.keys(sites)[0], 'colony_hq');
    assert.ok(angle(sites.colony_hq.p, settlementsFor(d)[0]) < 1e-6);
    const list = Object.values(sites);
    for (let i = 0; i < list.length; i++) {
      assert.ok(Math.abs(Math.hypot(...list[i].p) - 1) < 1e-9);
      for (let j = 0; j < i; j++) assert.ok(angle(list[i].p, list[j].p) > SPACING * 0.9);
    }
    if (sea === 2) assert.ok(list.every((s) => s.water), 'Wasserwelt: alle Plätze auf Plattformen');
    if (sea === -1) assert.ok(list.every((s) => !s.water));
  }
  assert.deepEqual(districtSites({ seed: 1, type: 'gas_giant' }, defs), {});
  assert.ok(padHeight(true) > padHeight(false));
});

test('Straßennetz verbindet alle bebauten Plätze mit dem Verwaltungssitz', () => {
  const sites = districtSites(dna(4242), defs);
  for (const built of [['colony_hq'], ['metal_mine', 'colony_hq', 'farm'], ['farm', 'solar_plant'], defs.map((d) => d.id)]) {
    const known = built.filter((id) => sites[id]), parent = roadTree(sites, built);
    assert.deepEqual(Object.keys(parent).sort(), known.sort());
    const roots = Object.values(parent).filter((p) => p === null);
    assert.equal(roots.length, 1);
    for (const id of known) { let c = id, n = 0; while (parent[c]) { c = parent[c]; assert.ok(n++ < 20, 'Kreis im Straßennetz'); } }
  }
  assert.deepEqual(roadTree(sites, []), {});
});

test('Bezugssystem ist rechtshändig und orthonormal, auch an den Polen', () => {
  for (const n of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0.6, 0.8, 0], [0.48, -0.6, 0.64]]) {
    const { x, y, z } = frameAt(n), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const v of [x, y, z]) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-9);
    assert.ok(Math.abs(dot(x, y)) + Math.abs(dot(y, z)) + Math.abs(dot(x, z)) < 1e-9);
    const c = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    assert.ok(dot(c, z) > 0.999);
  }
});
