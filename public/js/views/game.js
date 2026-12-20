// Spieloberfläche: Kommandozentrale eines interstellaren Imperiums.
import { api, serverNow, ApiError } from '../core/api.js';
import { h, append, clear, toast, confirmDialog, modal, renameDialog, whenIdle } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { num, rate, duration, clockTime, dateTime, dec, kelvinToC, pct } from '../core/format.js';
import { graphics, saveGraphics } from '../core/settings.js';
import { navigate, state } from '../core/router.js';
import { icon, resourceIcon, flagSvg } from '../ui/icons.js';
import { PlanetView, planetThumbnail, buildingImage } from '../render/planet.js';
import { GalaxyMap, SectorMap } from '../render/maps.js';
import { SystemView } from '../ui/systemView.js';
import { researchView } from './research.js';
import { shipyardView } from './shipyard.js';
import { fleetsView, proposeFleetTarget } from './fleets.js';
import { stationsView, stationEditorView } from './stations.js';
import { planetFacts, depositsBlock, habitabilityBlock } from '../ui/planetInfo.js';

// Navigation gemäß Spezifikation. phase = geplante Entwicklungsphase (noch nicht implementiert).
const NAV = [
  ['command', [['overview'], ['planets'], ['resources'], ['buildings'], ['population', 4]]],
  ['military', [['research'], ['shipyard'], ['shipEditor', 5], ['fleets'], ['stations'], ['stationEditor'], ['defense', 5]]],
  ['space', [['system'], ['galaxy'], ['universe']]],
  ['economy', [['trade', 4], ['tradeRoutes', 4]]],
  ['politics', [['diplomacy', 4], ['espionage', 5], ['expeditions', 6], ['megastructures', 7]]],
  ['reports', [['combatReports', 5], ['messages'], ['statistics', 8], ['settings']]],
];
/** Name einer Entwicklungsstufe (aus config/balance/balance.php → meta.development_stages). */
const stageName = (n) => state.meta.development_stages?.[n] || '';
/** Stetiger Entwicklungswert einer Kolonie (1,0 … 8,0) für den Planetenrenderer. */
const devValue = (c) => c?.development?.value ?? c?.development_stage ?? 0;
/** Baustil eines Volkes für 3D-Städte; ohne `levels` zeigt der Planet nur Gelände und Wohnstädte. */
const cityOf = (speciesId) => ({ defs: Object.values(state.meta.buildings), architecture: state.meta.species[speciesId]?.architecture });
/** Siedlungsstil einer Spezies (z. B. 'realistic' für Terraner). */
const styleOf = (speciesId) => state.meta?.species?.[speciesId]?.settlement_style;
/** Sichtbare Infrastruktur (API-Feld `orbital`) → Optionen des Planetenrenderers. */
const orbitOpts = (o) => ({ satellites: o?.satellites ?? 0, aircraft: o?.air_traffic ?? 0 });
const TOPBAR_RES = ['metal', 'crystals', 'water', 'food', 'deuterium', 'noble_gases', 'rare_earths', 'alloys', 'microchips', 'research_points'];

export class GameScreen {
  constructor(root, worldId) {
    this.root = root;
    this.worldId = worldId;
    this.world = null;
    this.colonyId = null;
    this.colony = null;
    this.queue = [];
    this.view = 'overview';
    this.timers = [];
    this.disposables = [];
    this.unread = 0;
    this.lastNotif = 0;
    this.refreshAt = null;
  }

  async init(view, params) {
    const { world, simulation } = await api.world(this.worldId);
    if (world.status === 'setup') { navigate(`#/setup/${this.worldId}`); return; }
    this.world = world;
    const pid = Number(params?.[0]);
    this.colonyId = world.colonies.find((c) => c.id === pid)?.id || world.colonies[0]?.id;
    this._layout();
    await this.refresh();
    this._notifications();
    this.timers.push(setInterval(() => this._tick(), 1000));
    this.timers.push(setInterval(() => this._poll(), 5000));
    if (simulation?.catching_up) this._catchup(true);
    this.show(view, params);
  }

  _layout() {
    const w = this.world;
    const sp = state.meta.species[w.empire.species_id];
    document.documentElement.style.setProperty('--empire', w.empire.color_primary);
    this.resbar = h('div', { class: 'resbar' });
    this.clock = h('div', { class: 'clock' });
    this.nav = h('nav', { class: 'nav' });
    this.main = h('main', { class: 'main' });
    this.side = h('aside', { class: 'side' });
    this.strip = h('div', { class: 'strip' });
    this.catchupEl = h('div', { class: 'catchup', style: { display: 'none' } }, 'Simulation wird nachberechnet …');
    this.tip = h('div', { class: 'res-tip', role: 'tooltip' });
    this.el = h('div', { class: 'game' },
      h('header', { class: 'topbar' },
        h('div', { class: 'brand', onclick: () => navigate('#/'), title: 'Hauptmenü' }, h('span', { class: 'icon', style: { width: '26px', height: '18px' }, html: flagSvg(w.empire.flag, w.empire.color_primary, w.empire.color_secondary) }), 'AETERNIS'),
        this.resbar,
        h('div', { class: 'topright' },
          h('div', { class: 'res', title: 'Credits (imperiumsweit)' }, h('span', { class: 'icon', html: resourceIcon('credits') }), this.creditsEl = h('div', { class: 'r-val' }, num(w.empire.credits)), h('div', { class: 'r-rate zero' }, sp.short)),
          this.clock)),
      this.nav, this.main, this.side, this.strip, this.catchupEl, this.tip);
    this.root.append(this.el);
    this._renderNav();
  }

  _renderNav() {
    clear(this.nav);
    for (const [group, items] of NAV) {
      this.nav.append(h('div', { class: 'nav-group' }, t('nav.' + group)));
      for (const [key, phase] of items) {
        const active = this.view === key;
        const badge = key === 'messages' && this.unread > 0 ? h('span', { class: 'badge' }, String(this.unread)) : null;
        this.nav.append(h('div', {
          class: 'nav-item' + (active ? ' active' : '') + (phase ? ' planned' : ''),
          title: phase ? `Geplant für Entwicklungsphase ${phase}` : '',
          onclick: phase ? null : () => navigate(`#/w/${this.worldId}/${key}${this.colonyId ? '/' + this.colonyId : ''}`),
        }, h('span', { class: 'icon', html: icon(key) }), t('nav.' + key), phase ? h('span', { class: 'phase' }, `P${phase}`) : badge));
      }
    }
  }

  // ------------------------------------------------------------------ Daten

  async refresh() {
    if (!this.colonyId) return;
    const data = await api.colony(this.colonyId);
    this.colony = data.colony;
    this.queue = data.queue;
    this.fetchedAt = serverNow();
    if (data.simulation?.catching_up) this._catchup(true); else this._catchup(false);
    this._scheduleRefresh();
    this._renderTopbar();
    this._renderSide();
    this._renderStrip();
    this.onData?.();
  }

  _scheduleRefresh() {
    const next = this.queue.length ? Math.min(...this.queue.map((q) => q.finish_at)) : null;
    this.refreshAt = next ? next + 600 : null;
  }

  async _poll() {
    const visible = !document.hidden;
    const now = serverNow();
    const due = this.refreshAt && now >= this.refreshAt;
    this._pollCount = (this._pollCount || 0) + 1;
    // Adaptives Polling: sichtbar alle 15 s, im Hintergrund jede Minute, sofort bei fälligen Aufträgen
    if (due || (visible && this._pollCount % 3 === 0) || this._pollCount % 12 === 0) {
      try {
        await this.refresh();
        if (this._pollCount % 4 === 0 || due) await this._notifications();
      } catch (e) { if (e instanceof ApiError && e.status === 0) this._offline(true); }
    }
  }

  _offline(on) { this.catchupEl.textContent = on ? 'Verbindung zum Server unterbrochen …' : 'Simulation wird nachberechnet …'; this.catchupEl.style.display = on ? 'block' : 'none'; }
  _catchup(on) {
    this.catchupEl.textContent = 'Simulation wird nachberechnet …';
    this.catchupEl.style.display = on ? 'block' : 'none';
    if (on) setTimeout(() => this.refresh().catch(() => {}), 1500);
  }

  async _notifications() {
    try {
      const n = await api.notifications(this.worldId, 0);
      const newest = n.notifications[0]?.id || 0;
      if (this.lastNotif && newest > this.lastNotif) {
        n.notifications.filter((x) => x.id > this.lastNotif).slice(0, 3).forEach((x) => toast(x.title, x.body, 'ok'));
      }
      this.lastNotif = Math.max(this.lastNotif, newest);
      this.notifications = n.notifications;
      if (this.unread !== n.unread) { this.unread = n.unread; this._renderNav(); }
      this._renderSide();
      if (this.view === 'messages') this.show('messages');
    } catch { /* still */ }
  }

  /** Interpolierter Bestand zum aktuellen Zeitpunkt (nur Anzeige; der Server bleibt autoritativ). */
  stock(res) {
    const r = this.colony?.resources?.[res];
    if (!r) return 0;
    const dtH = (serverNow() - this.colony.server_time) / 3_600_000;
    let v = r.amount + r.rate_per_hour * dtH;
    if (r.cap !== null && r.rate_per_hour > 0) v = Math.min(Math.max(r.cap, r.amount), v);
    return Math.max(0, v);
  }

  /**
   * Wartezeit, bis `amount` einer Ressource vorrätig ist (bei aktueller Nettoproduktion).
   * @returns {{ms: number|null, reason?: string}} ms = null: mit der aktuellen Produktion nie
   */
  affordIn(res, amount, src = null) {
    const r = this._resState(res, src);
    if (r && r.have >= amount) return { ms: 0 };
    if (!r) return { ms: null, reason: 'auf dieser Kolonie nicht vorhanden' };
    if (r.cap !== null && amount > r.cap) return { ms: null, reason: `Lager zu klein (max. ${num(r.cap)}) – Lager ausbauen` };
    if (r.rate <= 0) return { ms: null, reason: r.rate < 0 ? 'Bestand sinkt – Verbrauch übersteigt die Produktion' : 'keine Produktion' };
    return { ms: Math.ceil(((amount - r.have) / r.rate) * 3_600_000) };
  }

  /**
   * Vorrat, Nettorate und Lagergrenze einer Ressource – aus der aktuellen Kolonie oder aus einer
   * abweichenden Quelle (z. B. imperiumsweiter Forschungspunktevorrat: {amount, rate_per_hour, at, label}).
   */
  _resState(res, src = null) {
    if (src) {
      const have = Math.max(0, src.amount + (src.rate_per_hour * (serverNow() - src.at)) / 3_600_000);
      return { have, rate: src.rate_per_hour, cap: src.cap ?? null, label: src.label };
    }
    const r = this.colony?.resources?.[res];
    return r ? { have: this.stock(res), rate: r.rate_per_hour, cap: r.cap, label: null } : null;
  }

  /**
   * Wartezeit für alle Kosten: längste Einzelwartezeit, null wenn eine Ressource nie reicht.
   * srcs: abweichende Quellen je Ressource (siehe _resState).
   */
  affordAll(cost, srcs = {}) {
    let ms = 0;
    for (const [res, v] of Object.entries(cost)) {
      const a = this.affordIn(res, v, srcs[res]);
      if (a.ms === null) return { ms: null, reason: `${state.meta.resources[res]?.name || res}: ${a.reason}` };
      ms = Math.max(ms, a.ms);
    }
    return { ms };
  }

  /** Schwebende Ressourcen-Info an einem Kostenelement (Name, Bestand, Fehlmenge, Wartezeit – live). */
  _costTip(el, res, amount, src = null) {
    const render = () => {
      const meta = state.meta.resources[res] || { name: res };
      const r = this._resState(res, src);
      const have = r?.have ?? 0;
      const a = this.affordIn(res, amount, src);
      const row = (k, v, cls = '') => h('div', { class: 'tip-row' }, h('span', { class: 'faint' }, k), h('span', { class: 'mono ' + cls }, v));
      clear(this.tip);
      append(this.tip, [
        h('div', { class: 'tip-head' }, h('span', { class: 'icon', html: resourceIcon(res) }), meta.name),
        row('Benötigt', num(amount)),
        row(r?.label || 'Vorrat', num(have) + (r?.cap != null ? ` / ${num(r.cap)}` : '')),
        have < amount ? row('Fehlt', num(amount - have), 'bad') : null,
        r ? row('Netto', rate(r.rate), r.rate < 0 ? 'bad' : '') : null,
        h('div', { class: 'tip-foot ' + (a.ms === 0 ? 'ok' : a.ms === null ? 'bad' : 'warn') },
          a.ms === 0 ? 'Genug vorhanden' : a.ms === null ? 'Nicht erreichbar: ' + a.reason : `Leistbar in ${duration(a.ms)} (${clockTime(serverNow() + a.ms)})`)]);
    };
    const place = (e) => {
      const pad = 14, w = this.tip.offsetWidth, hh = this.tip.offsetHeight;
      const x = Math.min(window.innerWidth - w - 8, e.clientX + pad), y = e.clientY + pad + hh > window.innerHeight ? e.clientY - hh - pad : e.clientY + pad;
      this.tip.style.transform = `translate(${Math.max(8, x)}px, ${y}px)`;
    };
    el.addEventListener('mouseenter', (e) => { render(); this.tip.style.display = 'block'; place(e); this._tipRender = render; });
    el.addEventListener('mousemove', place);
    el.addEventListener('mouseleave', () => { this.tip.style.display = 'none'; this._tipRender = null; });
  }

  _tick() {
    this._tipRender?.();
    for (const el of this.root.querySelectorAll('[data-afford-at]')) {
      const left = Number(el.dataset.affordAt) - serverNow();
      el.textContent = left > 0 ? `leistbar in ${duration(left)}` : 'jetzt leistbar';
      el.classList.toggle('ready', left <= 0);
      const btn = el.closest('.bcard, .tech-card')?.querySelector('button[data-wait-afford]');
      if (btn && left <= 0) { btn.disabled = false; btn.removeAttribute('data-wait-afford'); }
    }
    this.clock.replaceChildren(h('div', {}, clockTime(serverNow())), h('div', { class: 'faint' }, `Weltzeit · ${this.world.speed}x`));
    for (const el of this.resbar.querySelectorAll('[data-res]')) {
      const res = el.dataset.res;
      const r = this.colony?.resources?.[res];
      if (!r) continue;
      const v = this.stock(res);
      el.querySelector('.r-val').textContent = num(v);
      const bar = el.querySelector('.bar > span');
      if (bar && r.cap) bar.style.width = Math.min(100, (v / r.cap) * 100) + '%';
      el.classList.toggle('full', r.cap !== null && v >= r.cap * 0.999);
    }
    for (const el of this.root.querySelectorAll('[data-until]')) {
      const left = Number(el.dataset.until) - serverNow();
      el.textContent = left > 0 ? duration(left) : 'abgeschlossen';
    }
    for (const el of this.root.querySelectorAll('[data-progress-from]')) {
      const a = Number(el.dataset.progressFrom), b = Number(el.dataset.progressTo);
      el.style.width = Math.max(0, Math.min(100, ((serverNow() - a) / Math.max(1, b - a)) * 100)) + '%';
    }
  }

  _renderTopbar() {
    const c = this.colony;
    clear(this.resbar);
    const meta = state.meta.resources;
    for (const res of TOPBAR_RES) {
      const r = c.resources[res];
      if (!r) continue;
      const rv = r.rate_per_hour;
      const warn = rv < 0 && r.empty_in_ms !== null && r.empty_in_ms < 3_600_000;
      this.resbar.append(h('div', {
        class: 'res' + (warn ? ' warn' : ''), 'data-res': res,
        title: `${meta[res].name}\nBestand: ${num(r.amount)}${r.cap !== null ? ' / ' + num(r.cap) : ''}\nNetto: ${rate(rv)} (Produktion ${rate(r.gross_per_hour)}, Verbrauch ${rate(-r.consumption_per_hour)})${r.full_in_ms ? '\nVoll in ' + duration(r.full_in_ms) : ''}${r.empty_in_ms ? '\nLeer in ' + duration(r.empty_in_ms) : ''}`,
      },
      h('span', { class: 'icon', html: resourceIcon(res) }),
      h('div', { class: 'r-val' }, num(this.stock(res))),
      h('div', { class: 'r-rate' + (rv < 0 ? ' neg' : rv === 0 ? ' zero' : '') }, rate(rv)),
      r.cap !== null ? h('div', { class: 'bar' + (r.amount >= r.cap * 0.95 ? ' warn' : '') }, h('span', { style: { width: Math.min(100, (r.amount / r.cap) * 100) + '%' } })) : null));
    }
    const e = c.energy;
    const ok = e.efficiency >= 0.999;
    this.resbar.append(h('div', { class: 'res' + (ok ? '' : ' warn'), title: `Energie: Erzeugung ${e.produced}, Bedarf ${e.demand}\nEffizienz ${pct(e.efficiency)} – bei Energiemangel arbeiten Verbraucher anteilig langsamer.` },
      h('span', { class: 'icon', html: resourceIcon('energy') }),
      h('div', { class: 'r-val' }, `${num(e.produced - e.demand)}`),
      h('div', { class: 'r-rate' + (ok ? ' zero' : ' neg') }, `${num(e.produced)} / ${num(e.demand)}`)));
  }

  _renderSide() {
    if (!this.colony) return;
    clear(this.side);
    const q = this.queue;
    this.side.append(h('div', { class: 'panel-head' }, h('span', {}, 'Bauaufträge'), h('span', { class: 'faint' }, `${q.length}/${state.meta ? 5 : ''}`)));
    const qb = h('div', { class: 'panel-body queue' });
    if (!q.length) qb.append(h('div', { class: 'faint' }, 'Keine laufenden Bauaufträge.'));
    q.forEach((o, i) => qb.append(this._queueItem(o, i === q.length - 1)));
    this.side.append(qb);
    this.side.append(h('div', { class: 'panel-head' }, h('span', {}, 'Meldungen'), h('button', { class: 'btn small ghost', onclick: () => navigate(`#/w/${this.worldId}/messages/${this.colonyId}`) }, 'Alle')));
    const nb = h('div', {});
    for (const n of (this.notifications || []).slice(0, 8)) nb.append(h('div', { class: 'notif' + (n.read ? '' : ' unread') }, h('div', { class: 'n-title' }, n.title), h('div', { class: 'n-meta' }, `${dateTime(n.game_time_ms)} · ${n.body}`)));
    if (!(this.notifications || []).length) nb.append(h('div', { class: 'empty' }, 'Keine Meldungen.'));
    this.side.append(nb);
  }

  _queueItem(o, isLast) {
    const def = state.meta.buildings[o.building_id];
    const now = serverNow();
    const active = o.start_at <= now;
    return h('div', { class: 'q-item' + (active ? ' active' : '') },
      h('div', { class: 'q-top' }, h('strong', {}, `${def?.name || o.building_id} → ${o.target_level}`),
        isLast ? h('button', { class: 'btn small ghost', title: 'Stornieren', onclick: () => this.cancel(o) }, h('span', { class: 'icon', html: icon('close') })) : null),
      h('div', { class: 'bar' }, h('span', { 'data-progress-from': o.start_at, 'data-progress-to': o.finish_at, style: { width: '0%' } })),
      h('div', { class: 'row between' }, h('span', { class: 'faint', style: { fontSize: '0.8rem' } }, active ? 'im Bau' : 'wartend'), h('span', { class: 'q-time', 'data-until': o.finish_at }, duration(o.finish_at - now))));
  }

  _renderStrip() {
    clear(this.strip);
    for (const c of this.world.colonies) {
      const img = h('img', { alt: '' });
      const chip = h('div', { class: 'colony-chip' + (c.id === this.colonyId ? ' active' : ''), onclick: () => navigate(`#/w/${this.worldId}/${this.view}/${c.id}`) },
        img, h('div', { class: 'cc-name' }, c.name), h('div', { class: 'cc-sub mono' }, c.coord),
        h('div', { class: 'cc-sub' }, c.is_homeworld ? 'Heimatplanet · geschützt' : t('planetTypes.' + c.body_type)));
      this.strip.append(chip);
      if (c.id === this.colonyId && this.colony) {
        whenIdle(() => { img.src = planetThumbnail(this.colony.planet, { size: 128, development: devValue(this.colony), style: styleOf(this.world.empire.species_id), satellites: this.colony.orbital?.satellites ?? 0 }); });
      }
    }
    this.strip.append(h('button', { class: 'btn small ghost', style: { margin: '0 10px' }, onclick: () => navigate(`#/w/${this.worldId}/fleets`) }, 'Neue Kolonien: Kolonieschiff unter „Flotten“ entsenden'));
  }

  // ------------------------------------------------------------------ Aktionen

  async build(buildingId) {
    try {
      await api.build(this.colonyId, buildingId);
      await this.refresh();
      if (this.view === 'buildings') this.show('buildings');
    } catch (e) {
      const missing = e.details?.missing ? ' Fehlend: ' + Object.entries(e.details.missing).map(([k, v]) => `${state.meta.resources[k]?.name} ${num(v)}`).join(', ') : '';
      toast('Bau nicht möglich', e.message + missing, 'error', 6000);
    }
  }

  async cancel(order) {
    const def = state.meta.buildings[order.building_id];
    const active = order.start_at <= serverNow();
    if (!(await confirmDialog('Bauauftrag stornieren', `${def?.name} Stufe ${order.target_level} stornieren? Rückerstattung: ${active ? '75 %' : '100 %'} der Kosten.`, 'Stornieren', true))) return;
    try {
      await api.cancelBuild(order.id);
      toast('Auftrag storniert', '', 'ok');
      await this.refresh();
      if (this.view === 'buildings') this.show('buildings');
    } catch (e) { toast('Stornierung nicht möglich', e.message, 'error'); }
  }

  // ------------------------------------------------------------------ Ansichten

  show(view, params = []) {
    this.tip.style.display = 'none';
    this._tipRender = null;
    const pid = Number(params?.[0]);
    if (pid && pid !== this.colonyId && this.world.colonies.some((c) => c.id === pid)) {
      this.colonyId = pid;
      this.refresh().then(() => this.show(view, params));
      return;
    }
    this.view = view;
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.onData = null;
    clear(this.main);
    this._renderNav();
    const fn = {
      overview: () => this.vOverview(), planets: () => this.vPlanets(), resources: () => this.vResources(),
      buildings: () => this.vBuildings(), research: () => researchView(this), shipyard: () => shipyardView(this), fleets: () => fleetsView(this), stations: () => stationsView(this), stationEditor: () => stationEditorView(this, params), system: () => this.vSystem(), galaxy: () => this.vGalaxy(),
      universe: () => this.vUniverse(), messages: () => this.vMessages(), settings: () => this.vSettings(),
    }[view];
    if (fn) fn(); else this.main.append(h('div', { class: 'planned-view' }, h('div', { class: 'h2' }, t('nav.' + view)), h('div', {}, 'Diese Ansicht ist für eine spätere Entwicklungsphase geplant.')));
  }

  vOverview() {
    const c = this.colony;
    const p = c.planet;
    const stage = h('div', { class: 'overview-stage' });
    const info = h('div', { class: 'overview-info' });
    this.main.append(h('div', { class: 'overview' }, stage, info));
    const pv = new PlanetView(stage, { fill: 0.82 });
    const building = () => Object.fromEntries(this.queue.filter((o) => o.start_at <= serverNow() && o.finish_at > serverNow()).map((o) => [o.building_id, o.target_level]));
    pv.setPlanet(p, { development: devValue(c), style: styleOf(this.world.empire.species_id), ...orbitOpts(c.orbital), clock: serverNow, speed: this.world.speed, faceCapital: true,
      colony: { ...cityOf(this.world.empire.species_id), levels: c.levels, construction: building() } });
    pv.start();
    this.disposables.push(pv);
    // Wechsel Orbit ↔ Kolonieviertel (auch per Mausrad) und Gebäudename unter dem Mauszeiger
    const viewSwitch = h('div', { class: 'seg view-switch' });
    const townSwitch = h('div', { class: 'town-switch', title: 'Ziehen dreht, rechte Maustaste oder Umschalt + Ziehen verschiebt', style: { display: 'none' } });
    const townName = (i) => this.colony.towns[i]?.name ?? `Stadt ${i + 1}`;
    const renameButton = (action, title, onclick) => h('button', { class: 'rename-btn', title, 'aria-label': title, 'data-action': action, onclick }, h('span', { class: 'icon', html: icon('pencil') }));
    const renameTown = () => {
      const slot = pv.town, town = this.colony.towns[slot];
      renameDialog(slot ? 'Stadt umbenennen' : 'Hauptstadt umbenennen', town.name, async (name) => {
        this.colony.towns = (await api.renameTown(c.id, slot, name)).towns;
        renderSwitch(!!pv.focusTarget);
        updateLocal();
      }, { reset: town.custom });
    };
    const planetName = h('span', {}, c.name);
    const renamePlanet = () => renameDialog('Planet umbenennen', this.colony.name, async (name) => {
      const saved = (await api.renameColony(c.id, name)).name;
      this.colony.name = planetName.textContent = saved;
      const entry = this.world.colonies.find((x) => x.id === c.id);
      if (entry) entry.name = saved;
      this._renderStrip();
    });

    const renderSwitch = (near) => {
      stage.classList.toggle('near', near);
      viewSwitch.replaceChildren(...[[false, 'Orbit'], [true, 'Kolonie']].map(([v, l]) => h('button', { class: v === near ? 'sel' : '', onclick: () => pv.setFocus(v) }, l)));
      // Weitere Städte: blättern, anklicken oder mit dem Mausrad ansteuern
      const n = pv.towns.length, go = (d) => () => pv.setTown((pv.town + d + n) % n);
      townSwitch.style.display = near && n ? '' : 'none';
      townSwitch.replaceChildren(...[
        n > 1 && h('button', { title: 'Vorherige Stadt', 'data-action': 'town-prev', onclick: go(-1) }, '‹'),
        h('div', { class: 'town-label' }, h('strong', {}, townName(pv.town)), h('span', { class: 'faint' }, pv.town === 0 ? `Hauptstadt · 1/${n}` : `Stadt ${pv.town + 1}/${n}`)),
        renameButton('town-rename', 'Stadt umbenennen', renameTown),
        n > 1 && h('button', { title: 'Nächste Stadt', 'data-action': 'town-next', onclick: go(1) }, '›')].filter(Boolean));
    };
    const siteTip = h('div', { class: 'site-tip', style: { display: 'none' } });
    const canvas = pv.renderer.domElement;
    let pressed = null;
    const hover = (e) => {
      const id = pv.drag ? null : pv.pick(e.clientX, e.clientY);
      const town = pv.drag ? null : pv.townAt(e.clientX, e.clientY), named = !id && town !== null && !pv.focusTarget;
      siteTip.style.display = id || named ? '' : 'none';
      if (!pv.drag) canvas.style.cursor = id || town !== null ? 'pointer' : 'grab';
      if (!id && !named) return;
      const level = this.colony.levels[id] ?? 0, target = building()[id], r = stage.getBoundingClientRect();
      if (named) siteTip.replaceChildren(h('strong', {}, townName(town)), h('span', { class: 'faint' }, town ? 'Stadt' : 'Hauptstadt'));
      else siteTip.replaceChildren(h('strong', {}, state.meta.buildings[id].name), h('span', { class: 'faint' }, level ? `Stufe ${level}` : 'Baustelle'), ...(target ? [h('span', { class: 'accent' }, `im Bau → ${target}`)] : []));
      siteTip.style.left = `${e.clientX - r.left + 14}px`;
      siteTip.style.top = `${e.clientY - r.top + 14}px`;
    };
    canvas.addEventListener('pointermove', hover);
    canvas.addEventListener('pointerleave', () => { siteTip.style.display = 'none'; });
    canvas.addEventListener('pointerdown', (e) => { pressed = [e.clientX, e.clientY]; });
    canvas.addEventListener('click', (e) => {
      if (!pressed || Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) >= 5) return;
      if (pv.pick(e.clientX, e.clientY)) { navigate(`#/w/${this.worldId}/buildings/${this.colonyId}`); return; }
      const town = pv.townAt(e.clientX, e.clientY);
      if (town === null) return;
      if (!pv.focusTarget) pv.setFocus(true, false, town); else if (town !== pv.town) pv.setTown(town);
    });
    if (pv.planet.district) { renderSwitch(false); pv.onFocus = renderSwitch; stage.append(townSwitch, viewSwitch, siteTip); }
    const dv = c.development;
    const devBar = dv ? h('div', { class: 'dev-progress', title: dv.next_stage ? `Nächste Stufe „${stageName(dv.next_stage)}" ab ${dv.next_stage_levels} Gebäudestufen` : 'Höchste Entwicklungsstufe erreicht' },
      h('div', { class: 'row between' }, h('span', { class: 'label' }, `Entwicklung · Stufe ${dv.stage}`), h('span', { class: 'faint mono' }, dv.next_stage ? `${dv.total_levels} / ${dv.next_stage_levels}` : 'max.')),
      h('div', { class: 'bar' }, h('span', { style: { width: Math.round((dv.value - dv.stage) * 100) + '%' } }))) : null;
    // Ortszeit der Hauptstadt: ergibt sich aus der Rotation des Planeten zur Sonne
    const localClock = h('div', { class: 'local-time' });
    const updateLocal = () => {
      const lt = pv.localTime();
      if (!lt) { localClock.style.display = 'none'; return; }
      const hh = Math.floor(lt.hours), mm = Math.floor((lt.hours - hh) * 60);
      const phase = lt.daylight > 0.1 ? 'Tag' : (lt.daylight > -0.1 ? (lt.hours < 12 ? 'Morgendämmerung' : 'Abenddämmerung') : 'Nacht');
      localClock.style.display = '';
      localClock.replaceChildren(h('span', { class: 'icon', html: icon(lt.daylight > 0 ? 'sun' : 'moon') }),
        h('span', { class: 'mono' }, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`),
        h('span', { class: 'faint' }, `Ortszeit ${townName(0)} · ${phase}`));
    };
    requestAnimationFrame(updateLocal);
    this.timers.push(setInterval(updateLocal, 1000));
    stage.append(
      h('div', { class: 'overview-title' },
        h('div', { class: 'label' }, c.coord),
        h('div', { class: 'h1' }, planetName, renameButton('planet-rename', 'Planet umbenennen', renamePlanet)),
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('span', { class: 'tag accent' }, t('planetTypes.' + p.type)),
          h('span', { class: 'tag' }, stageName(c.development_stage)),
          c.is_homeworld ? h('span', { class: 'protect-badge', title: 'Kann nie erobert, übertragen, aufgegeben oder zerstört werden.' }, h('span', { class: 'icon', html: icon('shield') }), 'Heimatplanet · dauerhaft geschützt') : null),
        devBar),
      localClock,
      h('div', { class: 'overview-facts' },
        fact('Temperatur', `${kelvinToC(p.temperature)} °C`), fact('Gravitation', `${dec(p.gravity, 2)} g`),
        fact('Bewohnbarkeit', `${c.habitability.score} %`), fact('Felder', `${c.fields.used} / ${c.fields.total}`),
        fact('Energie', `${num(c.energy.produced)} / ${num(c.energy.demand)}`)));

    const render = () => {
      const cc = this.colony;
      const lowEnergy = cc.energy.efficiency < 0.999;
      const fullRes = Object.entries(cc.resources).filter(([, r]) => r.cap !== null && r.amount >= r.cap * 0.98);
      const warnings = [];
      if (lowEnergy) warnings.push(`Energiemangel: Verbraucher arbeiten mit ${pct(cc.energy.efficiency)} Leistung. Solar- oder Geothermiekraftwerk ausbauen.`);
      fullRes.forEach(([k]) => warnings.push(`${state.meta.resources[k].name}: Lager voll – Produktion geht verloren. Lager ausbauen.`));
      Object.entries(cc.resources).filter(([, r]) => r.empty_in_ms !== null && r.empty_in_ms < 3_600_000).forEach(([k, r]) => warnings.push(`${state.meta.resources[k].name} in ${duration(r.empty_in_ms)} aufgebraucht.`));
      clear(info);
      info.append(
        h('div', { class: 'panel-head' }, 'Kolonie'),
        h('div', { class: 'panel-body stack' },
          warnings.length ? h('div', { class: 'stack', style: { gap: '6px' } }, warnings.map((w) => h('div', { class: 'warn row', style: { fontSize: '0.86rem', alignItems: 'flex-start' } }, h('span', { class: 'icon', html: icon('warning') }), w))) : h('div', { class: 'ok', style: { fontSize: '0.86rem' } }, 'Alle Systeme nominal.'),
          h('div', { class: 'label' }, 'Aktive Bauaufträge'),
          this.queue.length ? h('div', { class: 'queue' }, this.queue.slice(0, 2).map((o, i) => this._queueItem(o, i === this.queue.length - 1))) : h('div', { class: 'faint' }, 'Keine – Gebäude ausbauen, um die Wirtschaft zu stärken.'),
          h('button', { class: 'btn', onclick: () => navigate(`#/w/${this.worldId}/buildings/${this.colonyId}`) }, h('span', { class: 'icon', html: icon('buildings') }), 'Gebäude verwalten'),
          h('div', { class: 'label' }, 'Produktion je Stunde'),
          h('dl', { class: 'kv' }, Object.entries(cc.resources).filter(([, r]) => r.rate_per_hour !== 0 || r.gross_per_hour !== 0).map(([k, r]) => [h('dt', {}, state.meta.resources[k].name), h('dd', { class: r.rate_per_hour < 0 ? 'bad' : '' }, rate(r.rate_per_hour))])),
          h('div', { class: 'label' }, 'Planet'),
          planetFacts(p),
          h('div', { class: 'label' }, 'Vorkommen'),
          depositsBlock(p.deposits, state.meta.resources)));
    };
    render();
    this.onData = () => { render(); pv.setColony(this.colony.levels, building()); };
  }

  vPlanets() {
    const pad = h('div', { class: 'view view-pad' });
    this.main.append(pad);
    pad.append(h('div', { class: 'h1', style: { marginBottom: '16px' } }, 'Planeten'));
    const tbl = h('table', { class: 'data' }, h('tr', {}, ['', 'Kolonie', 'Koordinate', 'Typ', 'Entwicklung', 'Status'].map((x) => h('th', {}, x))));
    for (const c of this.world.colonies) {
      const img = h('img', { alt: '', width: 40, height: 40 });
      if (c.id === this.colonyId && this.colony) img.src = planetThumbnail(this.colony.planet, { size: 128, development: devValue(this.colony), style: styleOf(this.world.empire.species_id), satellites: this.colony.orbital?.satellites ?? 0 });
      tbl.append(h('tr', { style: { cursor: 'pointer' }, onclick: () => navigate(`#/w/${this.worldId}/overview/${c.id}`) },
        h('td', {}, img), h('td', {}, c.name), h('td', { class: 'mono' }, c.coord), h('td', {}, t('planetTypes.' + c.body_type)),
        h('td', {}, stageName(c.development_stage)), h('td', {}, c.is_homeworld ? h('span', { class: 'protect-badge' }, 'Heimatplanet') : 'Kolonie')));
    }
    pad.append(h('div', { class: 'panel' }, h('div', { class: 'panel-body' }, tbl)),
      h('p', { class: 'faint' }, 'Weitere Kolonien werden mit Kolonieschiffen gegründet (Phase 2: Raumfahrt und Kolonisierung).'));
  }

  vResources() {
    const pad = h('div', { class: 'view view-pad' });
    this.main.append(pad);
    const render = () => {
      const c = this.colony;
      clear(pad);
      pad.append(h('div', { class: 'h1', style: { marginBottom: '16px' } }, 'Ressourcen & Produktion'));
      const res = h('table', { class: 'data' }, h('tr', {}, ['Ressource', 'Bestand', 'Lager', 'Produktion', 'Verbrauch', 'Netto', 'Prognose'].map((x, i) => h('th', { class: i ? 'r' : '' }, x))));
      for (const [k, r] of Object.entries(c.resources)) {
        res.append(h('tr', {},
          h('td', {}, h('span', { class: 'row' }, h('span', { class: 'icon', html: resourceIcon(k) }), state.meta.resources[k].name)),
          h('td', { class: 'r mono' }, num(r.amount)), h('td', { class: 'r mono' }, r.cap === null ? '∞' : num(r.cap)),
          h('td', { class: 'r mono ok' }, rate(r.gross_per_hour)), h('td', { class: 'r mono bad' }, r.consumption_per_hour ? rate(-r.consumption_per_hour) : '–'),
          h('td', { class: 'r mono' + (r.rate_per_hour < 0 ? ' bad' : '') }, rate(r.rate_per_hour)),
          h('td', { class: 'r' }, r.full_in_ms ? `voll in ${duration(r.full_in_ms)}` : r.empty_in_ms ? h('span', { class: 'warn' }, `leer in ${duration(r.empty_in_ms)}`) : (r.cap !== null && r.amount >= r.cap ? h('span', { class: 'warn' }, 'Lager voll') : '–'))));
      }
      const bl = h('table', { class: 'data' }, h('tr', {}, ['Gebäude', 'Stufe', 'Auslastung', 'Erzeugt', 'Verbraucht', 'Energie'].map((x, i) => h('th', { class: i ? 'r' : '' }, x))));
      for (const [id, b] of Object.entries(c.buildings_production)) {
        const fmt = (m) => Object.entries(m).map(([r, v]) => `${state.meta.resources[r].name} ${rate(v / 1000)}`).join(', ') || '–';
        bl.append(h('tr', {}, h('td', {}, state.meta.buildings[id].name), h('td', { class: 'r mono' }, String(b.level)),
          h('td', { class: 'r mono' + (b.run < 0.999 ? ' warn' : '') }, pct(b.run)), h('td', { class: 'r' }, fmt(b.produces)), h('td', { class: 'r' }, fmt(b.consumes)),
          h('td', { class: 'r mono' + (b.energy < 0 ? ' bad' : ' ok') }, (b.energy > 0 ? '+' : '') + num(b.energy))));
      }
      pad.append(
        h('div', { class: 'panel', style: { marginBottom: '16px' } }, h('div', { class: 'panel-head' }, 'Lagerbestände'), h('div', { class: 'panel-body' }, res)),
        h('div', { class: 'panel', style: { marginBottom: '16px' } }, h('div', { class: 'panel-head' }, h('span', {}, 'Produktionsanlagen'), h('span', {}, `Energie ${num(c.energy.produced)} / ${num(c.energy.demand)} · Effizienz ${pct(c.energy.efficiency)}`)), h('div', { class: 'panel-body' }, bl)),
        h('p', { class: 'faint', style: { fontSize: '0.82rem' } }, 'Bei Energiemangel arbeiten alle Energieverbraucher anteilig. Leere Eingangsstoffe drosseln verarbeitende Betriebe auf den verfügbaren Zufluss. Die Kolonieverwaltung liefert eine energieunabhängige Grundversorgung. Konfigurierbare Produktionsprioritäten folgen mit den Produktionsketten (Phase 4).'));
    };
    render();
    this.onData = render;
  }

  async vBuildings() {
    const pad = h('div', { class: 'view view-pad' });
    this.main.append(pad);
    const cat = this._buildCat || 'all';
    const data = await api.buildings(this.colonyId);
    if (this.view !== 'buildings') return;
    const c = this.colony;
    const cats = ['all', ...new Set(data.buildings.map((b) => b.category))];
    const grid = h('div', { class: 'building-grid' });
    const tabs = h('div', { class: 'cat-tabs' }, cats.map((k) => h('button', { class: k === cat ? 'sel' : '', onclick: () => { this._buildCat = k; this.show('buildings'); } }, t('categories.' + k))));
    pad.append(
      h('div', { class: 'row between', style: { marginBottom: '14px' } }, h('div', { class: 'h1' }, 'Gebäude'),
        h('div', { class: 'dim' }, `Felder ${c.fields.used} / ${c.fields.total} · Warteschlange ${data.queue.length} / ${data.queue_max}`)),
      tabs, grid);
    for (const b of data.buildings.filter((x) => cat === 'all' || x.category === cat)) {
      const costEls = Object.entries(b.cost).map(([res, v]) => {
        const el = h('span', { class: 'c' + (this.stock(res) < v ? ' short' : '') }, h('span', { class: 'icon', html: resourceIcon(res) }), num(v));
        this._costTip(el, res, v);
        return el;
      });
      const wait = this.affordAll(b.cost);
      if (wait.ms > 0) costEls.push(h('span', { class: 'afford-in', dataset: { affordAt: String(serverNow() + wait.ms) } }, `leistbar in ${duration(wait.ms)}`));
      else if (wait.ms === null) costEls.push(h('span', { class: 'afford-in never', title: wait.reason }, 'mit aktueller Produktion nicht leistbar'));
      const eff = [];
      for (const [r, v] of Object.entries(b.effect.produces || {})) if (v) eff.push(h('span', { class: 'e-pos' }, `${state.meta.resources[r].name} ${rate(v)}`));
      for (const [r, v] of Object.entries(b.effect.consumes || {})) if (v) eff.push(h('span', { class: 'e-neg' }, `${state.meta.resources[r].name} ${rate(-v)}`));
      if (b.effect.energy) eff.push(h('span', { class: b.effect.energy > 0 ? 'e-pos' : 'e-neg' }, `Energie ${b.effect.energy > 0 ? '+' : ''}${dec(b.effect.energy, 1)}`));
      for (const [cl, v] of Object.entries(b.effect.storage || {})) eff.push(h('span', { class: 'e-pos' }, `Lager (${cl === 'solid' ? 'Feststoffe' : cl === 'liquid' ? 'Flüssigkeiten' : 'Gase'}) +${num(v)}`));
      if (b.effect.build_speed) eff.push(h('span', { class: 'e-pos' }, `Bautempo +${Math.round(b.effect.build_speed * 100)} %`));
      if (b.effect.ship_build_speed) eff.push(h('span', { class: 'e-pos' }, `Schiffbautempo +${Math.round(b.effect.ship_build_speed * 100)} %`));
      const affordable = Object.entries(b.cost).every(([res, v]) => this.stock(res) >= v);
      const blockedOther = !b.available || data.queue.length >= data.queue_max;
      const btn = h('button', { class: 'btn small primary', disabled: blockedOther || !affordable, 'data-wait-afford': !blockedOther && !affordable && wait.ms > 0, onclick: () => { btn.disabled = true; this.build(b.id); } },
        b.level === 0 && !b.queued ? 'Errichten' : `Ausbau auf ${b.next_level}`);
      grid.append(h('div', { class: 'bcard' + (b.available ? '' : ' locked') },
        h('div', { class: 'art' + (b.level ? '' : ' planned'), title: b.level ? null : 'Vorschau: Stufe 1' }, h('img', { alt: '', src: buildingImage(state.meta.buildings[b.id], Math.max(1, b.level), state.meta.species[this.world.empire.species_id].architecture) })),
        h('div', {},
          h('div', { class: 'row between' }, h('span', { class: 'b-name' }, b.name), h('span', { class: 'b-level' }, b.level ? `Stufe ${b.level}${b.queued ? ` (+${b.queued})` : ''}` : (b.queued ? `geplant (+${b.queued})` : 'nicht gebaut'))),
          h('div', { class: 'b-desc' }, b.description),
          eff.length ? h('div', { class: 'effects' }, h('span', { class: 'faint' }, `Stufe ${b.next_level}:`), eff) : null,
          b.unmet.length ? h('div', { class: 'unmet' }, b.unmet.map((u) => h('div', {}, '• ' + u.message))) : h('div', { class: 'costs' }, costEls),
          h('div', { class: 'b-foot' }, h('span', { class: 'faint mono', style: { fontSize: '0.82rem' } }, h('span', { class: 'icon', style: { width: '14px', height: '14px' }, html: icon('clock') }), ' ', duration(b.duration_ms)), b.available ? btn : h('span', { class: 'tag warn' }, 'gesperrt')))));
    }
  }

  async vSystem() {
    const coord = this.colony.coord.split('/').slice(0, 3).join('/');
    const host = h('div', { class: 'view' });
    const side = h('div', { class: 'explorer-side', style: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '380px' } });
    const mapHost = h('div', { style: { position: 'absolute', left: 0, top: 0, bottom: 0, right: '380px' } });
    host.append(mapHost, side);
    this.main.append(host);
    const sys = await api.system(this.worldId, coord);
    if (this.view !== 'system') return;
    mapHost.append(h('div', { class: 'map-hud' }, h('div', { class: 'h2' }, sys.name), h('div', { class: 'dim' }, `${sys.coord} · ${t('starClasses.' + sys.star.class)}`)));
    let preview = null;
    const sv = new SystemView(mapHost, {
      onSelect: (b) => {
        preview?.dispose();
        const pv = h('div', { class: 'planet-preview' });
        side.replaceChildren(pv, h('div', { class: 'panel-body stack' },
          h('div', { class: 'row between' }, h('div', { class: 'h2' }, b.owner?.colony_name || t('planetTypes.' + b.type)), h('span', { class: 'mono faint' }, b.coord)),
          b.owner ? h('div', { class: 'tag gold' }, `${b.owner.empire_name}${b.owner.is_homeworld ? ' · Heimatplanet' : ''}`) : null,
          b.colonizable ? habitabilityBlock(b.habitability) : null,
          planetFacts(b), h('div', { class: 'label' }, 'Vorkommen'), depositsBlock(b.deposits, state.meta.resources),
          b.owner?.colony_id ? h('button', { class: 'btn', onclick: () => navigate(`#/w/${this.worldId}/overview/${b.owner.colony_id}`) }, 'Zur Kolonie') : null,
          b.owner?.colony_id && b.owner.empire_id === this.world.empire.id && b.coord !== this.colony.coord ? h('button', { class: 'btn', onclick: () => proposeFleetTarget(this.worldId, b.coord, 'transport') }, 'Transport hierher') : null,
          !b.owner && b.colonizable && b.type !== 'asteroid_belt' ? h('button', { class: 'btn', onclick: () => proposeFleetTarget(this.worldId, b.coord, 'colonize') }, 'Kolonisieren') : null,
          !b.owner || b.owner.empire_id === this.world.empire.id ? h('button', { class: 'btn', 'data-action': 'propose-station', onclick: () => proposeFleetTarget(this.worldId, b.coord, 'construct') }, 'Station errichten') : null));
        if (b.type !== 'asteroid_belt') {
          preview = new PlanetView(pv, { fill: 0.86 });
          preview.setPlanet(b, { development: b.owner?.development_stage || 0, style: styleOf(b.owner?.species_id), ...orbitOpts(b.owner?.orbital), clock: serverNow, speed: this.world.speed, colony: b.owner ? cityOf(b.owner.species_id) : null });
          preview.start();
        }
      },
    });
    sv.set(sys, this.colony.coord);
    this.disposables.push(sv, { dispose: () => preview?.dispose() });
    const own = sys.bodies.find((b) => b.coord === this.colony.coord);
    if (own) sv.onSelect(own);
  }

  async vGalaxy() {
    const host = h('div', { class: 'view' });
    this.main.append(host);
    const g = Number(this.colony.coord.slice(2, 5));
    const data = await api.galaxy(this.worldId, g);
    if (this.view !== 'galaxy') return;
    const hud = h('div', { class: 'map-hud' }, h('div', { class: 'h2' }, data.galaxy.name), h('div', { class: 'dim' }, `${t('galaxyTypes.' + data.galaxy.type)} · Eigene Sektoren markiert · Fog of War aktiv`));
    const ctrl = h('div', { class: 'map-controls' });
    host.append(hud, ctrl);
    let map = new GalaxyMap(host, {
      ownColor: this.world.empire.color_primary,
      onSelect: async (sec) => {
        const s = await api.sector(this.worldId, g, sec);
        map.dispose();
        hud.replaceChildren(h('div', { class: 'h2' }, s.coord), h('div', { class: 'dim' }, `${s.systems.length} Systeme · ${s.systems.filter((x) => x.known).length} bekannt`));
        ctrl.replaceChildren(h('button', { class: 'btn small', onclick: () => this.show('galaxy') }, h('span', { class: 'icon', html: icon('back') }), 'Galaxie'));
        map = new SectorMap(host, { onSelect: (sys) => this._sectorSystem(sys) });
        map.set(s);
        this.disposables.push(map);
      },
    });
    map.set(data);
    const homeSec = Number(this.colony.coord.split('/')[1].slice(4));
    map.focus(homeSec, 3);
    this.disposables.push({ dispose: () => map.dispose() });
  }

  /** Auswahl eines Systems in der Sektorkarte: Kennwerte und Erkundung per Flotte. */
  async _sectorSystem(sys) {
    const go = await modal(sys.known ? sys.name : 'Unbekanntes System',
      h('div', { class: 'stack' },
        h('div', { class: 'mono faint' }, sys.coord),
        h('div', {}, `${t('starClasses.' + sys.star.class)}${sys.binary ? ' · Doppelstern' : ''}${sys.nebula ? ' · Nebel' : ''}`),
        sys.known
          ? h('div', { class: 'dim' }, `${sys.planet_count} Himmelskörper · ${sys.colonized ? `${sys.colonized} besiedelt` : 'unbesiedelt'}`)
          : h('div', { class: 'dim' }, 'Noch nicht erkundet. Eine Flotte mit Sonde oder Scout erfasst das System vollständig und dazu benachbarte Systeme in Sensorreichweite.')),
      [{ label: 'Schließen', value: false, class: 'ghost' }, { label: sys.known ? 'Flotte hinschicken' : 'Erkunden', value: true, class: 'primary' }]);
    if (go) proposeFleetTarget(this.worldId, sys.coord, 'explore');
  }

  async vUniverse() {
    const pad = h('div', { class: 'view view-pad' });
    this.main.append(pad);
    const { galaxies } = await api.galaxies(this.worldId);
    if (this.view !== 'universe') return;
    const own = Number(this.colony.coord.slice(2, 5));
    pad.append(h('div', { class: 'h1', style: { marginBottom: '6px' } }, 'Universum'), h('div', { class: 'dim', style: { marginBottom: '16px' } }, `Seed ${this.world.seed} · ${galaxies.length} Galaxien · ca. ${num(galaxies.reduce((a, g) => a + g.estimated_systems, 0))} Sternsysteme`));
    const tbl = h('table', { class: 'data' }, h('tr', {}, ['Koordinate', 'Name', 'Typ', 'Systeme (ca.)', 'Status'].map((x) => h('th', {}, x))));
    for (const g of galaxies) tbl.append(h('tr', {}, h('td', { class: 'mono' }, g.coord), h('td', {}, g.name), h('td', {}, t('galaxyTypes.' + g.type)), h('td', { class: 'mono' }, num(g.estimated_systems)), h('td', {}, g.index === own ? h('span', { class: 'tag accent' }, 'Heimatgalaxie') : h('span', { class: 'faint' }, 'intergalaktisch (Endgame)'))));
    pad.append(h('div', { class: 'panel' }, h('div', { class: 'panel-body' }, tbl)));
  }

  async vMessages() {
    const pad = h('div', { class: 'view view-pad' });
    this.main.append(pad);
    pad.append(h('div', { class: 'row between', style: { marginBottom: '14px' } }, h('div', { class: 'h1' }, 'Nachrichten'),
      h('button', { class: 'btn small', onclick: async () => { await api.markRead(this.worldId); await this._notifications(); } }, 'Alle als gelesen markieren')));
    const panel = h('div', { class: 'panel' });
    for (const n of this.notifications || []) panel.append(h('div', { class: 'notif' + (n.read ? '' : ' unread') }, h('div', { class: 'n-title' }, n.title), h('div', { class: 'n-meta' }, `${dateTime(n.game_time_ms)} · ${t('categories.' + n.category) !== 'categories.' + n.category ? t('categories.' + n.category) : n.category} · ${n.body}`)));
    if (!(this.notifications || []).length) panel.append(h('div', { class: 'empty' }, 'Keine Nachrichten.'));
    pad.append(panel);
  }

  vSettings() {
    const pad = h('div', { class: 'view view-pad' });
    this.main.append(pad);
    const gfx = graphics();
    const seg = (opts, cur, on) => h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', { class: v === cur ? 'sel' : '', onclick: () => { on(v); this.show('settings'); } }, l)));
    const w = this.world;
    pad.append(h('div', { class: 'h1', style: { marginBottom: '16px' } }, 'Einstellungen'),
      h('div', { class: 'grid2' },
        h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, 'Grafik & Oberfläche'), h('div', { class: 'panel-body stack' },
          h('label', { class: 'field' }, h('span', {}, 'Grafikqualität (Planeten-Renderer)'), seg([['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch']], gfx.quality, (v) => saveGraphics({ quality: v }))),
          h('label', { class: 'field' }, h('span', {}, 'Planetenrotation'), seg([['real', 'Echtzeit (Tag/Nacht nach Weltzeit)'], ['fast', 'Zeitraffer']], gfx.rotation, (v) => saveGraphics({ rotation: v }))),
          h('label', { class: 'field' }, h('span', {}, 'UI-Skalierung'), seg([[0.9, '90 %'], [1, '100 %'], [1.1, '110 %'], [1.25, '125 %']], gfx.uiScale, (v) => saveGraphics({ uiScale: v }))),
          h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, 'Unsichtbare 3D-Ansichten werden automatisch pausiert. Vorschaubilder werden im lokalen Asset-Cache gespeichert.'),
          h('button', { class: 'btn small', onclick: () => { Object.keys(localStorage).filter((k) => k.startsWith('aet.thumb.')).forEach((k) => localStorage.removeItem(k)); toast('Vorschau-Cache geleert'); } }, 'Vorschau-Cache leeren'))),
        h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, 'Spielstand'), h('div', { class: 'panel-body stack' },
          h('dl', { class: 'kv' }, h('dt', {}, 'Name'), h('dd', {}, w.name), h('dt', {}, 'Imperium'), h('dd', {}, w.empire.name), h('dt', {}, 'Seed'), h('dd', { class: 'mono' }, String(w.seed)),
            h('dt', {}, 'Geschwindigkeit'), h('dd', {}, w.speed + 'x'), h('dt', {}, 'KI'), h('dd', {}, t('difficulty.' + w.ai_difficulty)), h('dt', {}, 'Generator'), h('dd', {}, 'v' + w.generator_version)),
          h('button', { class: 'btn', onclick: async () => {
            const data = await api.exportWorld(this.worldId);
            const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
            const a = h('a', { href: URL.createObjectURL(blob), download: `aeternis-${w.id}-${Date.now()}.json` });
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          } }, 'Spielstand exportieren (JSON)'),
          h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, 'Der Spielstand liegt serverseitig in SQLite. Ein geleerter Browser-Cache löscht ihn nicht.'))),
        w.dev_mode ? h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, 'Entwicklungsmodus'), h('div', { class: 'panel-body stack' },
          h('div', { class: 'dim', style: { fontSize: '0.86rem' } }, 'Spult die Weltzeit vor, um Offline-Fortschritt überprüfbar zu simulieren. Nur in Entwicklungswelten verfügbar.'),
          h('div', { class: 'row' }, [1, 8, 24, 168].map((hrs) => h('button', { class: 'btn small', onclick: async () => {
            const r = await api.advance(this.worldId, hrs);
            toast(`${hrs} h vorgespult`, `${r.simulation.processed} Ereignisse verarbeitet`, 'ok');
            await this.refresh();
            await this._notifications();
          } }, `+${hrs} h`))))) : null));
  }

  dispose() {
    this.timers.forEach(clearInterval);
    this.disposables.forEach((d) => d.dispose());
    this.el?.remove();
  }
}

function fact(label, v) {
  return h('div', { class: 'fact' }, h('div', { class: 'label' }, label), h('div', { class: 'v' }, v));
}
