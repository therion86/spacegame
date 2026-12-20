import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTerrain, floraFor, townsOf, townLinks, MAX_RELIEF } from '../../public/js/render/colonyTerrain.js';
import { planCity, amenityFor, DECK, LANE_POINTS } from '../../public/js/render/colonyCity.js';
import { districtSites, SITE_SCALE } from '../../public/js/render/colonyLayout.js';
import { houseModel, natureModel, civicModel, boatModel, localStyle, HOUSES, NATURE_MODELS, CIVIC_MODELS } from '../../public/js/render/colonyKit.js';
import { settlementsFor } from '../../public/js/render/settlements.js';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const defs = read('config/buildings/buildings.php').split(/\n {8}'(?=[a-z_]+' => \[\n)/).slice(1).map((b) => ({ id: b.match(/^[a-z_]+/)[0], asset: b.match(/'asset' => '(\w+)'/)[1] }));
const styles = [...read('config/species/species.php').matchAll(/'architecture' => \[(.*?)\]/g)].map(([, a]) =>
  Object.fromEntries([...a.matchAll(/'(\w+)' => (?:'([^']*)'|null)/g)].map(([, k, v]) => [k, v ?? null])));
const dna = (seed, type = 'terran', visual = {}, temperature = 290) => ({
  seed, type, temperature, visual: { sea_level: 0.02, continent_scale: 1.5, roughness: 0.5, mountain: 0.6, ice_caps: 0.1, atmosphere_strength: 0.6, noise_offset: [seed % 97, (seed * 7) % 89, (seed * 13) % 83], ...visual },
});
const total = (s, models) => models.reduce((n, m) => n + (s[m]?.count ?? 0), 0);
const HOMES = [...HOUSES, 'pod', 'spire'];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const pointsOf = (s, models) => models.flatMap((m) => { const o = s[m]; return o ? Array.from({ length: o.count }, (_, i) => o.p.slice(i * 3, i * 3 + 3)) : []; });
const plan = (d, dev, o) => planCity(d, buildTerrain(d, defs, { dev }), o);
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

test('Städte wachsen mit der Entwicklung, jede hat Häuser und Straßen; bebaute Plätze bleiben frei', () => {
  const d = dna(4242), all = districtSites(d, defs), sites = Object.values(all).slice(0, 6);
  const [a, b, c] = [0, 0.4, 1].map((dev) => total(plan(d, dev, { sites }).items, HOMES));
  assert.ok(a > 0 && b > a && c > b, `${a} ${b} ${c}`);
  const { items, roads } = plan(d, 1, { sites }), homes = pointsOf(items, HOMES);
  for (const [i, t] of settlementsFor(d).entries()) {
    assert.ok(homes.filter((p) => dist(p, t) < 0.2).length >= 5, `Stadt ${i} ohne Häuser`);
    assert.ok(roads.some((r) => dist(r.left[0], t) < 0.2), `Stadt ${i} ohne Straßen`);
  }
  for (const { p: site } of sites) {
    assert.ok(homes.every((p) => dist(p, site) > SITE_SCALE * 1.1), 'Haus auf einem Bauplatz');
    assert.ok(homes.filter((p) => dist(p, site) < SITE_SCALE * 4).length >= 3, 'Werk ohne Wohnviertel');
  }
  // Unbebaute Plätze sind Wohngebiet, bis dort gebaut wird
  const open = plan(d, 0.5, { sites: [all.colony_hq] }).items, spare = Object.values(all).slice(1).map((s) => s.p);
  assert.ok(pointsOf(open, HOMES).some((p) => spare.some((s) => dist(p, s) < SITE_SCALE)));
});

test('Straßen und Wege: gültige Punkte über dem Gelände, keine Straße führt durch ein Haus', () => {
  for (const d of [dna(4242), dna(6, 'ocean', { sea_level: 0.45 }), dna(9, 'desert', {}, 310)]) {
    const g = buildTerrain(d, defs, { dev: 0.6 }), { items, roads, lanes } = planCity(d, g, { sites: Object.values(districtSites(d, defs)) });
    const homes = pointsOf(items, HOUSES), grid = new Map(), key = (p) => p.map((x) => Math.round(x / 0.01)).join();
    homes.forEach((p) => grid.set(key(p), [...(grid.get(key(p)) || []), p]));
    assert.ok(roads.length > 10 && lanes.length > 3);
    for (const r of roads) {
      assert.equal(r.left.length, r.right.length);
      r.left.forEach((l, i) => {
        const m = l.map((x, j) => (x + r.right[i][j]) / 2), n = m.map((x) => x / Math.hypot(...m));
        assert.ok(m.every(Number.isFinite) && Math.hypot(...m) - 1 >= g.sample(n).height - 0.0001, `Straße unter der Erde: ${Math.hypot(...m) - 1 - g.sample(n).height}`);
        for (const p of grid.get(key(m)) || []) assert.ok(dist(p, m) > 0.0035, 'Straße durch ein Haus');
      });
    }
    for (const l of lanes) {
      assert.equal(l.points.length, LANE_POINTS);
      assert.ok(l.length > 0 && l.points.every((p) => p.every(Number.isFinite)));
      if (l.boat) for (const p of l.points) assert.ok(g.sample(p.map((x) => x / Math.hypot(...p))).above < 0, 'Boot an Land');
    }
  }
});

test('Wasserstädte stehen auf verbundenen Plattformen, Hauptstädte kleiner Inseln wachsen aufs Meer', () => {
  const d = dna(6, 'ocean', { sea_level: 2 }), g = buildTerrain(d, defs, { dev: 0.6 }), { items, lanes, roads } = planCity(d, g);
  assert.ok(items.deck.count > 15 && items.pod.count > 60 && items.pier.count > 10 && items.ferry.count > 0);
  assert.equal(total(items, HOUSES), 0, 'Landhäuser im Meer');
  assert.ok(lanes.some((l) => l.boat) && roads.length > items.deck.count);
  for (const p of pointsOf(items, ['pod', 'spire'])) assert.ok(Math.hypot(...p) - 1 >= DECK, 'Haus unter dem Deck');
  const decks = pointsOf(items, ['deck']);
  decks.forEach((p, i) => decks.slice(i + 1).forEach((q) => assert.ok(dist(p, q) > 0.042, 'Plattformen überlappen')));
  const island = plan(dna(6, 'ocean', { sea_level: 0.45 }), 0.35).items;
  assert.ok(island.deck.count > 3);
});

test('Landstraßen verbinden Landstädte, nicht Seestädte', () => {
  let found = 0;
  for (let seed = 1; seed < 15; seed++) {
    const d = dna(seed * 811), towns = townsOf(d, 1), links = townLinks(d, towns);
    found += links.length;
    for (const [a, b] of links) assert.ok(a !== b && !towns[b].sea);
    assert.equal(new Set(links.map(([, b]) => b)).size, links.length);
  }
  assert.ok(found > 10);
  assert.deepEqual(townLinks(dna(6, 'ocean', { sea_level: 2 }), townsOf(dna(6, 'ocean', { sea_level: 2 }), 1)), []);
});

test('Städte passen sich der Umgebung an; Höchstzahlen gelten; deterministisch', () => {
  const run = (d, o) => plan(d, 0.5, o).items;
  const hostile = run(dna(9, 'barren', { atmosphere_strength: 0, sea_level: -1, craters: 0.8 }));
  assert.ok(hostile.habitat.count > 50 && !hostile.tower && hostile.solar.count > 0);
  assert.ok(!run(dna(9)).habitat);
  assert.deepEqual(['volcanic', 'toxic', 'ice', 'desert', 'terran'].map((t) => amenityFor(dna(3, t, {}, t === 'ice' ? 210 : 290))), ['filter', 'filter', 'greenhouse', 'solar', 'park']);
  const roof = (d) => localStyle(styles[0], d).roof, wall = (d) => localStyle(styles[1], d).wall;
  assert.notEqual(roof(dna(3, 'ice', {}, 210)), styles[0].roof);
  assert.notEqual(wall(dna(3, 'desert', { colors: { mid: '#c08040' } })), styles[1].wall);
  assert.deepEqual(localStyle(styles[0], dna(3)), styles[0]);
  const few = run(dna(9), { nature: 100, townNature: 10, houses: 80, townHouses: 5 }), others = townsOf(dna(9), 0.5).length - 1;
  assert.ok(total(few, HOUSES) <= 80 + 5 * others && few.deck.count <= 8 + others);
  assert.ok(total(few, ['conifer', 'boulder', 'ice']) <= 100 + 10 * others);
  assert.deepEqual(plan(dna(9), 0.5), plan(dna(9), 0.5));
  assert.equal(buildTerrain({ ...dna(5), type: 'gas_giant' }, defs), null);
});

test('Häuser, Stadtbauten und Naturmodelle sind gültig, jedes Volk baut eigene Wohnhäuser', () => {
  for (const kind of HOUSES) assert.equal(new Set(styles.map((s) => houseModel(kind, s).pos.map((v) => v.toFixed(3)).join())).size, 6, kind);
  for (const k of [...HOUSES.map((h) => houseModel(h, styles[0])), ...styles.flatMap((s) => [boatModel(s), ...CIVIC_MODELS.map((m) => civicModel(m, s))]), ...NATURE_MODELS.map((m) => natureModel(m, {}))]) {
    assert.ok(k.triangles > 5 && k.triangles < 700 && k.pos.every(Number.isFinite) && k.col.every((c) => c >= 0 && c <= 1));
  }
});
