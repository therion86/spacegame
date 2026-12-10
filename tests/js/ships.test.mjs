import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shipArt } from '../../public/js/ui/shipArt.js';
import { deliveredAt } from '../../public/js/core/ships.js';

test('Schiffssilhouetten: alle Formen, Farbe wird validiert', () => {
  for (const shape of ['probe', 'scout', 'freighter', 'constructor', 'colony', 'unbekannt']) {
    const svg = shipArt({ shape }, '#4f9ee8');
    assert.ok(svg.startsWith('<svg'), shape);
    assert.ok(svg.includes('#4f9ee8'), shape);
  }
  const evil = shipArt({ shape: 'scout' }, '"/><script>alert(1)</script>');
  assert.ok(!evil.includes('<script'));
  assert.ok(evil.includes('#d9b45a'));
});

test('Werftauftrag: fertige Schiffe wie auf dem Server', () => {
  const o = { start_at: 1000, unit_ms: 100, quantity: 3, delivered: 0 };
  assert.equal(deliveredAt(o, 900), 0);
  assert.equal(deliveredAt(o, 1099), 0);
  assert.equal(deliveredAt(o, 1100), 1);
  assert.equal(deliveredAt(o, 1250), 2);
  assert.equal(deliveredAt(o, 99_999), 3);
  assert.equal(deliveredAt({ ...o, delivered: 2 }, 1150), 2, 'nie weniger als der Server bereits gemeldet hat');
});
