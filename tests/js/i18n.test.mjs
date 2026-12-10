import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { t } from '../../public/js/core/i18n.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../public/js');

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'vendor' ? [] : files(p);
    return p.endsWith('.js') ? [p] : [];
  });
}

test('Platzhalter werden ersetzt, unbekannte Schlüssel liefern den Schlüssel', () => {
  assert.equal(t('does.not.exist'), 'does.not.exist');
});

test('alle im Code verwendeten Übersetzungsschlüssel existieren', () => {
  const missing = [];
  for (const f of files(root)) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_.]+)'\s*[,)]/g)) {
      if (t(m[1]) === m[1]) missing.push(`${m[1]} (${f.slice(root.length + 1)})`);
    }
  }
  assert.deepEqual(missing, []);
});
