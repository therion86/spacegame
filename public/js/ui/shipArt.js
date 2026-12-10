// Prozedurale Schiffssilhouetten (Seitenansicht) je Schiffsform aus config/ships → visual.shape.
// Linienstil wie die Gebäudeillustrationen, Akzente in der Imperiumsfarbe. Ausschließlich eigene Formen.

const pal = { line: '#7fb2d8', dim: '#36536f', glow: '#5cc8e8', hull: '#13243a', engine: '#ffb45c' };
const safe = (c, fallback) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : fallback);

/** Triebwerksflamme am Heck (x = Düsenmitte). */
const flame = (x, y, r = 4, len = 14) =>
  `<path d="M${x} ${y - r}q-${len} ${r} 0 ${2 * r}" fill="rgba(255,180,92,.25)" stroke="${pal.engine}"/><circle cx="${x}" cy="${y}" r="${r * 0.45}" fill="#fff3d6"/>`;
const windows = (n, x0, y, dx, color = pal.glow) => {
  let s = '';
  for (let i = 0; i < n; i++) s += `<rect x="${x0 + i * dx}" y="${y}" width="3" height="2" fill="${color}"/>`;
  return s;
};

const shapes = {
  probe(acc) {
    return flame(52, 50, 3, 10)
      + `<path d="M52 46h40l14 4-14 4H52z" fill="${pal.hull}" stroke="${pal.line}"/>`
      + `<path d="M74 46l-8-16h6l10 16M74 54l-8 16h6l10-16" fill="none" stroke="${pal.dim}"/>`
      + `<rect x="62" y="26" width="16" height="5" fill="rgba(92,200,232,.15)" stroke="${pal.glow}"/><rect x="62" y="69" width="16" height="5" fill="rgba(92,200,232,.15)" stroke="${pal.glow}"/>`
      + `<path d="M106 50h10" stroke="${acc}"/><circle cx="118" cy="50" r="2.5" fill="none" stroke="${acc}"/>`;
  },
  scout(acc) {
    return flame(36, 50, 4, 14)
      + `<path d="M36 44h50l34 6-34 6H36z" fill="${pal.hull}" stroke="${pal.line}"/>`
      + `<path d="M50 44l18-14h14l-6 14M50 56l18 14h14l-6-14" fill="${pal.hull}" stroke="${pal.line}"/>`
      + `<path d="M92 47l18 3-18 3z" fill="rgba(92,200,232,.25)" stroke="${pal.glow}"/>`
      + `<path d="M40 50h44" stroke="${acc}" stroke-width="2"/>` + windows(4, 56, 46.5, 7);
  },
  freighter(acc) {
    let s = flame(26, 44, 5, 14) + flame(26, 58, 5, 14)
      + `<path d="M26 38h14v26H26z" fill="${pal.hull}" stroke="${pal.line}"/>`
      + `<path d="M40 48h82l12 3-12 3H40z" fill="${pal.hull}" stroke="${pal.line}"/>`;
    for (let i = 0; i < 4; i++) s += `<rect x="${46 + i * 17}" y="${32}" width="14" height="14" fill="${pal.hull}" stroke="${acc}"/><rect x="${46 + i * 17}" y="${56}" width="14" height="14" fill="${pal.hull}" stroke="${acc}"/>`;
    return s + `<path d="M122 45h10l6 6-6 6h-10z" fill="rgba(92,200,232,.15)" stroke="${pal.glow}"/>`;
  },
  constructor(acc) {
    let s = flame(22, 50, 6, 16)
      + `<path d="M22 40h20v20H22z" fill="${pal.hull}" stroke="${pal.line}"/>`
      + `<path d="M42 36h70v28H42z" fill="${pal.hull}" stroke="${pal.line}"/>`
      + `<path d="M112 40l16 4v12l-16 4z" fill="${pal.hull}" stroke="${pal.line}"/>`;
    // Kräne und Gerüst
    s += `<path d="M58 36V18h40M98 18v10M92 28h12" fill="none" stroke="${acc}"/><path d="M58 64v14h32M90 78v-6" fill="none" stroke="${acc}"/>`;
    for (let i = 0; i < 6; i++) s += `<path d="M${46 + i * 11} 36l5 28" stroke="${pal.dim}"/>`;
    return s + windows(4, 52, 48, 14) + `<circle cx="120" cy="50" r="2" fill="${pal.glow}"/>`;
  },
  colony(acc) {
    let s = flame(16, 44, 5, 16) + flame(16, 56, 5, 16)
      + `<path d="M16 38h18v24H16z" fill="${pal.hull}" stroke="${pal.line}"/>`
      + `<path d="M34 46h96l10 4-10 4H34z" fill="${pal.hull}" stroke="${pal.line}"/>`;
    // Rotierender Habitatring und Kuppeln mit Grün
    s += `<ellipse cx="70" cy="50" rx="10" ry="30" fill="none" stroke="${pal.line}"/><ellipse cx="70" cy="50" rx="6" ry="24" fill="none" stroke="${pal.dim}"/>`;
    s += `<path d="M90 46a10 10 0 0 1 20 0" fill="rgba(143,207,106,.2)" stroke="#8fcf6a"/><path d="M90 54a10 10 0 0 0 20 0" fill="rgba(143,207,106,.2)" stroke="#8fcf6a"/>`;
    s += `<path d="M40 50h22M78 50h50" stroke="${acc}" stroke-width="1.6"/>`;
    return s + `<path d="M130 47l10 3-10 3z" fill="rgba(92,200,232,.25)" stroke="${pal.glow}"/>`;
  },
};

/**
 * SVG-Markup einer Schiffssilhouette.
 * @param {{shape?: string}} visual Darstellungsparameter aus der Konfiguration
 * @param {string} color Imperiumsfarbe (#rrggbb)
 */
export function shipArt(visual, color) {
  const fn = shapes[visual?.shape] || shapes.probe;
  const acc = safe(color, '#d9b45a');
  return `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-width="1.2">
    <defs><radialGradient id="sg" cx="55%" cy="45%" r="70%"><stop offset="0" stop-color="#1c3a5c" stop-opacity=".45"/><stop offset="1" stop-color="#050a14" stop-opacity="0"/></radialGradient></defs>
    <rect width="160" height="100" fill="url(#sg)"/>${fn(acc)}</svg>`;
}
