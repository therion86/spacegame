import { test } from 'node:test';
import assert from 'node:assert/strict';
import { num, rate, duration, pct, kelvinToC } from '../../public/js/core/format.js';

test('num formatiert deutsch und kürzt große Zahlen', () => {
  assert.equal(num(1234.9), '1.234');
  assert.equal(num(2_500_000), '2,5 Mio');
  assert.equal(num(null), '–');
});

test('rate zeigt Vorzeichen und Einheit', () => {
  assert.equal(rate(12.34), '+12,3/h');
  assert.equal(rate(-5), '-5,0/h');
  assert.equal(rate(1500), '+1.500/h');
});

test('duration', () => {
  assert.equal(duration(0), '0 s');
  assert.equal(duration(59_001), '1 min 00 s');
  assert.equal(duration(3_600_000 + 5 * 60_000), '1 h 05 min');
  assert.equal(duration(90_000_000), '1 d 1 h 0 min');
});

test('pct und Temperatur', () => {
  assert.equal(pct(0.355, 1), '35,5 %');
  assert.equal(kelvinToC(273.15), 0);
});
