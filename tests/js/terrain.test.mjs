import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTerrain, scatter, floraFor, townsOf, MAX_RELIEF } from '../../public/js/render/colonyTerrain.js';
import { districtSites, SITE_SCALE } from '../../public/js/render/colonyLayout.js';
import { houseModel, natureModel, HOUSES, NATURE_MODELS } from '../../public/js/render/colonyKit.js';
import { settlementsFor } from '../../public/js/render/settlements.js';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const defs = read('config/buildings/buildings.php').split(/\n {8}'(?=[a-z_]+' => \[\n)/).slice(1).map((b) => ({ id: b.match(/^[a-z_]+/)[0], asset: b.match(/'asset' => '(\w+)'/)[1] }));
const styles = [...read('config/species/species.php').matchAll(/'architecture' => \[(.*?)\]/g)].map(([, a]) =>
  Object.fromEntries([...a.matchAll(/'(\w+)' => (?:'([^']*)'|null)/g)].map(([, k, v]) => [k, v ?? null])));
const dna = (seed, type = 'terran', visual = {}, temperature = 290) => ({
  seed, type, temperature, visual: { sea_level: 0.02, continent_scale: 1.5, roughness: 0.5, mountain: 0.6, ice_caps: 0.1, atmosphere_strength: 0.6, noise_offset: [seed % 97, (seed * 7) % 89, (seed * 13) % 83], ...visual },
});
const total = (s, models) => models.reduce((n, m) => n + (s[m]?.count ?? 0), 0);
const len = (a, i) => Math.hypot(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);

test('Gelände: echtes Relief, eben an den Bauplätzen, Wasser bleibt flach', () => {
  for (const seed of [11, 4242, 31337]) {
    const d = dna(seed), g = buildTerrain(d, defs), n = g.position.length / 3;
    let top = 0;
    for (let i = 0; i < n; i++) {
      const h = len(g.position, i) - 1;
      assert.ok(Number.isFinite(h) && h >= 0 && h <= MAX_RELIEF + 0.001);
      assert.ok(Math.abs(len(g.normal, i) - 1) < 1e-4);
      top = Math.max(top, h);
    }
    assert.ok(top > 0.02, `seed ${seed}: höchster Punkt ${top}`);
    for (const [id, s] of Object.entries(districtSites(d, defs))) assert.ok(g.sample(s.p).height < 0.0005, `${id} steht nicht eben`);
    for (let i = 0; i < 400; i++) {
      const a = i * 2.4, r = 0.02 + i * 0.0018, p = [0, 1, 2].map((k) => g.center[k] * Math.cos(r) + (g.frame.x[k] * Math.cos(a) + g.frame.z[k] * Math.sin(a)) * Math.sin(r));
      const q = g.sample(p);
      if (q.above < -0.03) assert.ok(q.height < 0.004, 'Berg im Wasser');
    }
  }
});

test('Flächen des Geländes zeigen nach außen', () => {
  const { index, position: P } = buildTerrain(dna(7), defs, { rings: 60, segments: 120 });
  for (let o = 0; o < index.length; o += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((j) => P[index[o + k] * 3 + j]));
    const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    assert.ok((u[1] * w[2] - u[2] * w[1]) * a[0] + (u[2] * w[0] - u[0] * w[2]) * a[1] + (u[0] * w[1] - u[1] * w[0]) * a[2] > -1e-9);
  }
});

test('Gelände umspannt den ganzen Planeten; auch entfernte Städte stehen auf ebenem Grund', () => {
  const d = dna(4242), g = buildTerrain(d, defs, { dev: 1 }), towns = townsOf(d, 1);
  assert.equal(towns.length, settlementsFor(d).length);
  assert.deepEqual(towns[0].p, g.center, 'Hauptstadt zuerst');
  assert.equal(townsOf(d, 0).length, 1);
  for (const t of towns) assert.ok(g.sample(t.p).height < 0.008, 'Stadt am Hang');
  let far = 0;
  for (let i = 0; i < g.land.length; i += 3) { const p = g.position, dot = p[i] * g.center[0] + p[i + 1] * g.center[1] + p[i + 2] * g.center[2]; if (dot < -0.3) far = Math.max(far, g.land[i]); }
  assert.ok(far > 0.3, 'Rückseite ohne Relief');
});

test('Jeder Planetentyp hat eigene Natur; Bäume nur in gemäßigtem Klima', () => {
  const main = (type, t = 290, v = {}) => floraFor(dna(3, type, v, t))[0][0];
  assert.equal(main('terran'), 'tree');
  assert.equal(main('terran', 255), 'conifer');
  assert.equal(main('terran', 400), 'boulder');
  assert.equal(main('ocean'), 'tree');
  assert.equal(main('desert', 320), 'cactus');
  assert.deepEqual(['ice', 'volcanic', 'toxic', 'crystal', 'barren', 'dwarf'].map((x) => main(x)), ['ice', 'basalt', 'fungus', 'shard', 'boulder', 'boulder']);
  const modelled = ['terran', 'desert', 'ice', 'volcanic', 'toxic', 'crystal', 'barren', 'ocean', 'super_earth', 'dwarf'].flatMap((x) => floraFor(dna(3, x)).map(([m]) => m));
  for (const m of modelled) assert.ok(NATURE_MODELS.includes(m), m);
});

test('Wohnstadt: wächst mit der Entwicklung, jede gegründete Stadt hat Häuser, Kolonieviertel bleibt frei', () => {
  const d = dna(4242), count = (dev, o) => total(scatter(d, buildTerrain(d, defs, { dev }), o), HOUSES);
  const a = count(0), b = count(0.4), c = count(1);
  assert.ok(a > 0 && b > a && c > b, `${a} ${b} ${c}`);
  const g = buildTerrain(d, defs, { dev: 1 }), s = scatter(d, g), points = HOUSES.flatMap((m) => { const o = s[m]; return o ? Array.from({ length: o.count }, (_, i) => o.p.slice(i * 3, i * 3 + 3)) : []; });
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  for (const [i, t] of settlementsFor(d).entries()) assert.ok(points.filter((p) => dist(p, t) < 0.45).length >= 5, `Stadt ${i} ohne Häuser`);
  for (const site of Object.values(districtSites(d, defs))) assert.ok(points.every((p) => dist(p, site.p) > SITE_SCALE), 'Haus auf einem Bauplatz');
  // Fremde Planeten ohne Kolonieviertel: Die Wohnstadt füllt die Mitte
  const filled = scatter(d, buildTerrain(d, defs, { dev: 0.4 }), { filled: true });
  assert.ok(HOUSES.some((m) => filled[m] && Array.from({ length: filled[m].count }, (_, i) => filled[m].p.slice(i * 3, i * 3 + 3)).some((p) => dist(p, g.center) < 0.03)));
});

test('Lebensfeindliche Welten wohnen unter Kuppeln, Wasserwelten auf Plattformen; Höchstzahlen gelten; deterministisch', () => {
  const run = (d, o) => scatter(d, buildTerrain(d, defs, { dev: 0.5 }), o);
  const hostile = run(dna(9, 'barren', { atmosphere_strength: 0, sea_level: -1, craters: 0.8 }));
  assert.ok(hostile.habitat.count > 50 && !hostile.tower);
  assert.ok(!run(dna(9)).habitat);
  assert.ok(total(run(dna(6, 'ocean', { sea_level: 2 })), HOUSES) > 50);
  const few = run(dna(9), { nature: 100, townNature: 10, houses: 80, townHouses: 5 }), others = townsOf(dna(9), 0.5).length - 1;
  assert.ok(total(few, NATURE_MODELS) <= 100 + 10 * others && total(few, HOUSES) <= 80 + 5 * others);
  assert.deepEqual(run(dna(9)), run(dna(9)));
  assert.equal(buildTerrain({ ...dna(5), type: 'gas_giant' }, defs), null);
});

test('Häuser und Naturmodelle sind gültig, jedes Volk baut eigene Wohnhäuser', () => {
  for (const kind of HOUSES) assert.equal(new Set(styles.map((s) => houseModel(kind, s).pos.map((v) => v.toFixed(3)).join())).size, 6, kind);
  for (const k of [...HOUSES.map((h) => houseModel(h, styles[0])), ...NATURE_MODELS.map((m) => natureModel(m, {}))]) {
    assert.ok(k.triangles > 5 && k.triangles < 200 && k.pos.every(Number.isFinite) && k.col.every((c) => c >= 0 && c <= 1));
  }
});
