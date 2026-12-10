import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flagSvg } from '../../public/js/ui/icons.js';

test('Flaggenfarben werden validiert (kein SVG-/HTML-Einschleusen)', () => {
  const svg = flagSvg({ symbol: 'star', pattern: 'solid' }, '"/><script>alert(1)</script>', '#ffffff');
  assert.ok(!svg.includes('<script'));
  assert.ok(svg.includes('#3a5f8a'));
});

test('unbekanntes Muster/Symbol fällt auf Standard zurück', () => {
  const svg = flagSvg({ symbol: 'nope', pattern: 'nope' }, '#112233', '#445566');
  assert.ok(svg.startsWith('<svg'));
});
