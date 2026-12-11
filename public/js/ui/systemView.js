// Systemansicht: Stern, Umlaufbahnen und Himmelskörper mit prozeduralen Vorschaubildern.
import { h, svg, clear, whenIdle } from '../core/dom.js';
import { planetThumbnail } from '../render/planet.js';
import { t } from '../core/i18n.js';
import { state } from '../core/router.js';

export class SystemView {
  constructor(container, { onSelect } = {}) {
    this.container = container;
    this.onSelect = onSelect;
    this.root = h('div', { class: 'system-view' });
    this.stage = h('div', { class: 'orbit-stage' });
    this.strip = h('div', { class: 'body-strip' });
    this.root.append(this.stage, this.strip);
    container.append(this.root);
    this.selected = null;
    this._ro = new ResizeObserver(() => this.render());
    this._ro.observe(this.stage);
    this._jobs = 0;
  }

  set(system, selected = null) {
    this.system = system;
    this.selected = selected;
    this.render();
  }

  select(coord) {
    this.selected = coord;
    this.root.querySelectorAll('[data-coord]').forEach((el) => el.classList.toggle('selected', el.dataset.coord === coord));
  }

  render() {
    const sys = this.system;
    if (!sys) return;
    const W = this.stage.clientWidth || 800, H = this.stage.clientHeight || 400;
    clear(this.stage);
    clear(this.strip);
    const job = ++this._jobs;
    const root = svg('svg', { class: 'orbit-svg', viewBox: `0 0 ${W} ${H}` });
    const cy = H / 2;
    const starX = 70;
    const starR = sys.star.class === 'black_hole' ? 18 : Math.max(14, Math.min(40, 18 + Math.log10(Math.max(0.001, sys.star.luminosity) + 1) * 8));
    const defs = svg('defs', {}, svg('radialGradient', { id: 'sg' },
      svg('stop', { offset: '0', 'stop-color': '#ffffff' }),
      svg('stop', { offset: '0.35', 'stop-color': sys.star.color }),
      svg('stop', { offset: '1', 'stop-color': sys.star.color, 'stop-opacity': '0' })));
    root.append(defs);
    root.append(svg('circle', { cx: starX, cy, r: starR * 3.2, fill: 'url(#sg)', opacity: 0.55 }));
    root.append(sys.star.class === 'black_hole'
      ? svg('g', {}, svg('ellipse', { cx: starX, cy, rx: starR * 2.2, ry: starR * 0.7, fill: 'none', stroke: '#ffb347', 'stroke-width': 3, opacity: 0.8 }), svg('circle', { cx: starX, cy, r: starR, fill: '#000' }))
      : svg('circle', { cx: starX, cy, r: starR, fill: sys.star.color }));
    root.append(svg('text', { x: starX - 30, y: cy + starR + 26 }, t(`starClasses.${sys.star.class}`)));

    const bodies = sys.bodies || [];
    if (!sys.known) {
      root.append(svg('text', { x: W / 2 - 120, y: cy }, 'Unerforschtes System – Himmelskörper unbekannt'));
      this.stage.append(root);
      return;
    }
    const maxAu = Math.max(...bodies.map((b) => b.orbit_au), sys.habitable_zone_au * 1.5);
    const span = W - starX - 90;
    const xOf = (au) => starX + starR + 30 + (Math.log(1 + au / sys.habitable_zone_au * 3) / Math.log(1 + maxAu / sys.habitable_zone_au * 3)) * span;
    // Habitable Zone
    const hz0 = xOf(sys.habitable_zone_au * 0.85), hz1 = xOf(sys.habitable_zone_au * 1.35);
    root.append(svg('rect', { x: hz0, y: 20, width: Math.max(2, hz1 - hz0), height: H - 40, fill: 'rgba(95,211,154,0.05)' }));
    root.append(svg('text', { x: hz0 + 4, y: 34, fill: 'rgba(95,211,154,.6)' }, 'Habitable Zone'));

    const nodes = [];
    bodies.forEach((b, i) => {
      const x = xOf(b.orbit_au);
      root.append(svg('path', { class: 'orbit', d: `M ${x} 16 Q ${x + 30} ${cy} ${x} ${H - 16}` }));
      if (b.type === 'asteroid_belt') {
        const g = svg('g', { class: 'body', 'data-coord': b.coord, onclick: () => this._pick(b) });
        for (let k = 0; k < 40; k++) g.append(svg('circle', { cx: x + Math.sin(k * 1.7) * 6 + ((k * 37) % 11) - 5, cy: 30 + k * ((H - 60) / 40), r: 1 + (k % 3) * 0.5, fill: '#8b8378' }));
        g.append(svg('circle', { class: 'sel-ring', cx: x, cy, r: 16 }));
        root.append(g);
        return;
      }
      const size = b.type === 'gas_giant' ? 54 : b.type === 'ice_giant' ? 44 : Math.max(18, Math.min(38, 14 + b.radius * 14));
      const g = svg('g', { class: 'body' + (b.coord === this.selected ? ' selected' : ''), 'data-coord': b.coord, onclick: () => this._pick(b) });
      const img = svg('image', { x: x - size / 2 - (b.ring ? size * 0.4 : 0), y: cy - size / 2 - (b.ring ? size * 0.4 : 0), width: size * (b.ring ? 1.8 : 1), height: size * (b.ring ? 1.8 : 1) });
      g.append(svg('circle', { cx: x, cy, r: size / 2, fill: '#1a2636' }), img);
      g.append(svg('circle', { class: 'sel-ring', cx: x, cy, r: size / 2 + 6 }));
      if (b.homeworld_eligible) g.append(svg('circle', { class: 'eligible-dot', cx: x + size / 2, cy: cy - size / 2, r: 4 }));
      if (b.owner) g.append(svg('circle', { cx: x, cy, r: size / 2 + 10, fill: 'none', stroke: b.owner.color || '#d9b45a', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }));
      const label = svg('text', { x: x - 14, y: cy + size / 2 + 18 }, `P-${String(i + 1).padStart(2, '0')}`);
      g.append(label);
      (b.moons || []).forEach((m, k) => {
        g.append(svg('circle', { cx: x + (k % 2 ? 1 : -1) * (size / 2 + 6 + k * 2), cy: cy - size / 2 - 8 - k * 7, r: 2.2, fill: '#9aa6b3' }));
      });
      root.append(g);
      nodes.push([b, img]);
    });
    this.stage.append(root);

    bodies.forEach((b) => {
      const chipImg = h('img', { alt: '' });
      const chip = h('div', { class: 'body-chip' + (b.coord === this.selected ? ' selected' : ''), 'data-coord': b.coord, onclick: () => this._pick(b) },
        chipImg,
        h('div', { class: 'bc-name' }, b.owner?.colony_name || b.coord.split('/').slice(-1)[0]),
        h('div', { class: 'bc-sub' }, t(`planetTypes.${b.type}`), b.habitability ? ` · ${b.habitability.score} %` : ''));
      this.strip.append(chip);
      nodes.push([b, chipImg]);
    });

    // Vorschaubilder schrittweise erzeugen, um die Oberfläche nicht zu blockieren
    // Je Himmelskörper nur einmal rendern und das Bild allen zugehörigen Elementen zuweisen.
    const byBody = new Map();
    for (const [b, el] of nodes) {
      if (!byBody.has(b.coord)) byBody.set(b.coord, { b, els: [] });
      byBody.get(b.coord).els.push(el);
    }
    const queue = [...byBody.values()];
    const step = () => {
      if (job !== this._jobs) return;
      const item = queue.shift();
      if (!item) return;
      const owner = item.b.owner;
      const url = planetThumbnail(item.b, { size: 128, development: owner?.development_stage || 0, style: state.meta?.species?.[owner?.species_id]?.settlement_style, satellites: owner?.orbital?.satellites ?? 0 });
      for (const el of item.els) {
        if (el instanceof SVGElement) el.setAttribute('href', url); else el.src = url;
      }
      whenIdle(step);
    };
    step();
  }

  _pick(b) {
    this.select(b.coord);
    this.onSelect?.(b);
  }

  dispose() {
    this._jobs++;
    this._ro.disconnect();
    this.root.remove();
  }
}
