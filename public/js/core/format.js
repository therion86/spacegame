const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

export function num(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e9) return nf2.format(v / 1e9) + ' Mrd';
  if (a >= 1e6) return nf2.format(v / 1e6) + ' Mio';
  return nf0.format(Math.floor(v));
}
export function dec(v, digits = 1) {
  return digits === 1 ? nf1.format(v) : new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
}
export function rate(v) {
  const s = Math.abs(v) >= 100 ? nf0.format(v) : nf1.format(v);
  return (v > 0 ? '+' : '') + s + '/h';
}
export function pct(v, digits = 0) { return (v * 100).toFixed(digits).replace('.', ',') + ' %'; }
export function signedPct(v) { return (v > 0 ? '+' : '') + Math.round(v * 100) + ' %'; }

export function duration(ms) {
  if (ms === null || ms === undefined) return '–';
  if (ms <= 0) return '0 s';
  let s = Math.ceil(ms / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (d > 0) return `${d} d ${h} h ${m} min`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m > 0) return `${m} min ${String(s).padStart(2, '0')} s`;
  return `${s} s`;
}
export function clockTime(ms) {
  const d = new Date(ms);
  return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
export function dateTime(ms) {
  const d = new Date(ms);
  return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function kelvinToC(k) { return Math.round(k - 273.15); }
