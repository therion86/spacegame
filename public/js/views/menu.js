// Hauptmenü: Spielstände, Neues Spiel, Import.
import { api } from '../core/api.js';
import { h, toast, confirmDialog } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { dateTime } from '../core/format.js';
import { PlanetView } from '../render/planet.js';
import { navigate, state } from '../core/router.js';
import { icon } from '../ui/icons.js';

// Eigene Schauwelt für das Menü (statische DNA im selben Format wie der Server sie liefert).
const SHOWCASE = {
  seed: 1, type: 'terran', temperature: 288, axial_tilt: 18, rotation_hours: 26,
  ring: { inner: 1.45, outer: 2.2, color: '#b8a892', opacity: 0.45, tilt: 0.1, bands: 7 },
  visual: {
    noise_offset: [12.3, -40.1, 7.7], continent_scale: 1.35, roughness: 0.54, mountain: 0.7, sea_level: 0.02,
    ice_caps: 0.12, cloud_coverage: 0.55, cloud_scale: 2.6, atmosphere_strength: 0.62,
    colors: { deep: '#0b2147', shallow: '#1f5f8a', low: '#2f5a2e', mid: '#6b6a3e', high: '#7a6146', peak: '#eef2f6' },
    atmosphere_color: '#7fb4ff', cloud_color: '#ffffff', star_tint: '#fff4e6',
  },
};

export async function renderMenu(root) {
  const { worlds } = await api.worlds();
  const stage = h('div', { class: 'menu-stage' });
  const list = h('div', { class: 'save-list' });
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' } });

  const latest = worlds.find((w) => w.status === 'active');
  const page = h('div', { class: 'menu' },
    h('div', { class: 'menu-side' },
      h('div', {}, h('div', { class: 'logo' }, 'AETERNIS'), h('div', { class: 'logo-sub' }, 'Beyond the Stars')),
      h('div', { class: 'menu-actions' },
        latest ? h('button', { class: 'btn primary', onclick: () => navigate(`#/w/${latest.id}/overview`) }, h('span', { class: 'icon', html: icon('overview') }), `${t('menu.continue')} – ${latest.empire_name}`) : null,
        h('button', { class: 'btn', onclick: () => navigate('#/new') }, h('span', { class: 'icon', html: icon('plus') }), t('menu.newGame')),
        h('button', { class: 'btn', onclick: () => fileInput.click() }, h('span', { class: 'icon', html: icon('universe') }), t('menu.import')),
        fileInput),
      h('div', { class: 'stack' }, h('div', { class: 'label' }, t('menu.saves')), list),
      h('div', { class: 'faint', style: { marginTop: 'auto', fontSize: '0.78rem' } },
        `Version ${state.meta.version} · Benutzer: ${state.session.user?.username || '–'} · Spielzeit läuft serverseitig weiter, auch bei geschlossenem Browser.`)),
    stage);
  root.append(page);

  const renderList = (items) => {
    list.replaceChildren();
    if (!items.length) list.append(h('div', { class: 'empty' }, t('menu.noSaves')));
    for (const w of items) {
      const sp = state.meta.species[w.species_id];
      list.append(h('div', { class: 'save-item', onclick: () => navigate(w.status === 'setup' ? `#/setup/${w.id}` : `#/w/${w.id}/overview`) },
        h('div', { class: 'swatch', style: { background: w.color || '#456' } }),
        h('div', {},
          h('div', { class: 'title' }, w.name),
          h('div', { class: 'meta' }, `${w.empire_name || '–'} · ${sp?.short || ''} · ${w.status === 'setup' ? t('menu.setupPending') : w.colonies + ' Kolonie(n)'} · ${w.speed}x`),
          h('div', { class: 'meta faint' }, `Seed ${w.seed} · zuletzt ${w.last_played_at ? dateTime(Date.parse(w.last_played_at)) : '–'}`)),
        h('button', {
          class: 'btn small ghost', title: t('menu.delete'), onclick: async (e) => {
            e.stopPropagation();
            if (!(await confirmDialog('Spielstand löschen', `„${w.name}“ wird endgültig gelöscht. Dies ist der einzige Weg, auf dem ein Heimatplanet entfernt werden kann.`, 'Endgültig löschen', true))) return;
            await api.deleteWorld(w.id);
            toast('Spielstand gelöscht', w.name, 'ok');
            renderList((await api.worlds()).worlds);
          },
        }, h('span', { class: 'icon', html: icon('close') }))));
    }
  };
  renderList(worlds);

  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const r = await api.importWorld(data);
      toast('Spielstand importiert', '', 'ok');
      navigate(`#/w/${r.world_id}/overview`);
    } catch (e) {
      toast('Import fehlgeschlagen', e.message, 'error', 7000);
    }
    fileInput.value = '';
  });

  const view = new PlanetView(stage, { interactive: true, fill: 0.78, offsetX: -0.2 });
  view.setPlanet(SHOWCASE, { development: 4.6, spin: 'fast' });
  view.start();
  stage.append(h('div', { class: 'caption' }, 'Prozedural gerenderte Welt · ziehen zum Drehen'));
  return { dispose: () => view.dispose() };
}
