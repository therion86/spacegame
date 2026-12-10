// Galaxie- und Sektorkarten (Canvas 2D). Zeichnet ausschließlich vom Server gelieferte Daten.

function hash(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

class BaseMap {
  constructor(container) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'map-canvas';
    container.append(this.canvas);
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'map-tooltip';
    container.append(this.tooltip);
    this.view = { zoom: 1, x: 0, y: 0 };
    this.hover = null;
    this._drag = null;
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.canvas.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const before = this.toWorld(mx, my);
      this.view.zoom = Math.max(0.6, Math.min(this.maxZoom || 8, this.view.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const after = this.toWorld(mx, my);
      this.view.x += (after.x - before.x);
      this.view.y += (after.y - before.y);
      this.draw();
    }, { passive: false });
    this.canvas.addEventListener('pointerdown', (e) => { this._drag = { x: e.clientX, y: e.clientY, vx: this.view.x, vy: this.view.y, moved: false }; });
    window.addEventListener('pointerup', this._up = (e) => {
      if (this._drag && !this._drag.moved && e.target === this.canvas) this.click(e);
      this._drag = null;
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this._drag) {
        const dx = e.clientX - this._drag.x, dy = e.clientY - this._drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) this._drag.moved = true;
        if (this._drag.moved) {
          const s = this.scale();
          this.view.x = this._drag.vx + dx / s;
          this.view.y = this._drag.vy + dy / s;
          this.draw();
          return;
        }
      }
      this.move(e);
    });
    this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.tooltip.style.display = 'none'; this.draw(); });
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = this.container.clientWidth;
    this.h = this.container.clientHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  showTip(e, text) {
    if (!text) { this.tooltip.style.display = 'none'; return; }
    const r = this.container.getBoundingClientRect();
    this.tooltip.textContent = text;
    this.tooltip.style.display = 'block';
    this.tooltip.style.left = (e.clientX - r.left) + 'px';
    this.tooltip.style.top = (e.clientY - r.top) + 'px';
  }

  dispose() {
    this._ro.disconnect();
    window.removeEventListener('pointerup', this._up);
    this.canvas.remove();
    this.tooltip.remove();
  }
}

/** Galaxiekarte: 64 × 64 Sektoren, Dichte als Sternenstreuung + Nebelleuchten. */
export class GalaxyMap extends BaseMap {
  constructor(container, { onSelect, ownColor = '#9fc8ff' } = {}) {
    super(container);
    this.onSelect = onSelect;
    this.ownColor = ownColor;
    this.data = null;
    this.selected = null;
    this.maxZoom = 10;
  }

  set(data, selected = null) {
    this.data = data;
    this.selected = selected;
    this.grid = data.grid;
    // Nebel-Textur aus Dichte (einmalig)
    const off = document.createElement('canvas');
    off.width = off.height = this.grid;
    const g = off.getContext('2d');
    const img = g.createImageData(this.grid, this.grid);
    const tint = data.galaxy.tint || [0.6, 0.3];
    for (let i = 0; i < data.counts.length; i++) {
      const c = Math.min(1, data.counts[i] / 14);
      const hue = tint[0];
      img.data[i * 4] = 120 + 90 * c * (hue < 0.6 ? 1.0 : 0.6);
      img.data[i * 4 + 1] = 140 + 80 * c;
      img.data[i * 4 + 2] = 210 + 40 * c;
      img.data[i * 4 + 3] = Math.floor(255 * Math.pow(c, 0.8) * 0.55);
    }
    g.putImageData(img, 0, 0);
    this.nebula = off;
    this.view = { zoom: 1, x: 0, y: 0 };
    this.draw();
  }

  scale() { return Math.min(this.w, this.h) / this.grid * 0.94 * this.view.zoom; }
  origin() {
    const s = this.scale();
    return { ox: this.w / 2 - (this.grid / 2) * s + this.view.x * s, oy: this.h / 2 - (this.grid / 2) * s + this.view.y * s };
  }
  toWorld(mx, my) { const s = this.scale(); const { ox, oy } = this.origin(); return { x: (mx - ox) / s, y: (my - oy) / s }; }

  draw() {
    if (!this.ctx || !this.data) return;
    const g = this.ctx, s = this.scale(), { ox, oy } = this.origin();
    g.clearRect(0, 0, this.w, this.h);
    g.save();
    g.imageSmoothingEnabled = true;
    g.globalCompositeOperation = 'lighter';
    g.filter = `blur(${Math.max(2, s * 0.9)}px)`;
    g.drawImage(this.nebula, ox, oy, this.grid * s, this.grid * s);
    g.filter = 'none';
    g.restore();
    // Sterne
    const counts = this.data.counts;
    const showDetail = s > 6;
    for (let i = 0; i < counts.length; i++) {
      const n = counts[i];
      if (!n) continue;
      const sx = i % this.grid, sy = Math.floor(i / this.grid);
      const px = ox + sx * s, py = oy + sy * s;
      if (px < -s || py < -s || px > this.w + s || py > this.h + s) continue;
      const stars = showDetail ? n : Math.min(n, 4);
      for (let k = 0; k < stars; k++) {
        const r1 = hash(i * 31 + k * 7), r2 = hash(i * 17 + k * 13 + 5), r3 = hash(i * 7 + k);
        const a = 0.35 + r3 * 0.6;
        g.fillStyle = r3 > 0.85 ? `rgba(255,214,170,${a})` : r3 > 0.7 ? `rgba(170,205,255,${a})` : `rgba(235,240,250,${a})`;
        const size = Math.max(0.5, Math.min(2.2, s * 0.06)) * (0.6 + r3 * 0.8);
        g.fillRect(px + r1 * s, py + r2 * s, size, size);
      }
    }
    // Raster bei Zoom
    if (s > 9) {
      g.strokeStyle = 'rgba(120,170,220,0.07)';
      g.lineWidth = 1;
      g.beginPath();
      for (let k = 0; k <= this.grid; k++) {
        g.moveTo(ox + k * s, oy); g.lineTo(ox + k * s, oy + this.grid * s);
        g.moveTo(ox, oy + k * s); g.lineTo(ox + this.grid * s, oy + k * s);
      }
      g.stroke();
    }
    // Erkundete und eigene Sektoren
    for (const sec of Object.keys(this.data.explored_sectors || {})) {
      const sx = sec % this.grid, sy = Math.floor(sec / this.grid);
      g.strokeStyle = 'rgba(92,200,232,0.35)';
      g.strokeRect(ox + sx * s + 0.5, oy + sy * s + 0.5, s - 1, s - 1);
    }
    for (const sec of Object.keys(this.data.own_sectors || {})) {
      const sx = sec % this.grid, sy = Math.floor(sec / this.grid);
      g.strokeStyle = this.ownColor;
      g.lineWidth = 2;
      g.strokeRect(ox + sx * s + 1, oy + sy * s + 1, s - 2, s - 2);
      g.lineWidth = 1;
      g.fillStyle = this.ownColor;
      g.beginPath();
      g.arc(ox + (sx + 0.5) * s, oy + (sy + 0.5) * s, Math.max(2.5, s * 0.12), 0, Math.PI * 2);
      g.fill();
    }
    const mark = (sec, color, w) => {
      if (sec === null || sec === undefined) return;
      const sx = sec % this.grid, sy = Math.floor(sec / this.grid);
      g.strokeStyle = color;
      g.lineWidth = w;
      g.strokeRect(ox + sx * s, oy + sy * s, s, s);
      g.lineWidth = 1;
    };
    mark(this.hover, 'rgba(255,255,255,0.6)', 1);
    mark(this.selected, '#5cc8e8', 2);
  }

  sectorAt(e) {
    const r = this.canvas.getBoundingClientRect();
    const p = this.toWorld(e.clientX - r.left, e.clientY - r.top);
    const sx = Math.floor(p.x), sy = Math.floor(p.y);
    if (sx < 0 || sy < 0 || sx >= this.grid || sy >= this.grid) return null;
    return sy * this.grid + sx;
  }

  move(e) {
    if (!this.data) return;
    const sec = this.sectorAt(e);
    if (sec !== this.hover) { this.hover = sec; this.draw(); }
    const n = sec === null ? 0 : this.data.counts[sec];
    this.showTip(e, sec === null ? '' : `SEC-${String(sec).padStart(4, '0')} · ${n} ${n === 1 ? 'System' : 'Systeme'}`);
  }

  click(e) {
    const sec = this.sectorAt(e);
    if (sec !== null && this.data.counts[sec] > 0) {
      this.selected = sec;
      this.draw();
      this.onSelect?.(sec);
    }
  }

  focus(sec, zoom = 4) {
    const sx = sec % this.grid, sy = Math.floor(sec / this.grid);
    this.view.zoom = zoom;
    this.view.x = this.grid / 2 - (sx + 0.5);
    this.view.y = this.grid / 2 - (sy + 0.5);
    this.draw();
  }
}

/** Sektorkarte: Sternsysteme mit Position, Sternklasse und Markierungen. */
export class SectorMap extends BaseMap {
  constructor(container, { onSelect } = {}) {
    super(container);
    this.onSelect = onSelect;
    this.data = null;
    this.selected = null;
    this.maxZoom = 4;
  }

  set(data, selected = null) {
    this.data = data;
    this.selected = selected;
    this.view = { zoom: 1, x: 0, y: 0 };
    this.draw();
  }

  scale() { return Math.min(this.w, this.h) * 0.86 * this.view.zoom; }
  origin() {
    const s = this.scale();
    return { ox: this.w / 2 - s / 2 + this.view.x * s, oy: this.h / 2 - s / 2 + this.view.y * s };
  }
  toWorld(mx, my) { const s = this.scale(); const { ox, oy } = this.origin(); return { x: (mx - ox) / s, y: (my - oy) / s }; }

  pos(sys) {
    const s = this.scale(), { ox, oy } = this.origin();
    return { x: ox + (sys.position.x - this.data.x) * s, y: oy + (sys.position.y - this.data.y) * s };
  }

  draw() {
    if (!this.ctx || !this.data) return;
    const g = this.ctx, s = this.scale(), { ox, oy } = this.origin();
    g.clearRect(0, 0, this.w, this.h);
    g.strokeStyle = 'rgba(120,170,220,0.14)';
    g.setLineDash([4, 6]);
    g.strokeRect(ox, oy, s, s);
    g.setLineDash([]);
    for (const sys of this.data.systems) {
      const p = this.pos(sys);
      const cls = sys.star.class;
      const r = { O: 6, B: 5.5, A: 5, F: 4.5, G: 4.2, K: 3.8, M: 3.2, white_dwarf: 2.6, neutron: 2.4, black_hole: 4 }[cls] || 4;
      const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5);
      glow.addColorStop(0, sys.star.color + 'aa');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = glow;
      g.fillRect(p.x - r * 5, p.y - r * 5, r * 10, r * 10);
      if (cls === 'black_hole') {
        g.strokeStyle = '#ffb347';
        g.lineWidth = 1.5;
        g.beginPath(); g.ellipse(p.x, p.y, r * 2, r * 0.8, -0.3, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#000';
        g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
      } else {
        g.fillStyle = sys.star.color;
        g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
      }
      if (sys.binary) { g.fillStyle = sys.star.color; g.beginPath(); g.arc(p.x + r * 1.8, p.y - r, r * 0.55, 0, Math.PI * 2); g.fill(); }
      if (sys.suitable_count > 0) {
        g.strokeStyle = 'rgba(95,211,154,0.85)';
        g.lineWidth = 1.2;
        g.beginPath(); g.arc(p.x, p.y, r + 6, 0, Math.PI * 2); g.stroke();
      }
      if (sys.colonized) {
        g.strokeStyle = '#d9b45a';
        g.beginPath(); g.arc(p.x, p.y, r + 9, 0, Math.PI * 2); g.stroke();
      }
      if (sys.coord === this.selected || sys.coord === this.hover) {
        g.strokeStyle = sys.coord === this.selected ? '#5cc8e8' : 'rgba(255,255,255,.6)';
        g.lineWidth = 1.5;
        g.strokeRect(p.x - r - 10, p.y - r - 10, (r + 10) * 2, (r + 10) * 2);
      }
      g.lineWidth = 1;
      g.fillStyle = sys.known ? 'rgba(214,226,239,0.85)' : 'rgba(138,157,179,0.6)';
      g.font = '11px Segoe UI, sans-serif';
      g.fillText(sys.name || 'Unbekannt', p.x + r + 8, p.y + 4);
    }
  }

  systemAt(e) {
    const r = this.canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null, bd = 18;
    for (const sys of this.data?.systems || []) {
      const p = this.pos(sys);
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d < bd) { bd = d; best = sys; }
    }
    return best;
  }

  move(e) {
    const sys = this.systemAt(e);
    const coord = sys?.coord || null;
    if (coord !== this.hover) { this.hover = coord; this.draw(); }
    this.showTip(e, sys ? `${sys.name || 'Unbekanntes System'} · ${sys.star.class}${sys.planet_count != null ? ' · ' + sys.planet_count + ' Körper' : ''}${sys.suitable_count ? ' · ' + sys.suitable_count + ' geeignet' : ''}` : '');
  }

  click(e) {
    const sys = this.systemAt(e);
    if (sys) { this.selected = sys.coord; this.draw(); this.onSelect?.(sys); }
  }
}
