// Orbitalwerft: Schiffstypen, Bauaufträge (Schiffe werden einzeln fertig) und Hangar der Kolonie.
import { api, serverNow } from '../core/api.js';
import { h, toast, append, confirmDialog } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { num, duration, pct } from '../core/format.js';
import { navigate, state } from '../core/router.js';
import { icon, resourceIcon } from '../ui/icons.js';
import { shipArt } from '../ui/shipArt.js';
import { deliveredAt } from '../core/ships.js';

/** Kennwerte, die auf der Karte erscheinen (Reihenfolge), mit Einheit. */
const STAT_VIEW = [
  ['hull', (v) => num(v)], ['shield', (v) => num(v)], ['armor', (v) => num(v)], ['weapon', (v) => num(v)],
  ['speed', (v) => `${num(v)} Lj/h`], ['range', (v) => `${num(v)} Lj`], ['cargo', (v) => num(v)], ['sensor', (v) => `${num(v)} Sekt.`],
  ['evasion', (v) => pct(v)], ['crew', (v) => num(v)],
];


/** Größte Anzahl, die mit den aktuellen Vorräten sofort leistbar ist (mindestens 1 für die Eingabe). */
function maxAffordable(screen, cost, cap) {
  let n = cap;
  for (const [res, v] of Object.entries(cost)) n = Math.min(n, Math.floor(screen.stock(res) / v));
  return Math.max(1, n);
}

export async function shipyardView(screen) {
  const pad = h('div', { class: 'view view-pad shipyard-view' });
  screen.main.append(pad);
  const data = await api.shipyard(screen.colonyId);
  if (screen.view !== 'shipyard') return;
  const color = screen.world.empire.color_primary;
  const rerender = () => { if (screen.view === 'shipyard') screen.show('shipyard'); };
  const now = serverNow();

  // Beim nächsten fertigen Schiff neu laden (Hangar und Fortschritt)
  const nextDone = data.queue.map((o) => o.start_at + (deliveredAt(o, now) + 1) * o.unit_ms).filter((x) => x > now);
  if (nextDone.length) {
    const id = setTimeout(rerender, Math.max(1000, Math.min(...nextDone) - serverNow() + 800));
    screen.disposables.push({ dispose: () => clearTimeout(id) });
  }

  // ---------------- Kopf
  const hangarTotal = Object.values(data.hangar).reduce((s, v) => s + v, 0);
  const mods = Object.entries(data.modifiers).filter(([, v]) => v);
  append(pad, [
    h('div', { class: 'row between research-head' },
      h('div', {}, h('div', { class: 'h1' }, 'Orbitalwerft'),
        h('div', { class: 'dim', style: { marginTop: '4px' } }, `${screen.colony.name} · Schiffe werden einzeln fertig und warten im Hangar der Kolonie auf ihren Einsatz.`)),
      h('div', { class: 'research-stats' },
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Werftstufe'), h('div', { class: 'v mono' }, data.shipyard_level ? String(data.shipyard_level) : '–')),
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Warteschlange'), h('div', { class: 'v mono' }, `${data.queue.length} / ${data.queue_max}`)),
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Im Hangar'), h('div', { class: 'v mono' }, String(hangarTotal))))),
    mods.length ? h('div', { class: 'research-bonuses' }, h('span', { class: 'label' }, 'Aktive Boni und Mali'),
      mods.map(([k, v]) => h('span', { class: 'tag' + ((k === 'ship_cost') === (v > 0) ? ' warn' : '') }, `${t('modifiers.' + k)} ${v > 0 ? '+' : ''}${Math.round(v * 1000) / 10} %`))) : null,
  ]);

  if (!data.shipyard_level) {
    pad.append(h('div', { class: 'panel', style: { marginBottom: '14px' } }, h('div', { class: 'panel-body row between' },
      h('div', { class: 'warn row', style: { alignItems: 'flex-start' } }, h('span', { class: 'icon', html: icon('warning') }),
        'Diese Kolonie hat noch keine Orbitalwerft. Sie wird mit der Forschung „Raumfahrttechnik“ freigeschaltet und braucht die Kolonieverwaltung Stufe 3.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => navigate(`#/w/${screen.worldId}/research/${screen.colonyId}`) }, 'Forschung'),
        h('button', { class: 'btn small', onclick: () => navigate(`#/w/${screen.worldId}/buildings/${screen.colonyId}`) }, 'Gebäude')))));
  }

  // ---------------- Warteschlange und Hangar
  const queue = h('div', { class: 'research-queue' },
    data.queue.length ? data.queue.map((o, i) => {
      const done = deliveredAt(o, now);
      const active = o.start_at <= now;
      const last = i === data.queue.length - 1;
      const unitFrom = o.start_at + done * o.unit_ms;
      return h('div', { class: 'rq-item' + (active ? ' active' : '') },
        h('div', { class: 'row between' }, h('span', { class: 'rq-name' }, `${o.quantity}× ${o.name}`),
          last ? h('button', { class: 'btn small ghost', title: 'Stornieren', onclick: () => cancel(o) }, h('span', { class: 'icon', html: icon('close') })) : null),
        h('div', { class: 'bar' }, h('span', { dataset: { progressFrom: String(o.start_at), progressTo: String(o.finish_at) } })),
        h('div', { class: 'row between faint', style: { fontSize: '0.8rem' } },
          h('span', {}, active ? `${done} / ${o.quantity} fertig · nächstes in ` : 'wartend · Start in ', h('span', { class: 'mono', dataset: { until: String(active ? unitFrom + o.unit_ms : o.start_at) } }, duration((active ? unitFrom + o.unit_ms : o.start_at) - now))),
          h('span', { class: 'mono', dataset: { until: String(o.finish_at) } }, duration(o.finish_at - now))));
    }) : h('div', { class: 'faint' }, data.shipyard_level ? 'Keine laufenden Aufträge.' : 'Ohne Orbitalwerft keine Aufträge.'));

  const hangar = h('div', { class: 'hangar' },
    hangarTotal ? Object.entries(data.hangar).map(([id, n]) => h('div', { class: 'hangar-item', title: state.meta.ships?.[id]?.name || id },
      h('div', { class: 'art', html: shipArt(state.meta.ships?.[id]?.visual, color) }),
      h('div', {}, h('div', { class: 'b-name' }, state.meta.ships?.[id]?.name || id), h('div', { class: 'mono accent' }, `${num(n)}×`))))
      : h('div', { class: 'faint' }, 'Der Hangar ist leer.'));
  append(pad, [
    h('div', { class: 'label', style: { margin: '6px 0 8px' } }, 'Bauaufträge'), queue,
    h('div', { class: 'label', style: { margin: '6px 0 8px' } }, 'Hangar'), hangar,
    h('div', { class: 'label', style: { margin: '18px 0 8px' } }, 'Schiffstypen'),
  ]);

  async function cancel(o) {
    const done = deliveredAt(o, serverNow());
    if (!(await confirmDialog('Werftauftrag stornieren', `${o.quantity}× ${o.name}: ${done} fertige Schiffe bleiben im Hangar. Noch nicht begonnene Schiffe werden voll erstattet, das begonnene zu 75 %.`, 'Stornieren', true))) return;
    try {
      const r = await api.cancelShips(o.id);
      toast('Auftrag storniert', `Erstattet: ${Object.entries(r.refund).map(([k, v]) => `${state.meta.resources[k]?.name || k} ${num(v)}`).join(', ')}`, 'ok');
      await screen.refresh();
      rerender();
    } catch (e) { toast('Stornierung nicht möglich', e.message, 'error'); }
  }

  // ---------------- Schiffstypen
  const grid = h('div', { class: 'building-grid ship-grid' });
  pad.append(grid);
  const queueFull = data.queue.length >= data.queue_max;
  for (const s of data.ships) {
    const costBox = h('div', { class: 'costs' });
    const qty = h('input', { type: 'number', min: 1, max: data.max_quantity, value: 1, class: 'qty', 'aria-label': 'Anzahl' });
    const timeEl = h('span', { class: 'faint mono', style: { fontSize: '0.82rem' } });
    const btn = h('button', { class: 'btn small primary' }, 'Bauen');
    const blocked = !s.available || queueFull;
    const count = () => Math.max(1, Math.min(data.max_quantity, Math.floor(Number(qty.value) || 1)));
    const update = () => {
      const n = count();
      const total = Object.fromEntries(Object.entries(s.cost).map(([r, v]) => [r, v * n]));
      const els = Object.entries(total).map(([res, v]) => {
        const el = h('span', { class: 'c' + (screen.stock(res) < v ? ' short' : '') }, h('span', { class: 'icon', html: resourceIcon(res) }), num(v));
        screen._costTip(el, res, v);
        return el;
      });
      const wait = screen.affordAll(total);
      if (!blocked) {
        if (wait.ms > 0) els.push(h('span', { class: 'afford-in', dataset: { affordAt: String(serverNow() + wait.ms) } }, `leistbar in ${duration(wait.ms)}`));
        else if (wait.ms === null) els.push(h('span', { class: 'afford-in never', title: wait.reason }, 'mit aktueller Produktion nicht leistbar'));
      }
      costBox.replaceChildren(...els);
      timeEl.replaceChildren(h('span', { class: 'icon', style: { width: '14px', height: '14px' }, html: icon('clock') }), ` ${duration(s.duration_ms)}${n > 1 ? ` je Schiff · gesamt ${duration(s.duration_ms * n)}` : ''}`);
      btn.disabled = blocked || wait.ms !== 0;
      if (!blocked && wait.ms > 0) btn.setAttribute('data-wait-afford', 'true'); else btn.removeAttribute('data-wait-afford');
      btn.textContent = n > 1 ? `${n} bauen` : 'Bauen';
    };
    qty.addEventListener('input', update);
    const maxBtn = h('button', { class: 'btn small ghost', title: 'Höchste sofort leistbare Anzahl', onclick: () => { qty.value = String(maxAffordable(screen, s.cost, data.max_quantity)); update(); } }, 'max');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await api.buildShips(screen.colonyId, s.id, count());
        await screen.refresh();
        rerender();
      } catch (e) {
        const missing = e.details?.missing ? ' Fehlend: ' + Object.entries(e.details.missing).map(([k, v]) => `${state.meta.resources[k]?.name} ${num(v)}`).join(', ') : '';
        toast('Bau nicht möglich', e.message + missing, 'error', 6000);
        update();
      }
    });
    update();

    const stats = h('dl', { class: 'ship-stats' }, STAT_VIEW.filter(([k]) => s.stats[k]).map(([k, f]) => [h('dt', {}, t('shipStats.' + k)), h('dd', { class: 'mono' }, f(s.stats[k]))]));
    const weapon = s.stats.weapon_type ? h('span', { class: 'tag' }, t('weaponTypes.' + s.stats.weapon_type)) : null;
    grid.append(h('div', { class: 'bcard ship-card' + (s.available ? '' : ' locked'), 'data-ship': s.id },
      h('div', { class: 'art', html: shipArt(s.visual, color) }),
      h('div', {},
        h('div', { class: 'row between' }, h('span', { class: 'b-name' }, s.name),
          h('span', { class: 'b-level' }, s.in_hangar ? `${s.in_hangar} im Hangar${s.queued ? ` (+${s.queued})` : ''}` : (s.queued ? `+${s.queued} im Bau` : ''))),
        h('div', { class: 'row', style: { gap: '6px', marginTop: '4px' } }, h('span', { class: 'tag accent' }, t('shipRoles.' + s.role)), h('span', { class: 'tag' }, t('shipClasses.' + s.class)), weapon,
          h('span', { class: 'tag' }, `Werft ${s.shipyard_level}`)),
        h('div', { class: 'b-desc' }, s.description),
        stats,
        s.unmet.length ? h('div', { class: 'unmet' }, s.unmet.map((u) => h('div', {}, '• ' + u.message))) : costBox,
        h('div', { class: 'b-foot' }, timeEl,
          s.available ? h('div', { class: 'row', style: { gap: '6px' } }, qty, maxBtn, btn) : h('span', { class: 'tag warn' }, 'gesperrt')))));
  }
  pad.append(h('p', { class: 'faint', style: { fontSize: '0.82rem', marginTop: '14px' } },
    'Geschwindigkeit in Lichtjahren je Stunde, ein Sektor misst 40 Lichtjahre. Fertige Schiffe werden unter „Flotten“ zu Verbänden zusammengestellt und auf Missionen geschickt; Unterhalt folgt in einer späteren Phase.'));
}
