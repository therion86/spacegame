// Einfaches Internationalisierungssystem. Standardsprache: Deutsch.
import de from '../i18n/de.js';

const dictionaries = { de };
let lang = 'de';

export function setLanguage(l) { if (dictionaries[l]) lang = l; }

export function t(key, vars = {}) {
  const parts = key.split('.');
  let v = dictionaries[lang];
  for (const p of parts) v = v?.[p];
  if (typeof v !== 'string') return key;
  return v.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}
