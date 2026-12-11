// Flotten: Verbände aus dem Hangar bilden, verwalten und auf Missionen schicken (Phase 2).
import { api, serverNow } from '../core/api.js';
import { h, toast, append, confirmDialog } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { num, dec, duration, dateTime } from '../core/format.js';
import { navigate, state } from '../core/router.js';
import { icon, resourceIcon } from '../ui/icons.js';
import { shipArt } from '../ui/shipArt.js';

const shipName = (id) => state.meta.ships?.[id]?.name || id;
const resName = (id) => state.meta.resources?.[id]?.name || id;
const amounts = (obj) => Object.entries(obj || {}).filter(([, v]) => v > 0)
  .map(([k, v]) => h('span', { class: 'c' }, h('span', { class: 'icon', html: resourceIcon(k) }), num(v)));

/** Ziel, das eine andere Ansicht (System, Sektor) vorgeschlagen hat. */
export function proposeFleetTarget(worldId, coord, mission) {
  state.fleetTarget = { coord, mission };
  navigate(`#/w/${worldId}/fleets`);
}

/** Kurzbeschreibung des Ergebnisses einer abgeschlossenen Mission. */
function resultText(m) {
  const r = m.result || {};
  if (m.mission === 'explore' && r.name) return `${r.name}: ${r.bodies} Himmelskörper, ${r.new_systems} Nachbarsysteme erfasst`;
  if (m.mission === 'transport') return r.delivered === false ? 'Keine eigene Kolonie am Ziel – Fracht zurückgebracht' : 'Fracht abgeliefert';
  if (m.mission === 'colonize') return r.colonized ? `Kolonie ${r.name || ''} gegründet` : `Fehlgeschlagen: ${r.message || r.reason || 'Ziel nicht verfügbar'}`;
  if (m.mission === 'station') return 'Im Orbit stationiert';
  if (m.mission === 'construct') return r.constructed ? `Station ${r.name || ''} gegründet` : `Fehlgeschlagen: ${r.message || r.reason || 'Bauplatz nicht verfügbar'} – Bausatz zurückgebracht`;
  return '';
}

export async function fleetsView(screen) {
  const pad = h('div', { class: 'view view-pad fleets-view' });
  screen.main.append(pad);
  const data = await api.fleets(screen.worldId);
  if (screen.view !== 'fleets') return;
  const color = screen.world.empire.color_primary;
  const rerender = () => { if (screen.view === 'fleets') screen.show('fleets'); };
  const now = serverNow();

  // Bei der nächsten Ankunft oder Rückkehr neu laden
  const next = data.fleets.map((f) => f.mission).filter(Boolean)
    .map((m) => (m.state === 'outbound' ? m.arrive_at : m.return_at)).filter((x) => x && x > now);
  if (next.length) {
    const id = setTimeout(async () => { await screen.refresh(); rerender(); }, Math.max(1000, Math.min(...next) - serverNow() + 1200));
    screen.disposables.push({ dispose: () => clearTimeout(id) });
  }

  const inHangar = data.hangars.reduce((s, c) => s + Object.values(c.ships).reduce((a, b) => a + b, 0), 0);
  const inFlight = data.fleets.filter((f) => f.status === 'in_flight').length;
  append(pad, [
    h('div', { class: 'row between research-head' },
      h('div', {}, h('div', { class: 'h1' }, 'Flotten'),
        h('div', { class: 'dim', style: { marginTop: '4px' } }, 'Schiffe aus dem Hangar zu Flotten zusammenstellen und auf Erkundung, Transport, Stationierung oder Kolonisierung schicken.')),
      h('div', { class: 'research-stats' },
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Flotten'), h('div', { class: 'v mono' }, String(data.fleets.length))),
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Unterwegs'), h('div', { class: 'v mono' }, String(inFlight))),
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Im Hangar'), h('div', { class: 'v mono' }, String(inHangar))))),
  ]);

  // Vorschlag aus System- oder Sektoransicht
  // Bleibt bestehen, bis eine Mission startet oder der Vorschlag verworfen wird (z. B. erst Flotte bilden)
  const proposal = state.fleetTarget || null;
  if (proposal) {
    pad.append(h('div', { class: 'panel', style: { marginBottom: '14px' } }, h('div', { class: 'panel-body row between' },
      h('div', {}, `Ziel vorgemerkt: `, h('span', { class: 'mono accent' }, proposal.coord), ` · ${t('missions.' + proposal.mission)}`),
      h('div', { class: 'row', style: { gap: '8px' } },
        h('span', { class: 'faint' }, 'Wähle unten eine angedockte Flotte und öffne „Mission“.'),
        h('button', { class: 'btn small ghost', onclick: () => { state.fleetTarget = null; rerender(); } }, 'Verwerfen')))));
  }

  // ---------------- Flotten
  pad.append(h('div', { class: 'label', style: { margin: '6px 0 8px' } }, 'Eigene Flotten'));
  const list = h('div', { class: 'fleet-list' });
  pad.append(list);
  if (!data.fleets.length) list.append(h('div', { class: 'faint fleet-empty' }, 'Noch keine Flotten. Stelle unten aus den Schiffen im Hangar eine Flotte zusammen.'));
  for (const f of data.fleets) list.append(fleetCard(f));

  function fleetCard(f) {
    const m = f.mission;
    const docked = f.status === 'docked';
    const partners = docked ? data.fleets.filter((o) => o.id !== f.id && o.status === 'docked' && o.location === f.location) : [];
    const where = docked
      ? h('span', {}, 'angedockt bei ', h('span', { class: 'mono' }, f.location), f.colony_name ? ` (${f.colony_name})` : ' (ohne Kolonie)')
      : h('span', {}, `${t('missions.' + m.mission)} · `, m.state === 'outbound' ? 'Hinflug nach ' : 'Rückflug nach ', h('span', { class: 'mono' }, m.state === 'outbound' ? m.target : m.origin));
    let progress = null;
    if (m) {
      const from = m.state === 'outbound' ? m.depart_at : m.arrive_at;
      const to = m.state === 'outbound' ? m.arrive_at : m.return_at;
      progress = h('div', { class: 'fleet-progress' },
        h('div', { class: 'bar' }, h('span', { dataset: { progressFrom: String(from), progressTo: String(to) } })),
        h('div', { class: 'row between faint', style: { fontSize: '0.8rem' } },
          h('span', {}, m.state === 'outbound' ? 'Ankunft ' : 'Rückkehr ', dateTime(to)),
          h('span', { class: 'mono', dataset: { until: String(to) } }, duration(to - serverNow()))));
    }
    const actions = [];
    if (docked) {
      actions.push(h('button', { class: 'btn small primary', 'data-action': 'mission', onclick: () => missionDialog(f) }, 'Mission'));
      if (f.ships > 1) actions.push(h('button', { class: 'btn small', onclick: () => splitDialog(f) }, 'Teilen'));
      if (partners.length) actions.push(h('button', { class: 'btn small', onclick: () => mergeDialog(f, partners) }, 'Vereinen'));
      if (f.colony_id) actions.push(h('button', { class: 'btn small ghost', onclick: () => dissolve(f) }, 'Auflösen'));
    } else if (m.state === 'outbound') {
      actions.push(h('button', { class: 'btn small', onclick: () => recall(f) }, 'Zurückrufen'));
    }
    actions.push(h('button', { class: 'btn small ghost', onclick: () => renameDialog(f) }, 'Umbenennen'));

    return h('div', { class: 'fleet-card panel' + (docked ? '' : ' in-flight'), 'data-fleet': f.id },
      h('div', { class: 'panel-body' },
        h('div', { class: 'row between' },
          h('div', {}, h('span', { class: 'b-name' }, f.name), ' ', h('span', { class: 'tag' + (docked ? '' : ' accent') }, docked ? 'angedockt' : 'unterwegs')),
          h('div', { class: 'row', style: { gap: '6px' } }, actions)),
        h('div', { class: 'dim', style: { margin: '4px 0 8px' } }, where),
        progress,
        h('div', { class: 'fleet-units' }, f.units.map((u) => h('div', { class: 'hangar-item', title: u.name },
          h('div', { class: 'art', html: shipArt(state.meta.ships?.[u.ship_id]?.visual, color) }),
          h('div', {}, h('div', { class: 'b-name' }, u.name), h('div', { class: 'mono accent' }, `${num(u.count)}×`))))),
        h('div', { class: 'fleet-stats faint' },
          h('span', {}, `Tempo ${dec(f.speed)} Lj/h`), h('span', {}, `Reichweite ${num(f.range)} Lj`),
          h('span', {}, `Frachtraum ${num(f.cargo_volume)} / ${num(f.capacity)}`), h('span', {}, `Treibstoff ${dec(f.fuel_per_ly, 2)} je Lj`)),
        Object.keys(f.cargo).length ? h('div', { class: 'costs', style: { marginTop: '6px' } }, h('span', { class: 'faint' }, 'Fracht:'), amounts(f.cargo)) : null));
  }

  /** Vorschlag für einen noch unbenutzten Flottennamen (Flotte X, Flotte X 2, …). */
  function freeName(base) {
    const used = new Set(data.fleets.map((x) => x.name));
    for (let i = 1; ; i++) { const n = i === 1 ? base : `${base} ${i}`; if (!used.has(n)) return n.slice(0, 40); }
  }

  // ---------------- Neue Flotte aus dem Hangar
  pad.append(h('div', { class: 'label', style: { margin: '18px 0 8px' } }, 'Neue Flotte bilden'));
  const withShips = data.hangars.filter((c) => Object.keys(c.ships).length);
  if (!withShips.length) {
    pad.append(h('div', { class: 'faint' }, 'In keinem Hangar warten Schiffe. ',
      h('button', { class: 'btn small', onclick: () => navigate(`#/w/${screen.worldId}/shipyard/${screen.colonyId}`) }, 'Zur Orbitalwerft')));
  }
  for (const c of withShips) {
    const inputs = {};
    const name = h('input', { type: 'text', maxlength: 40, value: freeName(`Flotte ${c.colony_name}`), 'aria-label': 'Flottenname', class: 'input fleet-name-input' });
    const btn = h('button', { class: 'btn small primary', 'data-action': 'create-fleet' }, 'Flotte bilden');
    const rows = Object.entries(c.ships).map(([id, n]) => {
      inputs[id] = h('input', { type: 'number', min: 0, max: n, value: n, class: 'qty', 'aria-label': `Anzahl ${shipName(id)}` });
      return h('div', { class: 'hangar-item' },
        h('div', { class: 'art', html: shipArt(state.meta.ships?.[id]?.visual, color) }),
        h('div', {}, h('div', { class: 'b-name' }, shipName(id)), h('div', { class: 'row', style: { gap: '6px' } }, inputs[id], h('span', { class: 'faint mono' }, `/ ${num(n)}`))));
    });
    btn.addEventListener('click', async () => {
      const ships = Object.fromEntries(Object.entries(inputs).map(([id, el]) => [id, Math.max(0, Math.floor(Number(el.value) || 0))]).filter(([, n]) => n > 0));
      btn.disabled = true;
      try {
        await api.createFleet(c.colony_id, name.value, ships);
        toast('Flotte gebildet', name.value, 'ok');
        rerender();
      } catch (e) { toast('Flotte nicht gebildet', e.message, 'error'); btn.disabled = false; }
    });
    pad.append(h('div', { class: 'panel', style: { marginBottom: '10px' } }, h('div', { class: 'panel-body' },
      h('div', { class: 'row between' }, h('div', {}, h('span', { class: 'b-name' }, c.colony_name), ' ', h('span', { class: 'mono faint' }, c.coord)),
        h('div', { class: 'row', style: { gap: '6px' } }, name, btn)),
      h('div', { class: 'fleet-units', style: { marginTop: '8px' } }, rows))));
  }

  // ---------------- Missionsprotokoll
  pad.append(h('div', { class: 'label', style: { margin: '18px 0 8px' } }, 'Abgeschlossene Missionen'));
  if (!data.recent_missions.length) pad.append(h('div', { class: 'faint' }, 'Noch keine abgeschlossenen Missionen.'));
  else {
    const tbl = h('table', { class: 'data' }, h('tr', {}, ['Ende', 'Mission', 'Ziel', 'Strecke', 'Ergebnis'].map((x) => h('th', {}, x))));
    for (const m of data.recent_missions) {
      tbl.append(h('tr', {},
        h('td', { class: 'mono' }, m.completed_at ? dateTime(m.completed_at) : '–'),
        h('td', {}, t('missions.' + m.mission)),
        h('td', { class: 'mono' }, m.target),
        h('td', { class: 'mono' }, `${dec(m.distance_ly)} Lj`),
        h('td', {}, h('span', { class: m.state === 'failed' ? 'warn' : '' }, resultText(m)))));
    }
    pad.append(h('div', { class: 'panel' }, h('div', { class: 'panel-body' }, tbl)));
  }
  pad.append(h('p', { class: 'faint', style: { fontSize: '0.82rem', marginTop: '14px' } },
    'Treibstoff ist Deuterium und wird beim Start fällig: aus der Kolonie, an der die Flotte liegt, sonst aus der Fracht. Ein Sektor misst 40 Lichtjahre; Flüge in andere Galaxien sind noch nicht möglich. Kampf und Unterhalt folgen in späteren Phasen.'));

  // ================================================================ Dialoge

  function dialog(title, body, foot) {
    const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) back.remove(); } },
      h('div', { class: 'modal panel fleet-dialog' }, h('div', { class: 'panel-head' }, title), h('div', { class: 'panel-body' }, body, foot)));
    document.body.append(back);
    screen.disposables.push({ dispose: () => back.remove() });
    return back;
  }

  function missionDialog(f) {
    const hasColonyShip = f.units.some((u) => u.role === 'colony');
    const hasConstructionShip = f.units.some((u) => u.role === 'construction');
    const missions = data.missions.filter((m) => (m !== 'colonize' || hasColonyShip) && (m !== 'construct' || hasConstructionShip));
    const pre = proposal && missions.includes(proposal.mission) ? proposal : null;
    const select = h('select', { class: 'input', 'aria-label': 'Mission' }, missions.map((m) => h('option', { value: m, selected: pre?.mission === m }, t('missions.' + m))));
    const listId = `fleet-targets-${f.id}`;
    const target = h('input', { type: 'text', list: listId, value: pre?.coord || '', placeholder: 'G-001/SEC-0000/SYS-0000/P-01', class: 'input mono', 'aria-label': 'Zielkoordinate', style: { width: '100%' } });
    const options = h('datalist', { id: listId }, data.hangars.filter((c) => c.coord !== f.location).map((c) => h('option', { value: c.coord }, c.colony_name)));
    const colonyName = h('input', { type: 'text', maxlength: 40, placeholder: 'automatisch', class: 'input', 'aria-label': 'Name der Kolonie' });
    const nameLabel = h('span', { class: 'label' }, 'Name der neuen Kolonie');
    const nameRow = h('div', { class: 'fleet-form-row' }, nameLabel, colonyName);
    const cargoInputs = {};
    const cargoRow = h('div', { class: 'fleet-form-row' }, h('span', { class: 'label' }, f.colony_id ? 'Fracht laden' : 'Fracht (nur im Orbit einer eigenen Kolonie)'),
      h('div', { class: 'fleet-cargo' }, data.transportable.map((r) => {
        cargoInputs[r] = h('input', { type: 'number', min: 0, value: 0, class: 'qty', disabled: !f.colony_id, 'aria-label': resName(r) });
        return h('label', { class: 'c', title: resName(r) }, h('span', { class: 'icon', html: resourceIcon(r) }), cargoInputs[r]);
      })));
    const preview = h('div', { class: 'fleet-plan' }, h('div', { class: 'faint' }, 'Ziel eingeben und „Vorschau“ wählen.'));
    const planBtn = h('button', { class: 'btn' }, 'Vorschau');
    const launchBtn = h('button', { class: 'btn primary', disabled: true, 'data-action': 'launch' }, 'Starten');
    const closeBtn = h('button', { class: 'btn ghost' }, 'Abbrechen');
    let planned = null;

    const input = () => {
      const mission = select.value;
      const cargo = {};
      if (mission !== 'explore') for (const [r, el] of Object.entries(cargoInputs)) { const v = Number(el.value) || 0; if (v > 0) cargo[r] = v; }
      const name = colonyName.value.trim() || undefined;
      return { mission, target: target.value.trim(), cargo, colony_name: mission === 'colonize' ? name : undefined, station_name: mission === 'construct' ? name : undefined };
    };
    const sync = () => {
      nameRow.style.display = ['colonize', 'construct'].includes(select.value) ? '' : 'none';
      nameLabel.textContent = select.value === 'construct' ? 'Name der neuen Station' : 'Name der neuen Kolonie';
      cargoRow.style.display = select.value === 'explore' ? 'none' : '';
      planned = null;
      launchBtn.disabled = true;
    };
    select.addEventListener('change', sync);
    for (const el of [target, colonyName, ...Object.values(cargoInputs)]) el.addEventListener('input', () => { planned = null; launchBtn.disabled = true; });
    sync();

    planBtn.addEventListener('click', async () => {
      const req = input();
      if (!req.target) { toast('Ziel fehlt', 'Bitte eine Zielkoordinate angeben.', 'error'); return; }
      planBtn.disabled = true;
      try {
        const { plan } = await api.planMission(f.id, req);
        planned = req;
        preview.replaceChildren(planView(plan));
        launchBtn.disabled = !plan.can_launch;
      } catch (e) {
        preview.replaceChildren(h('div', { class: 'warn' }, e.message));
      } finally { planBtn.disabled = false; }
    });
    launchBtn.addEventListener('click', async () => {
      if (!planned) return;
      launchBtn.disabled = true;
      try {
        await api.launchMission(f.id, planned);
        state.fleetTarget = null;
        back.remove();
        toast('Flotte gestartet', `${f.name}: ${t('missions.' + planned.mission)} nach ${planned.target}`, 'ok');
        await screen.refresh();
        rerender();
      } catch (e) {
        const missing = e.details?.missing ? ' Fehlend: ' + Object.entries(e.details.missing).map(([k, v]) => `${resName(k)} ${num(v)}`).join(', ') : '';
        toast('Start nicht möglich', e.message + missing, 'error', 6000);
      }
    });

    const back = dialog(`Mission für ${f.name}`, h('div', { class: 'stack' },
      h('div', { class: 'fleet-form-row' }, h('span', { class: 'label' }, 'Auftrag'), select),
      h('div', { class: 'fleet-form-row' }, h('span', { class: 'label' }, 'Ziel'), target, options),
      nameRow, cargoRow, preview),
    h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '16px' } }, closeBtn, planBtn, launchBtn));
    closeBtn.addEventListener('click', () => back.remove());
    target.focus();
  }

  function planView(p) {
    const row = (label, ...v) => [h('dt', {}, label), h('dd', {}, ...v)];
    const tgt = p.target || {};
    return h('div', {},
      h('dl', { class: 'fleet-plan-grid' },
        row('Start', h('span', { class: 'mono' }, p.origin)),
        row('Ziel', h('span', { class: 'mono' }, tgt.coord), tgt.name ? ` · ${tgt.name}` : ''),
        tgt.habitability !== undefined ? row('Bewohnbarkeit', `${num(tgt.habitability)} / 100 · ${t('planetTypes.' + tgt.type)} · ${num(tgt.fields)} Felder`) : null,
        row('Entfernung', `${dec(p.distance_ly)} Lj${p.sublight_au ? ` + ${dec(p.sublight_au)} AE Unterlicht` : ''}`),
        row('Flugzeit', duration(p.flight_ms)),
        row('Ankunft', dateTime(p.arrive_at)),
        p.return_at ? row('Rückkehr', dateTime(p.return_at)) : row('Rückkehr', 'keine – die Flotte bleibt am Ziel'),
        tgt.kit ? row('Bausatz Stationskern', amounts(tgt.kit), ' · aus der Startkolonie') : null,
        row('Treibstoff', Object.keys(p.fuel).length ? amounts(p.fuel) : 'keiner', ` · aus ${p.fuel_source === 'colony' ? 'der Kolonie' : 'der Fracht'}`),
        row('Verband', p.composition.map((c) => `${c.count}× ${c.name}`).join(', ')),
        row('Tempo / Reichweite', `${dec(p.speed)} Lj/h · ${num(p.range)} Lj`),
        row('Fracht', Object.keys(p.cargo).length ? amounts(p.cargo) : 'keine', ` · ${num(p.cargo_volume)} / ${num(p.capacity)} Frachtraum`)),
      Object.keys(p.missing).length ? h('div', { class: 'warn', style: { marginTop: '6px' } }, 'Fehlt: ', Object.entries(p.missing).map(([k, v]) => `${resName(k)} ${num(v)}`).join(', ')) : null,
      h('div', { class: 'fleet-risks' }, p.risks.map((r) => h('div', { class: 'risk ' + r.level }, r.level === 'info' ? null : h('span', { class: 'icon', html: icon('warning') }), r.text))));
  }

  function renameDialog(f) {
    const input = h('input', { type: 'text', maxlength: 40, value: f.name, class: 'input', 'aria-label': 'Neuer Name', style: { width: '100%' } });
    const ok = h('button', { class: 'btn primary' }, 'Umbenennen');
    const cancel = h('button', { class: 'btn ghost' }, 'Abbrechen');
    const back = dialog('Flotte umbenennen', input, h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '16px' } }, cancel, ok));
    cancel.addEventListener('click', () => back.remove());
    ok.addEventListener('click', async () => {
      try { await api.renameFleet(f.id, input.value); back.remove(); rerender(); } catch (e) { toast('Umbenennen nicht möglich', e.message, 'error'); }
    });
    input.focus();
  }

  function splitDialog(f) {
    const inputs = {};
    const name = h('input', { type: 'text', maxlength: 40, value: `${f.name} II`.slice(0, 40), class: 'input', 'aria-label': 'Name der neuen Flotte', style: { width: '100%' } });
    const ok = h('button', { class: 'btn primary' }, 'Abspalten');
    const cancel = h('button', { class: 'btn ghost' }, 'Abbrechen');
    const back = dialog(`${f.name} teilen`, h('div', { class: 'stack' },
      h('div', { class: 'dim' }, 'Diese Schiffe bilden eine neue Flotte am selben Ort. Die Fracht bleibt bei der bisherigen Flotte.'),
      f.units.map((u) => {
        inputs[u.ship_id] = h('input', { type: 'number', min: 0, max: u.count, value: 0, class: 'qty', 'aria-label': u.name });
        return h('div', { class: 'row between' }, h('span', {}, u.name), h('span', { class: 'row', style: { gap: '6px' } }, inputs[u.ship_id], h('span', { class: 'faint mono' }, `/ ${u.count}`)));
      }),
      h('div', { class: 'fleet-form-row' }, h('span', { class: 'label' }, 'Name der neuen Flotte'), name)),
    h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '16px' } }, cancel, ok));
    cancel.addEventListener('click', () => back.remove());
    ok.addEventListener('click', async () => {
      const ships = Object.fromEntries(Object.entries(inputs).map(([id, el]) => [id, Math.max(0, Math.floor(Number(el.value) || 0))]).filter(([, n]) => n > 0));
      try { await api.splitFleet(f.id, ships, name.value); back.remove(); rerender(); } catch (e) { toast('Teilen nicht möglich', e.message, 'error'); }
    });
  }

  function mergeDialog(f, partners) {
    const select = h('select', { class: 'input', 'aria-label': 'Flotte' }, partners.map((p) => h('option', { value: p.id }, `${p.name} (${p.ships} Schiffe)`)));
    const ok = h('button', { class: 'btn primary' }, 'Vereinen');
    const cancel = h('button', { class: 'btn ghost' }, 'Abbrechen');
    const back = dialog(`${f.name} verstärken`, h('div', { class: 'stack' },
      h('div', { class: 'dim' }, 'Die gewählte Flotte geht mit Schiffen und Fracht in dieser Flotte auf.'), select),
    h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '16px' } }, cancel, ok));
    cancel.addEventListener('click', () => back.remove());
    ok.addEventListener('click', async () => {
      try { await api.mergeFleet(f.id, Number(select.value)); back.remove(); rerender(); } catch (e) { toast('Vereinen nicht möglich', e.message, 'error'); }
    });
  }

  async function dissolve(f) {
    if (!(await confirmDialog('Flotte auflösen', `${f.name}: Die Schiffe kehren in den Hangar von ${f.colony_name} zurück, die Fracht wird eingelagert.`, 'Auflösen', true))) return;
    try { await api.dissolveFleet(f.id); await screen.refresh(); rerender(); } catch (e) { toast('Auflösen nicht möglich', e.message, 'error'); }
  }

  async function recall(f) {
    if (!(await confirmDialog('Flotte zurückrufen', `${f.name} kehrt sofort um und braucht für den Rückweg so lange wie bisher für den Hinflug. Verbrauchter Treibstoff wird nicht erstattet.`, 'Zurückrufen'))) return;
    try { await api.recallFleet(f.id); rerender(); } catch (e) { toast('Rückruf nicht möglich', e.message, 'error'); }
  }
}
