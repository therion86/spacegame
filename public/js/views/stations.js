// Raumstationen (Phase 3): Übersicht mit Vorschaubildern und 3D-Stationseditor.
// Der Client zeigt nur Vorschauen; Platzierung, Kosten und Energie prüft der Server (docs/STATION_EDITOR.md).
import * as THREE from 'three';
import { api, serverNow } from '../core/api.js';
import { h, toast, confirmDialog } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { num, dec, duration, dateTime } from '../core/format.js';
import { navigate, state } from '../core/router.js';
import { resourceIcon } from '../ui/icons.js';
import { place, aabb, overlaps, fromEuler, toEuler } from '../core/stationGeometry.js';
import { buildStationGroup, ghostModule, stationRadius, disposeGroup, addLights, stationThumbnail } from '../render/station.js';

const resName = (id) => state.meta.resources?.[id]?.name || id;
const amounts = (obj) => Object.entries(obj || {}).filter(([, v]) => v > 0)
  .map(([k, v]) => h('span', { class: 'c', title: resName(k) }, h('span', { class: 'icon', html: resourceIcon(k) }), num(v)));
const STAT_LABEL = { storage: 'Lager', docking: 'Andockplätze', defense: 'Verteidigung', shield: 'Schild', sensor: 'Sensorreichweite' };
const ORDER_LABEL = { build: 'Bau', upgrade: 'Ausbau', tier: 'Ausbaustufe', core: 'Stationskern' };

function energyText(e) {
  return `${dec(e.supply)} / ${dec(e.demand)}`;
}

function statList(stats) {
  return h('dl', { class: 'station-stats' },
    h('dt', {}, 'Energie (Erzeugung / Bedarf)'), h('dd', { class: 'mono' + (stats.energy.balance < 0 ? ' warn' : '') }, energyText(stats.energy)),
    h('dt', {}, 'Modulplätze'), h('dd', { class: 'mono' }, `${stats.slots.used} / ${stats.slots.max}`),
    h('dt', {}, 'Struktur'), h('dd', { class: 'mono' }, num(stats.structure)),
    Object.entries(STAT_LABEL).flatMap(([k, label]) => (stats[k] ? [h('dt', {}, label), h('dd', { class: 'mono' }, num(stats[k]))] : [])),
    Object.keys(stats.production || {}).length ? [h('dt', {}, 'Förderung je Stunde'), h('dd', { class: 'costs' }, amounts(stats.production))] : null);
}

// ================================================================== Übersicht

export async function stationsView(screen) {
  const pad = h('div', { class: 'view view-pad stations-view' });
  screen.main.append(pad);
  const data = await api.stations(screen.worldId);
  if (screen.view !== 'stations') return;
  pad.append(h('div', { class: 'row between research-head' },
    h('div', {}, h('div', { class: 'h1' }, 'Raumstationen'),
      h('div', { class: 'dim', style: { marginTop: '4px' } }, 'Orbitale Stützpunkte aus Modulen: Energie, Lager, Förderung, Sensoren und Verteidigung.')),
    h('div', { class: 'research-stats' }, h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Stationen'), h('div', { class: 'v mono' }, String(data.stations.length))))));

  if (!data.stations.length) {
    pad.append(h('div', { class: 'panel' }, h('div', { class: 'panel-body stack' },
      h('div', { class: 'h2' }, 'Noch keine Raumstation'),
      h('ol', { class: 'dim station-steps' },
        h('li', {}, 'Forschung „Raumstationstechnik“ abschließen.'),
        h('li', {}, 'In der Orbitalwerft ein Konstruktionsschiff bauen.'),
        h('li', {}, 'Unter „Flotten“ eine Flotte mit dem Konstruktionsschiff bilden und die Mission „Stationsbau“ zu einem Himmelskörper in einem erkundeten System schicken – oder in der Systemansicht „Station errichten“ wählen.'),
        h('li', {}, 'Der Bausatz für den Kern wird beim Start aus der Kolonie bezahlt; nach der Ankunft wird der Kern montiert.')),
      h('div', { class: 'row', style: { gap: '8px' } },
        h('button', { class: 'btn', onclick: () => navigate(`#/w/${screen.worldId}/research/${screen.colonyId}`) }, 'Zur Forschung'),
        h('button', { class: 'btn', onclick: () => navigate(`#/w/${screen.worldId}/fleets/${screen.colonyId}`) }, 'Zu den Flotten')))));
    return;
  }

  const list = h('div', { class: 'station-list' });
  pad.append(list);
  for (const s of data.stations) {
    let img = null;
    try { img = h('img', { src: stationThumbnail(s, 128), alt: '', width: 128, height: 128 }); } catch { img = h('div', { class: 'faint' }, 'Keine Vorschau'); }
    const building = s.queue[0];
    list.append(h('div', { class: 'station-card panel', 'data-station': s.id },
      h('div', { class: 'panel-body row', style: { gap: '14px', alignItems: 'flex-start' } },
        h('div', { class: 'station-thumb' }, img),
        h('div', { style: { flex: 1 } },
          h('div', { class: 'row between' },
            h('div', {}, h('span', { class: 'b-name' }, s.name), ' ', h('span', { class: 'tag' }, `Stufe ${s.tier} · ${s.tier_name}`)),
            h('button', { class: 'btn small primary', 'data-action': 'open-editor', onclick: () => navigate(`#/w/${screen.worldId}/stationEditor/${screen.colonyId}/${s.id}`) }, 'Editor öffnen')),
          h('div', { class: 'dim', style: { margin: '4px 0 8px' } }, h('span', { class: 'mono' }, s.coord), ` · Orbit: ${t('planetTypes.' + s.orbit_type)} · ${s.modules.length} Module`),
          statList(s.stats),
          Object.keys(s.stocks).length ? h('div', { class: 'costs', style: { marginTop: '6px' } }, h('span', { class: 'faint' }, 'Lager:'), amounts(s.stocks)) : null,
          building ? h('div', { class: 'faint', style: { marginTop: '6px' } }, `${ORDER_LABEL[building.kind]} läuft · fertig ${dateTime(building.finish_at)}`, s.queue.length > 1 ? ` · ${s.queue.length - 1} weitere` : '') : null))));
  }
}

// ================================================================== Editor

export async function stationEditorView(screen, params = []) {
  let stationId = Number(params[1]) || state.stationId || null;
  if (!stationId) {
    const { stations } = await api.stations(screen.worldId);
    if (screen.view !== 'stationEditor') return;
    stationId = stations[0]?.id || null;
  }
  if (!stationId) {
    screen.main.append(h('div', { class: 'planned-view' }, h('div', { class: 'h2' }, 'Stationseditor'),
      h('div', {}, 'Es gibt noch keine Raumstation. '), h('button', { class: 'btn', onclick: () => navigate(`#/w/${screen.worldId}/stations/${screen.colonyId}`) }, 'Zu den Raumstationen')));
    return;
  }
  state.stationId = stationId;

  const stage = h('div', { class: 'station-stage' });
  const panel = h('div', { class: 'station-panel' });
  const hud = h('div', { class: 'map-hud' });
  const tools = h('div', { class: 'station-tools' });
  stage.append(hud, tools);
  screen.main.append(h('div', { class: 'view station-editor' }, stage, panel));

  // ---------------------------------------------------------------- Szene
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  addLights(scene);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  const orbit = { yaw: 0.8, pitch: 0.45, dist: 40, target: new THREE.Vector3() };
  let stationGroup = null;
  let markers = new THREE.Group();
  let ghost = null;
  scene.add(markers);

  const resize = () => {
    const w = stage.clientWidth || 800;
    const hh = stage.clientHeight || 600;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  const updateCamera = () => {
    const { yaw, pitch, dist, target } = orbit;
    camera.position.set(target.x + dist * Math.cos(pitch) * Math.sin(yaw), target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(target);
  };
  let running = true;
  const loop = () => {
    if (!running) return;
    updateCamera();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // Steuerung: Ziehen dreht, Mausrad zoomt, Klick wählt aus
  const el = renderer.domElement;
  let drag = null;
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch, moved: false }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    orbit.yaw = drag.yaw - dx * 0.008;
    orbit.pitch = Math.max(-1.45, Math.min(1.45, drag.pitch + dy * 0.008));
  });
  el.addEventListener('pointerup', (e) => { if (drag && !drag.moved) pick(e); drag = null; });
  el.addEventListener('pointercancel', () => { drag = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); orbit.dist = Math.max(8, Math.min(600, orbit.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });

  const onKey = (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === 'r' || e.key === 'R') rotateGhost();
    if (e.key === 'Escape') clearPlacement();
  };
  window.addEventListener('keydown', onKey);
  let reloadTimer = null;
  screen.disposables.push({
    dispose: () => {
      running = false;
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      clearTimeout(reloadTimer);
      if (stationGroup) disposeGroup(stationGroup);
      disposeGroup(markers);
      if (ghost) disposeGroup(ghost);
      renderer.dispose();
    },
  });

  // ---------------------------------------------------------------- Zustand
  let view = null;
  let selectedModule = null; // Instanz-ID
  let chosenDef = null; // Katalogeintrag zum Anbauen
  let target = null; // freier Punkt
  let roll = 0;
  let plan = null;
  let payer = 'station';
  let tab = 'build';

  async function load(first = false) {
    const res = await api.station(stationId);
    if (screen.view !== 'stationEditor') return;
    view = res.station;
    if (!view.payers.some((p) => String(p.type === 'station' ? 'station' : p.id) === String(payer))) payer = 'station';
    if (selectedModule && !view.modules.some((m) => m.id === selectedModule)) selectedModule = null;
    rebuild();
    if (first) {
      orbit.dist = Math.max(25, stationRadius(view) * 2.6);
    }
    clearTimeout(reloadTimer);
    const next = view.queue.map((q) => q.finish_at).filter((x) => x > serverNow());
    if (next.length) reloadTimer = setTimeout(() => load().catch(() => {}), Math.max(1000, Math.min(...next) - serverNow() + 1200));
    render();
  }

  function rebuild() {
    if (stationGroup) { scene.remove(stationGroup); disposeGroup(stationGroup); }
    stationGroup = buildStationGroup(view, { highlight: selectedModule });
    scene.add(stationGroup);
    scene.remove(markers);
    disposeGroup(markers);
    markers = new THREE.Group();
    if (chosenDef) {
      const geo = new THREE.SphereGeometry(0.45, 12, 8);
      for (const p of view.free_points) {
        const active = target && target.module_id === p.module_id && target.point_id === p.point_id;
        const mk = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: active ? 0xffd36b : 0x5fd0ff, transparent: true, opacity: 0.9 }));
        mk.position.set(p.pos[0], p.pos[1], p.pos[2]);
        mk.userData.point = p;
        markers.add(mk);
      }
    }
    scene.add(markers);
    updateGhost();
  }

  function pick(e) {
    const r = el.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hitPoint = ray.intersectObjects(markers.children, false)[0];
    if (hitPoint) { choosePoint(hitPoint.object.userData.point); return; }
    const hitModule = stationGroup ? ray.intersectObjects(stationGroup.children, true).find((x) => x.object.userData.hit) : null;
    if (hitModule) {
      selectedModule = hitModule.object.userData.moduleId;
      tab = 'module';
      rebuild();
      render();
    }
  }

  // ---------------------------------------------------------------- Platzierung
  function chooseModule(def) {
    chosenDef = def;
    target = null;
    plan = null;
    roll = 0;
    rebuild();
    render();
  }

  function clearPlacement() {
    chosenDef = null;
    target = null;
    plan = null;
    rebuild();
    render();
  }

  function choosePoint(p) {
    target = p;
    roll = 0;
    rebuild();
    requestPlan();
  }

  function rotateGhost() {
    if (!target) return;
    roll = (roll + 1) % 4;
    updateGhost();
    requestPlan();
  }

  /** Clientseitige Vorschau mit derselben Geometrie wie der Server (sofortige Rückmeldung). */
  function localPlacement() {
    if (!chosenDef || !target) return null;
    const cp = chosenDef.connection_points[0];
    const p = place([[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0], { pos: target.pos, normal: target.normal }, cp, roll);
    const box = aabb(p.r, p.t, chosenDef.dimensions);
    const collides = view.modules.some((m) => overlaps(box, aabb(fromEuler(m.rotation), m.position, m.dimensions)));
    return { ...p, collides };
  }

  function updateGhost() {
    if (ghost) { scene.remove(ghost); disposeGroup(ghost); ghost = null; }
    const lp = localPlacement();
    if (!lp) return;
    ghost = ghostModule(view, chosenDef, lp.t, toEuler(lp.r), !lp.collides);
    scene.add(ghost);
  }

  let planSeq = 0;
  async function requestPlan() {
    if (!chosenDef || !target) return;
    const seq = ++planSeq;
    plan = { loading: true };
    render();
    try {
      const res = await api.planModule(stationId, placementInput());
      if (seq !== planSeq) return;
      plan = res.plan;
    } catch (e) {
      if (seq !== planSeq) return;
      plan = { error: e.message, code: e.code, unmet: e.details?.unmet };
    }
    render();
  }

  const placementInput = () => ({ module_id: chosenDef.id, parent_id: target.module_id, point_id: target.point_id, roll, payer: payer === 'station' ? 'station' : Number(payer) });
  const payerValue = () => (payer === 'station' ? 'station' : Number(payer));

  async function act(fn, okTitle) {
    try {
      await fn();
      if (okTitle) toast(okTitle, '', 'ok');
      await load();
    } catch (e) {
      const missing = e.details?.missing ? ' Fehlend: ' + Object.entries(e.details.missing).map(([k, v]) => `${resName(k)} ${num(v)}`).join(', ') : '';
      toast('Nicht möglich', e.message + missing, 'error', 6000);
    }
  }

  // ---------------------------------------------------------------- Panel
  function render() {
    if (!view) return;
    hud.replaceChildren(h('div', { class: 'h2' }, view.name), h('div', { class: 'dim' }, `${view.coord} · Stufe ${view.tier} · ${view.tier_name}`));
    // replaceChildren würde null als Text „null“ einfügen – daher filtern
    tools.replaceChildren(...[
      chosenDef ? h('span', { class: 'tag accent' }, `Anbau: ${chosenDef.name}`) : null,
      chosenDef && target ? h('button', { class: 'btn small', 'data-action': 'rotate', onclick: rotateGhost, title: 'Taste R' }, `Drehen (${roll * 90}°)`) : null,
      chosenDef ? h('button', { class: 'btn small ghost', onclick: clearPlacement, title: 'Esc' }, 'Abbrechen') : null,
      h('button', { class: 'btn small ghost', onclick: () => navigate(`#/w/${screen.worldId}/stations/${screen.colonyId}`) }, 'Zur Übersicht'),
    ].filter(Boolean));

    const tabs = h('div', { class: 'tabs' }, [['build', 'Anbauen'], ['module', 'Modul'], ['station', 'Station']].map(([k, label]) =>
      h('button', { class: 'tab' + (tab === k ? ' active' : ''), onclick: () => { tab = k; render(); } }, label)));
    const payerSelect = h('select', { class: 'input', 'aria-label': 'Bezahlen aus' }, view.payers.map((p) => {
      const v = p.type === 'station' ? 'station' : String(p.id);
      return h('option', { value: v, selected: String(payer) === v }, p.type === 'station' ? 'Stationslager' : `Kolonie ${p.name}`);
    }));
    payerSelect.addEventListener('change', () => { payer = payerSelect.value; requestPlan(); render(); });
    const body = tab === 'build' ? buildTab() : (tab === 'module' ? moduleTab() : stationTab());
    panel.replaceChildren(tabs,
      h('div', { class: 'station-payer' }, h('span', { class: 'label' }, 'Bezahlen aus'), payerSelect,
        h('div', { class: 'costs' }, amounts(view.payers.find((p) => (p.type === 'station' ? 'station' : String(p.id)) === String(payer))?.stocks))),
      body, queueBlock());
  }

  function buildTab() {
    const out = [];
    if (chosenDef) out.push(placementBlock());
    const byCat = {};
    for (const d of view.catalog) (byCat[d.category] ||= []).push(d);
    for (const [cat, defs] of Object.entries(byCat)) {
      out.push(h('div', { class: 'label', style: { margin: '12px 0 6px' } }, t('stationCategories.' + cat)));
      out.push(h('div', { class: 'module-list' }, defs.map((d) => h('button', {
        class: 'module-item' + (chosenDef?.id === d.id ? ' active' : '') + (d.available ? '' : ' locked'),
        'data-module': d.id,
        title: d.available ? d.description : d.unmet.map((u) => u.message).join(' · '),
        onclick: () => (d.available ? chooseModule(d) : toast(d.name, d.unmet.map((u) => u.message).join(' · '), 'error')),
      },
      h('div', { class: 'row between' }, h('span', { class: 'b-name' }, d.name), h('span', { class: 'mono faint' }, d.energy > 0 ? `+${dec(d.energy)} E` : `${dec(d.energy)} E`)),
      h('div', { class: 'costs' }, amounts(d.cost), h('span', { class: 'faint mono' }, duration(d.duration_ms))),
      d.available ? null : h('div', { class: 'warn', style: { fontSize: '0.8rem' } }, d.unmet.map((u) => u.message).join(' · '))))));
    }
    return h('div', { class: 'station-tab' }, out);
  }

  function placementBlock() {
    if (!target) {
      // Auswahl auch ohne 3D-Klick (Tastatur, kleine Bildschirme)
      const nameOf = (id) => view.modules.find((m) => m.id === id)?.name || `Modul ${id}`;
      return h('div', { class: 'panel-note' }, `„${chosenDef.name}“: einen blauen Anschlusspunkt an der Station anklicken oder hier wählen.`,
        h('div', { class: 'point-list' }, view.free_points.map((p) => h('button', {
          class: 'btn small ghost', 'data-point': `${p.module_id}:${p.point_id}`, onclick: () => choosePoint(p),
        }, `${nameOf(p.module_id)} · ${p.point_id}`))));
    }
    if (!plan || plan.loading) return h('div', { class: 'panel-note faint' }, 'Prüfe Platzierung …');
    if (plan.error) {
      return h('div', { class: 'panel-note warn' }, plan.error,
        plan.unmet ? h('ul', {}, plan.unmet.map((u) => h('li', {}, u.message))) : null,
        plan.code === 'COLLISION' ? h('div', { class: 'faint' }, 'Mit „Drehen“ (Taste R) eine andere Ausrichtung probieren.') : null);
    }
    const diff = (k, fmt = num) => (plan.before[k] !== plan.after[k] ? h('div', { class: 'mono' }, `${STAT_LABEL[k] || k}: ${fmt(plan.before[k])} → ${fmt(plan.after[k])}`) : null);
    return h('div', { class: 'panel-note' },
      h('div', { class: 'b-name' }, `${plan.name} anbauen`),
      h('div', { class: 'costs' }, amounts(plan.cost)),
      h('div', { class: 'faint' }, `Bauzeit ${duration(plan.duration_ms)} · fertig ${dateTime(plan.finish_at)}`),
      h('div', { class: 'mono' }, `Energie: ${energyText(plan.before.energy)} → ${energyText(plan.after.energy)}`),
      h('div', { class: 'mono' }, `Modulplätze: ${plan.before.slots.used} → ${plan.after.slots.used} / ${plan.after.slots.max}`),
      Object.keys(STAT_LABEL).map((k) => diff(k)),
      plan.warnings.map((w) => h('div', { class: 'warn' }, w)),
      Object.keys(plan.missing).length ? h('div', { class: 'warn' }, 'Fehlt: ', Object.entries(plan.missing).map(([k, v]) => `${resName(k)} ${num(v)}`).join(', ')) : null,
      h('button', {
        class: 'btn primary', 'data-action': 'build-module', disabled: !plan.can_build,
        onclick: () => act(async () => { await api.buildModule(stationId, placementInput()); target = null; plan = null; }, 'Bauauftrag erteilt'),
      }, 'Bauen'));
  }

  function moduleTab() {
    const m = view.modules.find((x) => x.id === selectedModule);
    if (!m) return h('div', { class: 'station-tab faint' }, 'Ein Modul in der 3D-Ansicht anklicken, um es auszuwählen.');
    const isCore = m.parent_id === null;
    const canToggle = !isCore && m.status !== 'building';
    return h('div', { class: 'station-tab stack' },
      h('div', { class: 'row between' }, h('div', { class: 'h2' }, m.name), h('span', { class: 'tag' + (m.status === 'online' ? '' : ' accent') }, t('moduleStatus.' + m.status))),
      h('div', { class: 'faint' }, `${t('stationCategories.' + m.category)} · Stufe ${m.level} / ${m.max_level}`),
      h('dl', { class: 'station-stats' },
        h('dt', {}, 'Energie'), h('dd', { class: 'mono' }, `${m.energy > 0 ? '+' : ''}${dec(m.energy)}${m.next_energy !== null ? ` (nächste Stufe ${dec(m.next_energy)})` : ''}`),
        Object.entries(m.stats).flatMap(([k, v]) => [h('dt', {}, STAT_LABEL[k] || k), h('dd', { class: 'mono' }, num(v))]),
        Object.keys(m.produces).length ? [h('dt', {}, 'Förderung je Stunde'), h('dd', { class: 'costs' }, amounts(m.produces))] : null),
      m.busy ? h('div', { class: 'faint' }, `Auftrag läuft: ${ORDER_LABEL[m.busy]}`) : null,
      h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } },
        m.upgrade_cost && !m.busy && m.status !== 'building' ? h('button', { class: 'btn small primary', 'data-action': 'upgrade-module', onclick: () => act(() => api.upgradeModule(stationId, m.id, payerValue()), 'Ausbau beauftragt') }, 'Ausbauen') : null,
        canToggle ? h('button', { class: 'btn small', onclick: () => act(() => api.toggleModule(stationId, m.id, m.status === 'disabled'), m.status === 'disabled' ? 'Modul eingeschaltet' : 'Modul abgeschaltet') }, m.status === 'disabled' ? 'Einschalten' : 'Abschalten') : null,
        !isCore && !m.has_children && !m.busy && m.status !== 'building' ? h('button', {
          class: 'btn small danger',
          onclick: async () => {
            if (!(await confirmDialog('Modul abreißen', `${m.name} wird entfernt. 50 % der Baukosten aller Stufen fließen ins Stationslager.`, 'Abreißen', true))) return;
            selectedModule = null;
            act(() => api.demolishModule(stationId, m.id), 'Modul abgerissen');
          },
        }, 'Abreißen') : null),
      m.upgrade_cost ? h('div', { class: 'costs' }, h('span', { class: 'faint' }, 'Ausbau:'), amounts(m.upgrade_cost)) : null,
      m.has_children ? h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, 'Abriss erst möglich, wenn keine Module mehr daran hängen.') : null);
  }

  function stationTab() {
    const next = view.next_tier;
    const nameInput = h('input', { type: 'text', maxlength: 40, value: view.name, class: 'input', 'aria-label': 'Stationsname' });
    return h('div', { class: 'station-tab stack' },
      statList(view.stats),
      Object.keys(view.stocks).length ? h('div', { class: 'costs' }, h('span', { class: 'faint' }, 'Lager:'), amounts(view.stocks)) : null,
      h('div', { class: 'label' }, 'Ausbaustufe'),
      next ? h('div', { class: 'stack' },
        h('div', {}, `Stufe ${next.tier}: ${next.name} · ${next.slots} Modulplätze`),
        h('div', { class: 'costs' }, amounts(next.cost), h('span', { class: 'faint mono' }, duration(next.duration_ms))),
        next.unmet.map((u) => h('div', { class: 'warn' }, u.message)),
        h('button', { class: 'btn small primary', disabled: next.unmet.length > 0 || next.busy, onclick: () => act(() => api.upgradeStationTier(stationId, payerValue()), 'Ausbaustufe beauftragt') }, next.busy ? 'Ausbau läuft' : 'Ausbaustufe erhöhen'))
        : h('div', { class: 'faint' }, 'Höchste Ausbaustufe erreicht.'),
      h('div', { class: 'label' }, 'Name'),
      h('div', { class: 'row', style: { gap: '6px' } }, nameInput,
        h('button', { class: 'btn small', onclick: () => act(() => api.renameStation(stationId, nameInput.value), 'Station umbenannt') }, 'Umbenennen')));
  }

  function queueBlock() {
    const q = view.queue;
    const now = serverNow();
    return h('div', { class: 'station-queue' },
      h('div', { class: 'label', style: { margin: '14px 0 6px' } }, `Bauaufträge ${q.length} / ${view.queue_max}`),
      q.length ? q.map((o, i) => {
        const m = view.modules.find((x) => x.id === o.module_instance_id);
        const last = i === q.length - 1 && o.kind !== 'core';
        return h('div', { class: 'row between queue-row' },
          h('div', {}, h('div', {}, `${ORDER_LABEL[o.kind]}${m ? `: ${m.name}` : ''}${o.kind !== 'build' && o.kind !== 'core' ? ` → ${o.target_level}` : ''}`),
            h('div', { class: 'faint mono', style: { fontSize: '0.8rem' } }, o.start_at > now ? `wartet · fertig ${dateTime(o.finish_at)}` : `noch ${duration(o.finish_at - now)}`)),
          last ? h('button', { class: 'btn small ghost', onclick: () => act(() => api.cancelStationOrder(stationId, o.id), 'Auftrag storniert') }, 'Stornieren') : null);
      }) : h('div', { class: 'faint' }, 'Keine Aufträge.'));
  }

  await load(true);
}
