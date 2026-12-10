// Dezentes, statisches Sternenfeld im Hintergrund (Canvas 2D, einmalig gezeichnet).
export function mountStarfield(root) {
  const canvas = document.createElement('canvas');
  root.append(canvas);
  const draw = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);
    const bg = g.createRadialGradient(w * 0.7, h * 0.35, 0, w * 0.7, h * 0.35, Math.max(w, h));
    bg.addColorStop(0, '#0a1526');
    bg.addColorStop(0.5, '#050b16');
    bg.addColorStop(1, '#020409');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // Nebelschleier
    let seed = 42;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 6; i++) {
      const x = rnd() * w, y = rnd() * h, r = 200 + rnd() * 500;
      const neb = g.createRadialGradient(x, y, 0, x, y, r);
      const hue = rnd() < 0.5 ? '70,110,190' : '120,80,170';
      neb.addColorStop(0, `rgba(${hue},0.05)`);
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = neb;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const n = Math.floor((w * h) / 1600);
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h;
      const m = rnd();
      const size = m > 0.995 ? 1.6 : m > 0.97 ? 1.1 : 0.6;
      const a = 0.25 + rnd() * 0.6;
      const tint = rnd();
      g.fillStyle = tint < 0.15 ? `rgba(255,210,170,${a})` : tint < 0.3 ? `rgba(170,200,255,${a})` : `rgba(230,236,245,${a})`;
      g.beginPath();
      g.arc(x, y, size, 0, Math.PI * 2);
      g.fill();
    }
  };
  draw();
  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 200); });
}
