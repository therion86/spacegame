// Forschung: grafischer Technologiebaum (gerichteter azyklischer Graph, Spalten = tier).
import { api, serverNow } from '../core/api.js';
import { h, svg, toast, append } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { num, rate, duration } from '../core/format.js';
import { state } from '../core/router.js';
import { icon, resourceIcon } from '../ui/icons.js';

const CARD_W = 250;
const CARD_H = 196;
const COL_GAP = 84;
const ROW_GAP = 18;
const PAD = 16;

/** Wirkung je Stufe als lesbarer Text, z. B. „+5 % Forschung je Stufe (aktuell +10 %)“. */
function effectText(key, perLevel, level, maxLevel) {
  const name = t('modifiers.' + key);
  const p = Math.round(perLevel * 1000) / 10;
  const now = Math.round(perLevel * level * 1000) / 10;
  return maxLevel > 1 ? `${name} +${p} % je Stufe${level ? ` (aktuell +${now} %)` : ''}` : `${name} +${p} %`;
}

/**
 * Spaltenweises Layout: Innerhalb einer Spalte werden Technologien nach dem mittleren Rang
 * ihrer Voraussetzungen sortiert (Baryzentrum) – so kreuzen sich die Verbindungslinien kaum.
 */
export function layoutTree(techs) {
  const byTier = new Map();
  for (const tech of techs) {
    if (!byTier.has(tech.tier)) byTier.set(tech.tier, []);
    byTier.get(tech.tier).push(tech);
  }
  const tiers = [...byTier.keys()].sort((a, b) => a - b);
  const pos = {};
  for (const tier of tiers) {
    const col = byTier.get(tier);
    const rank = (tech) => {
      const reqs = Object.keys(tech.requires.technologies).filter((r) => pos[r]);
      return reqs.length ? reqs.reduce((s, r) => s + pos[r].row, 0) / reqs.length : -1;
    };
    col.sort((a, b) => rank(a) - rank(b));
    col.forEach((tech, row) => {
      pos[tech.id] = { row, col: tiers.indexOf(tier), x: PAD + tiers.indexOf(tier) * (CARD_W + COL_GAP), y: PAD + row * (CARD_H + ROW_GAP) };
    });
  }
  const rows = Math.max(...tiers.map((tier) => byTier.get(tier).length));
  return { pos, width: PAD * 2 + tiers.length * CARD_W + (tiers.length - 1) * COL_GAP, height: PAD * 2 + rows * CARD_H + (rows - 1) * ROW_GAP };
}

export async function researchView(screen) {
  const pad = h('div', { class: 'view view-pad research-view' });
  screen.main.append(pad);
  const data = await api.research(screen.worldId);
  if (screen.view !== 'research') return;
  const fetchedAt = serverNow();
  const pool = { ...data.research_points, at: fetchedAt, label: 'Vorrat (Imperium)' };
  const srcs = { research_points: pool };
  const techs = data.technologies;
  const byId = Object.fromEntries(techs.map((x) => [x.id, x]));
  const rerender = () => { if (screen.view === 'research') screen.show('research'); };

  // Nach Abschluss des nächsten Projekts neu laden
  if (data.queue.length) {
    const next = Math.min(...data.queue.map((q) => q.finish_at));
    const id = setTimeout(rerender, Math.max(1000, next - serverNow() + 800));
    screen.disposables.push({ dispose: () => clearTimeout(id) });
  }

  // ---------------- Kopf: Vorrat, Labore, Warteschlange
  const poolEl = h('span', { class: 'mono' });
  const updatePool = () => { poolEl.textContent = num(Math.max(0, pool.amount + (pool.rate_per_hour * (serverNow() - pool.at)) / 3_600_000)); };
  updatePool();
  const poolTimer = setInterval(updatePool, 1000);
  screen.disposables.push({ dispose: () => clearInterval(poolTimer) });

  const queue = h('div', { class: 'research-queue' },
    data.queue.length ? data.queue.map((o, i) => {
      const active = o.start_at <= serverNow();
      const last = i === data.queue.length - 1;
      return h('div', { class: 'rq-item' + (active ? ' active' : '') },
        h('div', { class: 'row between' }, h('span', { class: 'rq-name' }, `${o.name} → ${o.target_level}`),
          last ? h('button', { class: 'btn small ghost', title: 'Abbrechen', onclick: async () => {
            try {
              const r = await api.cancelResearch(o.id);
              toast('Forschung abgebrochen', `Erstattet: ${Object.entries(r.refund).map(([k, v]) => `${state.meta.resources[k]?.name || k} ${num(v)}`).join(', ')}`, 'ok');
              await screen.refresh();
              rerender();
            } catch (e) { toast('Abbruch nicht möglich', e.message, 'error'); }
          } }, h('span', { class: 'icon', html: icon('close') })) : null),
        h('div', { class: 'bar' }, h('span', { dataset: { progressFrom: String(o.start_at), progressTo: String(o.finish_at) } })),
        h('div', { class: 'row between faint', style: { fontSize: '0.8rem' } }, h('span', {}, active ? 'in Arbeit' : 'wartend'), h('span', { class: 'mono', dataset: { until: String(o.finish_at) } }, duration(o.finish_at - serverNow()))));
    }) : h('div', { class: 'faint' }, 'Keine laufenden Projekte.'));

  const mods = Object.entries(data.modifiers || {}).filter(([, v]) => v);
  append(pad, [
    h('div', { class: 'row between research-head' },
      h('div', {}, h('div', { class: 'h1' }, 'Forschung'),
        h('div', { class: 'dim', style: { marginTop: '4px' } }, 'Forschungspunkte aller Kolonien fließen in einen gemeinsamen Vorrat. Jede Laborstufe im Imperium beschleunigt alle Projekte.')),
      h('div', { class: 'research-stats' },
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Forschungspunkte'), h('div', { class: 'v' }, h('span', { class: 'icon', html: resourceIcon('research_points') }), poolEl, h('span', { class: 'faint', style: { fontSize: '0.8rem' } }, ` ${rate(pool.rate_per_hour)}`))),
        h('div', { class: 'fact' }, h('div', { class: 'label' }, 'Laborstufen'), h('div', { class: 'v mono' }, String(data.lab_levels))),
        h('div', { class: 'fact' }, h('div', { class: 'label' }, `Warteschlange`), h('div', { class: 'v mono' }, `${data.queue.length} / ${data.queue_max}`)))),
    mods.length ? h('div', { class: 'research-bonuses' }, h('span', { class: 'label' }, 'Aktive Forschungsboni'),
      mods.map(([k, v]) => h('span', { class: 'tag' }, `${t('modifiers.' + k)} +${Math.round(v * 1000) / 10} %`))) : null,
    queue]);

  // ---------------- Baum
  const layout = layoutTree(techs);
  const host = h('div', { class: 'tech-tree', style: { width: layout.width + 'px', height: layout.height + 'px' } });
  const lines = svg('svg', { class: 'tech-lines', width: layout.width, height: layout.height, viewBox: `0 0 ${layout.width} ${layout.height}` });
  host.append(lines);
  for (const tech of techs) {
    const to = layout.pos[tech.id];
    for (const [req, lvl] of Object.entries(tech.requires.technologies)) {
      const from = layout.pos[req];
      const done = (byId[req].level >= lvl);
      const x1 = from.x + CARD_W, y1 = from.y + CARD_H / 2, x2 = to.x, y2 = to.y + CARD_H / 2;
      const mx = (x1 + x2) / 2;
      lines.append(svg('path', { d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, class: 'tl ' + (done ? 'done' : 'open') }));
      lines.append(svg('text', { x: x2 - 6, y: y2 - 6, 'text-anchor': 'end', class: 'tl-label' }, `St. ${lvl}`));
    }
  }
  const queueFull = data.queue.length >= data.queue_max;
  for (const tech of techs) {
    const p = layout.pos[tech.id];
    const state_ = tech.maxed ? 'maxed' : tech.level > 0 ? 'progress' : tech.available ? 'open' : 'locked';
    const costEls = Object.entries(tech.cost).map(([res, v]) => {
      const el = h('span', { class: 'c' + (screen.affordIn(res, v, srcs[res]).ms === 0 ? '' : ' short') }, h('span', { class: 'icon', html: resourceIcon(res) }), num(v));
      screen._costTip(el, res, v, srcs[res] || null);
      return el;
    });
    const wait = tech.maxed ? { ms: 0 } : screen.affordAll(tech.cost, srcs);
    if (!tech.maxed && tech.unmet.length === 0) {
      if (wait.ms > 0) costEls.push(h('span', { class: 'afford-in', dataset: { affordAt: String(serverNow() + wait.ms) } }, `leistbar in ${duration(wait.ms)}`));
      else if (wait.ms === null) costEls.push(h('span', { class: 'afford-in never', title: wait.reason }, 'mit aktueller Produktion nicht leistbar'));
    }
    const affordable = wait.ms === 0;
    const blocked = !tech.available || queueFull;
    const btn = tech.maxed ? null : h('button', {
      class: 'btn small primary', disabled: blocked || !affordable, 'data-wait-afford': !blocked && !affordable && wait.ms > 0,
      onclick: async () => {
        btn.disabled = true;
        try {
          await api.startResearch(screen.colonyId, tech.id);
          await screen.refresh();
          rerender();
        } catch (e) {
          const missing = e.details?.missing ? ' Fehlend: ' + Object.entries(e.details.missing).map(([k, v]) => `${state.meta.resources[k]?.name} ${num(v)}`).join(', ') : '';
          toast('Forschung nicht möglich', e.message + missing, 'error', 6000);
          btn.disabled = false;
        }
      },
    }, 'Erforschen');

    const effects = Object.entries(tech.effects).map(([k, v]) => h('div', { class: 'e-pos' }, effectText(k, v, tech.level, tech.max_level)));
    // Mehrere Schiffstypen zusammenfassen, damit die Karte nicht überläuft; vollständige Liste im Tooltip
    const shipUnlocks = tech.unlocks.filter((u) => u.type === 'ship');
    const unlockLabel = shipUnlocks.length > 1
      ? [...tech.unlocks.filter((u) => u.type !== 'ship').map((u) => u.name), `${shipUnlocks.length} Schiffstypen`].join(', ')
      : tech.unlocks.map((u) => u.name).join(', ');
    const unlocks = tech.unlocks.length ? h('div', { class: 'tc-unlock', title: 'Schaltet frei: ' + tech.unlocks.map((u) => u.name).join(', ') },
      h('span', { class: 'icon', html: icon(shipUnlocks.length ? 'shipyard' : 'buildings') }), 'Schaltet frei: ' + unlockLabel) : null;
    host.append(h('div', {
      class: `tech-card ${state_}`, style: { left: p.x + 'px', top: p.y + 'px', width: CARD_W + 'px', height: CARD_H + 'px' }, title: tech.description, 'data-tech': tech.id,
    },
      h('div', { class: 'row between' }, h('span', { class: 'tc-name' }, tech.name),
        h('span', { class: 'tc-level mono' }, tech.max_level > 1 ? `${tech.level}/${tech.max_level}${tech.queued ? ` (+${tech.queued})` : ''}` : (tech.level ? 'erforscht' : (tech.queued ? 'geplant' : '')))),
      t('researchAreas.' + tech.area) !== tech.name ? h('div', { class: 'tc-area' }, t('researchAreas.' + tech.area)) : null,
      tech.max_level > 1 ? h('div', { class: 'tc-pips' }, Array.from({ length: tech.max_level }, (_, i) => h('span', { class: i < tech.level ? 'on' : (i < tech.level + tech.queued ? 'queued' : '') }))) : null,
      h('div', { class: 'tc-body' }, effects, unlocks,
        tech.unmet.length && !tech.maxed ? h('div', { class: 'unmet' }, tech.unmet.map((u) => h('div', {}, '• ' + u.message))) : null),
      tech.maxed ? h('div', { class: 'tc-foot ok' }, tech.max_level > 1 ? 'Höchststufe erreicht' : 'Erforscht') : h('div', { class: 'tc-foot' },
        tech.unmet.length ? null : h('div', { class: 'costs' }, costEls),
        h('div', { class: 'row between' },
          h('span', { class: 'faint mono', style: { fontSize: '0.8rem' } }, h('span', { class: 'icon', style: { width: '13px', height: '13px' }, html: icon('clock') }), ' ', duration(tech.duration_ms)),
          tech.unmet.length ? h('span', { class: 'tag warn' }, 'gesperrt') : btn))));
  }
  pad.append(h('div', { class: 'tech-scroll' }, host));
}
