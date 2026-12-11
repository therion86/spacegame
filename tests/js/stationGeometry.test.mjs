import { test } from 'node:test';
import assert from 'node:assert/strict';
import { identity, rotations, place, aabb, overlaps, toEuler, fromEuler, pointWorld } from '../../public/js/core/stationGeometry.js';

// Gemeinsame Prüfwerte mit tests/Unit/StationGeometryTest.php – Server und Client müssen identisch rechnen.

test('24 Drehungen in derselben Reihenfolge wie der Server', () => {
  const r = rotations();
  assert.equal(r.length, 24);
  assert.deepEqual(r[0], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]);
  assert.deepEqual(r[23], identity());
  for (const m of r) assert.deepEqual(fromEuler(toEuler(m)), m);
});

test('gemeinsame Platzierungsfixtur', () => {
  const p = place(identity(), [0, 0, 0], { pos: [0, 3, 0], normal: [0, 1, 0] }, { pos: [0, 0, -2], normal: [0, 0, -1] }, 1);
  assert.deepEqual(p.r, [[0, -1, 0], [0, 0, 1], [-1, 0, 0]]);
  assert.deepEqual(p.t, [0, 5, 0]);
  assert.deepEqual(toEuler(p.r), [-90, 0, 90]);
  const q = place(p.r, p.t, { pos: [1, 0, 0], normal: [1, 0, 0] }, { pos: [0, -1.5, 0], normal: [0, -1, 0] }, 3);
  assert.deepEqual(q.r, [[0, 0, -1], [1, 0, 0], [0, -1, 0]]);
  assert.deepEqual(q.t, [0, 5, -2.5]);
  assert.deepEqual(toEuler(q.r), [-90, -90, 0]);
});

test('Anschlusspunkt liegt nach dem Platzieren auf dem Elternpunkt, Normalen entgegengesetzt', () => {
  const parent = { pos: [0, 3, 0], normal: [0, 1, 0] };
  const child = { pos: [0, 0, -4], normal: [0, 0, -1] };
  for (let roll = 0; roll < 4; roll++) {
    const p = place(identity(), [0, 0, 0], parent, child, roll);
    const w = pointWorld(p.r, p.t, child);
    assert.deepEqual(w.pos, [0, 3, 0]);
    assert.deepEqual(w.normal, [0, -1, 0]);
  }
});

test('Hüllen: Berührung erlaubt, Durchdringung nicht', () => {
  const a = aabb(identity(), [0, 0, 0], [6, 6, 6]);
  const touching = aabb(identity(), [0, 0, 7], [2, 2, 8]);
  const piercing = aabb(identity(), [0, 0, 6], [2, 2, 8]);
  assert.equal(overlaps(a, touching), false);
  assert.equal(overlaps(a, piercing), true);
});
