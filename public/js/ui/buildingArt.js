// Prozedurale technische Illustrationen je Gebäudetyp. Höhere Stufen erzeugen sichtbar
// mehr Struktur (zusätzliche Türme, Module, Lichter). Ausschließlich eigene Formen.

const pal = { line: '#7fb2d8', dim: '#36536f', glow: '#5cc8e8', warm: '#f0b44c', ground: '#16263a' };

function lights(n, x0, y0, dx, color = pal.glow) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<rect x="${x0 + i * dx}" y="${y0}" width="2" height="2" fill="${color}"/>`;
  return s;
}

const art = {
  hq(l) {
    const tiers = Math.min(5, 1 + Math.floor(l / 3));
    let s = '';
    for (let i = 0; i < tiers; i++) {
      const w = 44 - i * 7, y = 74 - i * 10;
      s += `<rect x="${50 - w / 2}" y="${y}" width="${w}" height="10" fill="${pal.ground}" stroke="${pal.line}"/>` + lights(Math.floor(w / 6), 50 - w / 2 + 3, y + 4, 6);
    }
    return s + `<path d="M50 ${74 - tiers * 10} v-14" stroke="${pal.line}"/><circle cx="50" cy="${60 - tiers * 10}" r="2.5" fill="${pal.warm}"/>`;
  },
  mine(l) {
    const shafts = Math.min(4, 1 + Math.floor(l / 4));
    let s = `<path d="M8 84h84" stroke="${pal.dim}"/>`;
    for (let i = 0; i < shafts; i++) {
      const x = 22 + i * 18;
      s += `<path d="M${x - 8} 84l8-34 8 34" fill="none" stroke="${pal.line}"/><path d="M${x - 5} 72h10M${x - 3} 62h6" stroke="${pal.dim}"/><circle cx="${x}" cy="48" r="4" fill="none" stroke="${pal.glow}"/>`;
    }
    return s + `<path d="M14 84q36-18 72 0" fill="none" stroke="${pal.dim}" stroke-dasharray="2 3"/>`;
  },
  crystalmine(l) {
    let s = `<path d="M8 84h84" stroke="${pal.dim}"/>`;
    const n = Math.min(6, 2 + Math.floor(l / 3));
    for (let i = 0; i < n; i++) {
      const x = 16 + i * 13, hgt = 18 + ((i * 7) % 13) + Math.min(l, 10);
      s += `<path d="M${x} 84l5-${hgt}l5 ${hgt}z" fill="rgba(127,214,240,.18)" stroke="#7fd6f0"/>`;
    }
    return s + `<rect x="30" y="74" width="40" height="10" fill="${pal.ground}" stroke="${pal.line}"/>`;
  },
  pump(l) {
    const tanks = Math.min(4, 1 + Math.floor(l / 4));
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/><path d="M10 78h80" stroke="#4f9ee8" stroke-dasharray="4 3"/>`;
    for (let i = 0; i < tanks; i++) s += `<rect x="${16 + i * 18}" y="50" width="14" height="28" rx="7" fill="${pal.ground}" stroke="#4f9ee8"/>`;
    return s + `<path d="M50 50V30h20" fill="none" stroke="${pal.line}"/>`;
  },
  gas(l) {
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/>`;
    const n = Math.min(4, 1 + Math.floor(l / 4));
    for (let i = 0; i < n; i++) s += `<circle cx="${22 + i * 19}" cy="66" r="9" fill="${pal.ground}" stroke="#e0a8ff"/><path d="M${22 + i * 19} 57V40" stroke="${pal.line}"/>`;
    return s + `<path d="M14 40h${n * 19}" stroke="${pal.line}"/>`;
  },
  refinery(l) {
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/><rect x="18" y="56" width="36" height="28" fill="${pal.ground}" stroke="${pal.line}"/>`;
    const n = Math.min(4, 1 + Math.floor(l / 4));
    for (let i = 0; i < n; i++) s += `<rect x="${60 + i * 8}" y="${36 - i * 3}" width="5" height="${48 + i * 3}" fill="${pal.ground}" stroke="${pal.line}"/><circle cx="${62.5 + i * 8}" cy="${32 - i * 3}" r="2" fill="${pal.warm}" opacity=".7"/>`;
    return s + lights(5, 22, 64, 6, pal.warm);
  },
  solar(l) {
    const rows = Math.min(4, 1 + Math.floor(l / 3));
    let s = `<path d="M6 86h88" stroke="${pal.dim}"/>`;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 4; c++) {
        const x = 12 + c * 20 + r * 2, y = 74 - r * 13;
        s += `<path d="M${x} ${y}l14-6 6 6-14 6z" fill="rgba(92,200,232,.15)" stroke="${pal.glow}"/>`;
      }
    }
    return s;
  },
  geothermal(l) {
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/><path d="M20 84q30 14 60 0" fill="none" stroke="${pal.warm}" opacity=".6"/>`;
    const n = Math.min(3, 1 + Math.floor(l / 5));
    for (let i = 0; i < n; i++) s += `<path d="M${26 + i * 22} 84V58l8-6 8 6v26" fill="${pal.ground}" stroke="${pal.line}"/><path d="M${34 + i * 22} 50q-4-8 0-14 4-6 0-12" fill="none" stroke="#9ab" opacity=".5"/>`;
    return s;
  },
  fusion(l) {
    return `<path d="M6 86h88" stroke="${pal.dim}"/><circle cx="50" cy="56" r="24" fill="${pal.ground}" stroke="${pal.line}"/><ellipse cx="50" cy="56" rx="14" ry="5" fill="none" stroke="${pal.glow}"/><circle cx="50" cy="56" r="4" fill="#fff6d0"/><path d="M26 80h48" stroke="${pal.line}"/>` + (l > 5 ? `<circle cx="50" cy="56" r="30" fill="none" stroke="${pal.dim}" stroke-dasharray="3 4"/>` : '');
  },
  synth(l) {
    const n = Math.min(4, 1 + Math.floor(l / 4));
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/>`;
    for (let i = 0; i < n; i++) s += `<rect x="${14 + i * 19}" y="44" width="12" height="40" rx="6" fill="${pal.ground}" stroke="#a68cff"/><path d="M${20 + i * 19} 52v24" stroke="#a68cff" opacity=".5"/>`;
    return s + `<path d="M14 40h${n * 19 - 7}" stroke="${pal.line}"/>`;
  },
  farm(l) {
    const domes = Math.min(4, 1 + Math.floor(l / 3));
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/>`;
    for (let i = 0; i < domes; i++) s += `<path d="M${12 + i * 20} 84a9 9 0 0 1 18 0" fill="rgba(143,207,106,.15)" stroke="#8fcf6a"/>`;
    return s;
  },
  foundry(l) {
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/><path d="M14 84V58l14-8v8l14-8v8l14-8v34z" fill="${pal.ground}" stroke="${pal.line}"/>`;
    s += `<rect x="64" y="${Math.max(22, 40 - l)}" width="8" height="${84 - Math.max(22, 40 - l)}" fill="${pal.ground}" stroke="${pal.line}"/>`;
    return s + lights(4, 18, 72, 9, pal.warm);
  },
  chipfab(l) {
    let s = `<rect x="18" y="44" width="64" height="40" fill="${pal.ground}" stroke="${pal.line}"/><rect x="38" y="54" width="24" height="20" fill="none" stroke="#5ce0b8"/>`;
    for (let i = 0; i < 5; i++) s += `<path d="M${40 + i * 5} 54v-5M${40 + i * 5} 74v5" stroke="#5ce0b8"/>`;
    return s + `<path d="M6 84h88" stroke="${pal.dim}"/>` + (l > 3 ? lights(8, 22, 48, 7) : '');
  },
  lab(l) {
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/><path d="M20 84V60h44v24" fill="${pal.ground}" stroke="${pal.line}"/><path d="M28 60a14 14 0 0 1 28 0" fill="none" stroke="${pal.line}"/>`;
    s += `<path d="M74 84V${Math.max(26, 48 - l * 2)}" stroke="${pal.line}"/><circle cx="74" cy="${Math.max(24, 46 - l * 2)}" r="5" fill="none" stroke="${pal.glow}"/>`;
    return s + lights(5, 26, 72, 7);
  },
  shipyard(l) {
    // Orbitales Montagegerüst mit Schiffsrumpf; höhere Stufen: mehr Docks und Kräne
    const docks = Math.min(3, 1 + Math.floor(l / 5));
    let s = '';
    for (let i = 0; i < docks; i++) {
      const y = 30 + i * 22;
      s += `<path d="M14 ${y}h72M14 ${y + 16}h72" stroke="${pal.dim}"/>`;
      for (let x = 14; x <= 86; x += 12) s += `<path d="M${x} ${y}v16" stroke="${pal.dim}"/>`;
      s += `<path d="M26 ${y + 5}h40l10 3-10 3H26z" fill="${pal.ground}" stroke="${pal.line}"/>` + lights(3, 34, y + 7, 9);
    }
    s += `<path d="M86 ${30 - 10}v${docks * 22 + 6}" stroke="${pal.line}"/><path d="M86 20h-18v6" fill="none" stroke="${pal.warm}"/>`;
    return s + `<circle cx="86" cy="18" r="2" fill="${pal.warm}"/>`;
  },
  warehouse(l) {
    const stacks = Math.min(5, 1 + Math.floor(l / 2));
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/>`;
    for (let i = 0; i < stacks; i++) {
      const x = 10 + (i % 5) * 16;
      s += `<rect x="${x}" y="64" width="14" height="20" fill="${pal.ground}" stroke="${pal.line}"/><path d="M${x} 74h14" stroke="${pal.dim}"/>`;
    }
    return s;
  },
  tanks(l) {
    const n = Math.min(5, 1 + Math.floor(l / 2));
    let s = `<path d="M6 84h88" stroke="${pal.dim}"/>`;
    for (let i = 0; i < n; i++) s += `<ellipse cx="${16 + i * 16}" cy="70" rx="7" ry="14" fill="${pal.ground}" stroke="${pal.line}"/>`;
    return s;
  },
};

export function buildingArt(asset, level = 1) {
  const fn = art[asset] || art.hq;
  const l = Math.max(1, level);
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-width="1.2">
    <defs><radialGradient id="g" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="#1c3a5c" stop-opacity=".5"/><stop offset="1" stop-color="#050a14" stop-opacity="0"/></radialGradient></defs>
    <rect width="100" height="100" fill="url(#g)"/>${fn(l)}</svg>`;
}
