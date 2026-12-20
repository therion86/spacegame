// Gemeinsame Prüfung der Wegenetze für roads-*.test.mjs (je Datei eine Gruppe Welten, damit sie parallel laufen).
// Unabhängig vom Planer: Wege gelten als verbunden, wenn sich ihre Fahrbahnen berühren.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTerrain, townsOf } from '../../public/js/render/colonyTerrain.js';
import { planCity } from '../../public/js/render/colonyCity.js';
import { districtSites, roadTree, SITE_SCALE } from '../../public/js/render/colonyLayout.js';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const defs = read('config/buildings/buildings.php').split(/\n {8}'(?=[a-z_]+' => \[\n)/).slice(1).map((b) => ({ id: b.match(/^[a-z_]+/)[0], asset: b.match(/'asset' => '(\w+)'/)[1] }));
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
export const dna = (seed, type = 'terran', visual = {}, temperature = 290) => ({
  seed, type, temperature, visual: { sea_level: 0.02, continent_scale: 1.5, roughness: 0.5, mountain: 0.6, ice_caps: 0.1, atmosphere_strength: 0.6, noise_offset: [seed % 97, (seed * 7) % 89, (seed * 13) % 83], ...visual },
});
const TOUCH = 0.0036;   // so nah müssen sich zwei Fahrbahnmitten kommen

function network(d, dev, count) {
  const sites = Object.values(districtSites(d, defs)).slice(0, count), tree = roadTree(Object.fromEntries(sites.map((s, i) => [i, s])), sites.map((_, i) => String(i)));
  const siteRoads = Object.entries(tree).filter(([, p]) => p).map(([i, p]) => [sites[i].p, sites[p].p]);
  const { roads } = planCity(d, buildTerrain(d, defs, { dev }), { sites, siteRoads });
  const straight = ([a, b]) => Array.from({ length: 41 }, (_, i) => { const q = a.map((x, j) => x + (b[j] - x) * i / 40); return q.map((x) => x / Math.hypot(...q)); });
  const ways = [...roads.map((r) => ({ ...r, pts: r.path })), ...siteRoads.map((r) => ({ pts: straight(r), fixed: true }))];
  const C = 0.005, cells = new Map(), key = (p) => p.map((x) => Math.floor(x / C));
  ways.forEach((w, i) => w.pts.forEach((p, k) => {
    const prev = w.pts[k - 1];
    for (const f of prev ? [0.34, 0.67, 1] : [1]) {
      const q = prev ? p.map((x, j) => prev[j] + (x - prev[j]) * f) : p, c = key(q).join();
      if (!cells.has(c)) cells.set(c, []);
      cells.get(c).push([i, q]);
    }
  }));
  const touching = (p) => {
    const out = new Set(), [x, y, z] = key(p);
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) for (const [i, q] of cells.get([x + a, y + b, z + c].join()) || []) if (dist(p, q) < TOUCH) out.add(i);
    return out;
  };
  const parent = ways.map((_, i) => i), root = (x) => (parent[x] === x ? x : (parent[x] = root(parent[x])));
  const onPad = (p) => sites.some((s) => dist(p, s.p) < SITE_SCALE);
  const pads = ways.findIndex((w) => w.fixed), open = [];
  ways.forEach((w, i) => {
    for (const p of w.pts) {
      for (const o of touching(p)) parent[root(o)] = root(i);
      if (pads >= 0 && onPad(p)) parent[root(i)] = root(pads);          // Werksplätze verbinden ihre Straßen
    }
    if (w.disc || w.fixed || dist(w.pts[0], w.pts[w.pts.length - 1]) < 0.001) return;   // Wendeplätze und Ringstraßen haben kein Ende
    for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) if (!onPad(p) && [...touching(p)].every((o) => o === i)) open.push(p);
  });
  const groups = townsOf(d, dev).map((t) => new Set(ways.map((w, i) => (w.pts.some((p) => dist(p, t.p) < 0.1) ? root(i) : null)).filter((x) => x !== null)).size);
  return { open, groups };
}

/** Prüft jede Welt in drei Entwicklungsstufen mit wachsender Zahl bebauter Plätze. */
export function checkWorlds(worlds) {
  for (const d of worlds) for (const [dev, count] of [[0.05, 5], [0.35, 7], [0.8, 16]]) {
    const n = network(d, dev, count), where = `${d.type} ${d.seed} Stufe ${dev}`;
    assert.deepEqual(n.groups, n.groups.map(() => 1), `${where}: Netz einer Stadt zerfällt`);
    assert.equal(n.open.length, 0, `${where}: ${n.open.length} Straßen enden im Leeren`);
  }
}
