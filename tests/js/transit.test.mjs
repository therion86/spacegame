import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANSITS, transitStyle, stageOf, hoverOf, meshData, addTransit } from '../../public/js/render/colonyTransit.js';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const styles = [...read('config/species/species.php').matchAll(/'architecture' => \[(.*?)\]/g)].map(([, a]) => ({
  ...Object.fromEntries([...a.matchAll(/'(\w+)' => (?:'([^']*)'|null)/g)].map(([, k, v]) => [k, v ?? null])),
  transit_from: Number(a.match(/'transit_from' => (\d+)/)[1]),
}));

test('Verkehrssysteme: PHP und JavaScript kennen dieselben, jedes Volk hat ein eigenes', () => {
  const php = read('src/Species/Architecture.php').match(/const TRANSITS = \[(.*?)\]/)[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(php, TRANSITS);
  assert.equal(new Set(styles.map((s) => s.transit)).size, styles.length);
  for (const s of styles) assert.ok(TRANSITS.includes(s.transit) && s.transit_from >= 1 && s.transit_from <= 8, s.transit);
});

test('Menschenähnliche Völker fahren zuerst auf Straßen und wechseln mit der Entwicklung', () => {
  assert.deepEqual([0, 0.14, 0.15, 0.5, 1].map(stageOf), [1, 1, 2, 4, 8]);
  for (const s of styles) {
    const early = transitStyle(s, 1), late = transitStyle(s, 8);
    assert.equal(late.transit, s.transit);
    assert.equal(early.transit, s.transit_from > 1 ? 'road' : s.transit);
    if (s.transit_from > 1) {
      assert.equal(early.vehicle, 'rover');
      assert.equal(transitStyle(s, s.transit_from - 1).transit, 'road');
      assert.equal(transitStyle(s, s.transit_from).vehicle, s.vehicle);
      assert.equal(early.wall, s.wall, 'eigene Farben bleiben');
    }
  }
  assert.ok(hoverOf({ transit: 'arc' }) > hoverOf({ transit: 'road' }));
});

test('Jedes Querprofil erzeugt gültige Dreiecke über dem Weg, Wendeplätze inklusive', () => {
  const at = (x, w) => { const p = [x, 1, w], l = Math.hypot(...p); return p.map((v) => v / l * 1.001); };
  const way = { left: [0, 1, 2, 3].map((i) => at(i * 0.004, 0.0015)), right: [0, 1, 2, 3].map((i) => at(i * 0.004, -0.0015)), lit: true };
  const counts = [];
  for (const transit of TRANSITS) for (const disc of [false, true]) {
    const out = addTransit(meshData(), { ...way, disc }, { ...styles[0], transit });
    const n = out.position.length / 3;
    assert.ok(n > 0 && n % 3 === 0, transit);
    assert.equal(out.aCol.length, n * 3); assert.equal(out.aGlow.length, n * 2); assert.equal(out.normal.length, n * 3);
    for (let i = 0; i < n; i++) assert.ok(Math.hypot(out.position[i * 3], out.position[i * 3 + 1], out.position[i * 3 + 2]) > 1.001 * (1 - 0.0006), `${transit} reicht tiefer als seine Fundamente`);
    assert.ok(out.aCol.every((c) => c >= 0 && c <= 1));
    if (!disc) counts.push(n);
  }
  assert.equal(new Set(counts).size, TRANSITS.length, 'zwei Systeme mit gleichem Profil');
});
