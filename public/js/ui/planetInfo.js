// Detailinformationen eines Himmelskörpers (Planet-DNA).
import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { dec, kelvinToC, num } from '../core/format.js';
import { resourceIcon } from './icons.js';

export function habitabilityBlock(hab) {
  if (!hab) return null;
  const cls = hab.score >= 70 ? 'ok' : hab.score >= 40 ? 'warn' : 'bad';
  const f = hab.factors || {};
  return h('div', { class: 'stack', style: { gap: '6px' } },
    h('div', { class: 'hab-meter' },
      h('div', { class: `bar ${cls === 'ok' ? '' : cls}` }, h('span', { style: { width: hab.score + '%' } })),
      h('strong', { class: cls }, hab.score + ' %')),
    h('div', { class: 'faint', style: { fontSize: '0.78rem' } },
      `Typ ${f.type ?? 0} · Temperatur ${f.temperature ?? 0} · Gravitation ${f.gravity ?? 0} · Strahlung ${f.radiation ?? 0}`));
}

export function depositsBlock(deposits, resources) {
  const rows = Object.entries(deposits || {}).filter(([, v]) => v > 0);
  if (!rows.length) return h('div', { class: 'faint' }, 'Keine nennenswerten Vorkommen');
  return h('div', { class: 'deposit-list' }, rows.map(([res, v]) => [
    h('span', { class: 'icon', html: resourceIcon(res) }),
    h('div', {}, h('div', { style: { fontSize: '0.82rem' } }, resources?.[res]?.name || res), h('div', { class: 'bar' }, h('span', { style: { width: Math.min(100, v / 2 * 100) + '%', background: v > 1.3 ? 'var(--ok)' : v < 0.5 ? 'var(--warn)' : 'var(--accent)' } }))),
    h('span', { class: 'mono', style: { fontSize: '0.82rem' } }, dec(v * 100, 0) + ' %'),
  ]));
}

export function planetFacts(b) {
  const atm = b.atmosphere || {};
  const comp = Object.entries(atm.composition || {}).slice(0, 3).map(([k, v]) => `${k} ${dec(v, 0)} %`).join(', ');
  const giant = b.type === 'gas_giant' || b.type === 'ice_giant';
  return h('dl', { class: 'kv' },
    h('dt', {}, 'Typ'), h('dd', {}, t(`planetTypes.${b.type}`)),
    b.radius_km ? [h('dt', {}, 'Radius'), h('dd', {}, num(b.radius_km) + ' km')] : null,
    b.gravity ? [h('dt', {}, 'Gravitation'), h('dd', {}, dec(b.gravity, 2) + ' g')] : null,
    [h('dt', {}, 'Temperatur'), h('dd', {}, `${kelvinToC(b.temperature)} °C (${b.temperature} K)`)],
    !giant && atm.density !== undefined ? [h('dt', {}, 'Atmosphäre'), h('dd', {}, atm.density < 0.01 ? 'keine' : `${dec(atm.density, 2)} bar${comp ? ' · ' + comp : ''}`)] : null,
    giant ? [h('dt', {}, 'Atmosphäre'), h('dd', {}, comp)] : null,
    b.water !== undefined && !giant ? [h('dt', {}, 'Wasseranteil'), h('dd', {}, dec(b.water * 100, 0) + ' %')] : null,
    b.geology !== undefined ? [h('dt', {}, 'Geologische Aktivität'), h('dd', {}, dec(b.geology * 100, 0) + ' %')] : null,
    b.radiation !== undefined ? [h('dt', {}, 'Strahlung'), h('dd', {}, dec(b.radiation * 100, 0) + ' %')] : null,
    b.rotation_hours ? [h('dt', {}, 'Tageslänge'), h('dd', {}, dec(b.rotation_hours, 1) + ' h')] : null,
    b.axial_tilt !== undefined ? [h('dt', {}, 'Achsenneigung'), h('dd', {}, dec(b.axial_tilt, 1) + '°')] : null,
    [h('dt', {}, 'Orbit'), h('dd', {}, `${dec(b.orbit_au, 2)} AE · ${num(b.orbit_days)} Tage`)],
    b.solar_factor !== undefined ? [h('dt', {}, 'Sonneneinstrahlung'), h('dd', {}, dec(b.solar_factor * 100, 0) + ' %')] : null,
    b.fields ? [h('dt', {}, 'Gebäudefläche'), h('dd', {}, num(b.fields) + ' Felder')] : null,
    [h('dt', {}, 'Monde'), h('dd', {}, String((b.moons || []).length))],
    b.ring ? [h('dt', {}, 'Ringsystem'), h('dd', {}, 'vorhanden')] : null,
  );
}

export function speciesNotes(b, species) {
  if (!species || !b.colonizable) return [];
  const notes = [];
  const [tMin, tMax] = species.temperature_range;
  const [gMin, gMax] = species.gravity_range;
  if (b.temperature < tMin) notes.push(['warn', `Zu kalt für ${species.short} (ideal ${kelvinToC(tMin)}–${kelvinToC(tMax)} °C)`]);
  if (b.temperature > tMax) notes.push(['warn', `Zu heiß für ${species.short} (ideal ${kelvinToC(tMin)}–${kelvinToC(tMax)} °C)`]);
  if (b.gravity < gMin || b.gravity > gMax) notes.push(['warn', `Gravitation außerhalb des Komfortbereichs (${gMin}–${gMax} g)`]);
  if ((species.habitability?.[b.type] ?? 0) >= 90) notes.push(['ok', `Bevorzugter Planetentyp der ${species.short}`]);
  if ((b.deposits?.rare_earths ?? 0) > 1.2) notes.push(['ok', 'Reiche Vorkommen seltener Erden']);
  if ((b.geology ?? 0) >= 0.25) notes.push(['ok', 'Geothermie nutzbar']);
  if ((b.solar_factor ?? 1) < 0.5) notes.push(['warn', 'Schwache Sonneneinstrahlung – Solarkraft eingeschränkt']);
  return notes;
}
