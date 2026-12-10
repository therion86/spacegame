import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snoise, fbm, settlementsFor, habitatFor, devFraction, MAX_SETTLEMENTS } from '../../public/js/render/settlements.js';

const dna = (seed, extra = {}) => ({
  seed, type: 'terrestrial',
  visual: { sea_level: 0.02, continent_scale: 1.5, roughness: 0.5, ice_caps: 0.2, noise_offset: [seed % 97, (seed * 7) % 89, (seed * 13) % 83], ...extra },
});

test('Simplex-Rauschen: Wertebereich, Mittelwert nahe 0, stetig', () => {
  let sum = 0, min = 1, max = -1;
  for (let i = 0; i < 4000; i++) {
    const v = snoise(i * 0.137, i * 0.071 - 3, Math.sin(i) * 5);
    sum += v; min = Math.min(min, v); max = Math.max(max, v);
  }
  assert.ok(min >= -1.01 && max <= 1.01, `Bereich ${min}..${max}`);
  assert.ok(min < -0.5 && max > 0.5, 'Rauschen nutzt den Wertebereich');
  assert.ok(Math.abs(sum / 4000) < 0.06);
  assert.ok(Math.abs(snoise(1.2, 3.4, 5.6) - snoise(1.2001, 3.4, 5.6)) < 0.01);
  assert.equal(snoise(0.3, 0.2, 0.1), snoise(0.3, 0.2, 0.1));
});

test('Landstädte liegen auf Land, Seestädte auf Wasser, abseits der Pole, mit Abstand und steigender Gründungsschwelle', () => {
  for (const seed of [11, 4242, 98765, 31337, 777]) {
    const d = dna(seed);
    const s = settlementsFor(d);
    assert.ok(s.length >= 4 && s.length <= MAX_SETTLEMENTS, `seed ${seed}: ${s.length} Siedlungen`);
    const off = d.visual.noise_offset.map((o) => o * 0.05);
    for (let i = 0; i < s.length; i++) {
      const [x, y, z, w, kind] = s[i];
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9);
      // auch bei der höchsten Grafikstufe (7 Oktaven) noch auf der richtigen Seite der Küste
      const n = fbm(x * 1.5 + off[0], y * 1.5 + off[1], z * 1.5 + off[2], 7, 0.5);
      if (kind === 0) assert.ok(n > d.visual.sea_level, `seed ${seed}: Landstadt ${i} im Wasser (${n})`);
      else assert.ok(n < d.visual.sea_level, `seed ${seed}: Seestadt ${i} an Land (${n})`);
      assert.ok(Math.abs(y) < 0.85);
      if (i > 0) assert.ok(w > s[i - 1][3]);
      for (let j = 0; j < i; j++) assert.ok(Math.acos(x * s[j][0] + y * s[j][1] + z * s[j][2]) > 0.29);
    }
    assert.equal(s[0][3], 0, 'Hauptstadt existiert ab Stufe 1');
    assert.equal(s[0][4], 0, 'Hauptstadt liegt an Land, wenn es Land gibt');
    assert.deepEqual(settlementsFor(d), s, 'deterministisch');
  }
});

test('Gasriesen und Gürtel haben keine Siedlungen; reine Wasserwelten bauen auf dem Meer', () => {
  assert.deepEqual(settlementsFor({ ...dna(5), type: 'gas_giant' }), []);
  assert.deepEqual(settlementsFor({ ...dna(5), type: 'asteroid_belt' }), []);
  const ocean = { ...dna(6, { sea_level: 2 }), type: 'ocean' };
  const s = settlementsFor(ocean);
  assert.equal(s.length, MAX_SETTLEMENTS);
  assert.ok(s.every((x) => x[4] === 1), 'alle Städte sind Seestädte');
  assert.equal(habitatFor(ocean).marine, 1);
});

test('Lebensraumprofil: Kuppeln, Solarparks, Eiswelt, Meer je nach Planet', () => {
  assert.equal(habitatFor({ ...dna(7), type: 'barren', visual: { ...dna(7).visual, atmosphere_strength: 0 } }).domes, 1);
  assert.equal(habitatFor({ ...dna(8), type: 'toxic' }).domes, 1);
  assert.equal(habitatFor({ ...dna(9), temperature: 288 }).domes, 0);
  assert.equal(habitatFor({ ...dna(10), type: 'desert', temperature: 320 }).arid, 1);
  assert.equal(habitatFor({ ...dna(11), type: 'ice', temperature: 200 }).iceWorld, 1);
  // Wenig Land → teilweise Seestädte, Hauptstadt trotzdem an Land
  const islands = { ...dna(12, { sea_level: 0.32 }), type: 'ocean' };
  const h = habitatFor(islands);
  assert.ok(h.landFraction < 0.35 && h.marine > 0, JSON.stringify(h));
  const s = settlementsFor(islands);
  if (s.some((x) => x[4] === 0)) assert.equal(s[0][4], 0);
  assert.ok(s.some((x) => x[4] === 1), 'mindestens eine Seestadt');
});

test('Entwicklungswert wird auf 0..1 abgebildet', () => {
  assert.equal(devFraction(0), 0);
  assert.equal(devFraction(1), 0);
  assert.equal(devFraction(8), 1);
  assert.equal(devFraction(4.5), 0.5);
  assert.equal(devFraction(12), 1);
});
