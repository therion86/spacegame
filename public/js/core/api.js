// API-Client für /api/v1 mit CSRF-Schutz, Idempotenzschlüsseln und Serverzeitabgleich.

let csrf = null;
let clockOffset = 0; // Serverzeit (Weltzeit) − lokale Zeit

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details || {};
  }
}

export function idemKey() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function request(method, path, body, { idempotent = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && csrf) headers['X-CSRF-Token'] = csrf;
  if (idempotent) headers['Idempotency-Key'] = idempotent === true ? idemKey() : idempotent;
  let res;
  try {
    res = await fetch('/api/v1' + path, {
      method, headers, credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new ApiError(0, 'NETWORK', 'Server nicht erreichbar.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* leer */ }
  if (!res.ok) {
    const err = data?.error || {};
    if (err.code === 'CSRF_INVALID') await api.session();
    throw new ApiError(res.status, err.code || 'HTTP_' + res.status, err.message || 'Unbekannter Fehler', err.details);
  }
  // Weltzeit abgleichen, falls mitgeliefert
  const t = data?.time?.server_time ?? data?.world?.time?.server_time;
  if (typeof t === 'number') syncClock(t);
  return data;
}

export function syncClock(serverMs) {
  const offset = serverMs - Date.now();
  // Glätten, um Sprünge durch Netzwerklatenz zu vermeiden
  clockOffset = Math.abs(offset - clockOffset) > 2000 ? offset : clockOffset * 0.7 + offset * 0.3;
}
export function serverNow() { return Date.now() + clockOffset; }

export const api = {
  async session() {
    const s = await request('GET', '/session');
    csrf = s.csrf_token;
    return s;
  },
  meta: () => request('GET', '/meta'),
  worlds: () => request('GET', '/worlds'),
  createWorld: (data) => request('POST', '/worlds', data, { idempotent: true }),
  world: (id) => request('GET', `/worlds/${id}`),
  deleteWorld: (id) => request('DELETE', `/worlds/${id}`),
  found: (id, coord, colony_name) => request('POST', `/worlds/${id}/found`, { coord, colony_name }, { idempotent: true }),
  galaxies: (id) => request('GET', `/worlds/${id}/galaxies`),
  galaxy: (id, g) => request('GET', `/worlds/${id}/galaxies/${g}`),
  sector: (id, g, s) => request('GET', `/worlds/${id}/galaxies/${g}/sectors/${s}`),
  system: (id, coord) => request('GET', `/worlds/${id}/system?coord=${encodeURIComponent(coord)}`),
  colony: (id) => request('GET', `/colonies/${id}`),
  buildings: (id) => request('GET', `/colonies/${id}/buildings`),
  build: (colony_id, building_id) => request('POST', '/build-orders', { colony_id, building_id }, { idempotent: true }),
  cancelBuild: (orderId) => request('DELETE', `/build-orders/${orderId}`),
  research: (worldId) => request('GET', `/worlds/${worldId}/research`),
  startResearch: (colony_id, technology_id) => request('POST', '/research-orders', { colony_id, technology_id }, { idempotent: true }),
  cancelResearch: (orderId) => request('DELETE', `/research-orders/${orderId}`),
  shipyard: (colonyId) => request('GET', `/colonies/${colonyId}/shipyard`),
  buildShips: (colony_id, ship_id, quantity) => request('POST', '/ship-orders', { colony_id, ship_id, quantity }, { idempotent: true }),
  cancelShips: (orderId) => request('DELETE', `/ship-orders/${orderId}`),
  fleets: (worldId) => request('GET', `/worlds/${worldId}/fleets`),
  createFleet: (colony_id, name, ships) => request('POST', '/fleets', { colony_id, name, ships }, { idempotent: true }),
  renameColony: (id, name) => request('POST', `/colonies/${id}/rename`, { name }),
  renameTown: (id, slot, name) => request('POST', `/colonies/${id}/towns/${slot}/rename`, { name }),
  renameFleet: (id, name) => request('POST', `/fleets/${id}/rename`, { name }),
  splitFleet: (id, ships, name) => request('POST', `/fleets/${id}/split`, { ships, name }),
  mergeFleet: (id, fleet_id) => request('POST', `/fleets/${id}/merge`, { fleet_id }),
  dissolveFleet: (id) => request('DELETE', `/fleets/${id}`),
  planMission: (id, mission) => request('POST', `/fleets/${id}/mission-plan`, mission),
  launchMission: (id, mission) => request('POST', `/fleets/${id}/missions`, mission, { idempotent: true }),
  recallFleet: (id) => request('POST', `/fleets/${id}/recall`, {}),
  stations: (worldId) => request('GET', `/worlds/${worldId}/stations`),
  station: (id) => request('GET', `/stations/${id}`),
  renameStation: (id, name) => request('POST', `/stations/${id}/rename`, { name }),
  planModule: (id, input) => request('POST', `/stations/${id}/module-plan`, input),
  buildModule: (id, input) => request('POST', `/stations/${id}/modules`, input, { idempotent: true }),
  upgradeModule: (id, moduleId, payer) => request('POST', `/stations/${id}/modules/${moduleId}/upgrade`, { payer }, { idempotent: true }),
  toggleModule: (id, moduleId, enabled) => request('POST', `/stations/${id}/modules/${moduleId}/toggle`, { enabled }),
  demolishModule: (id, moduleId) => request('DELETE', `/stations/${id}/modules/${moduleId}`),
  upgradeStationTier: (id, payer) => request('POST', `/stations/${id}/tier`, { payer }, { idempotent: true }),
  cancelStationOrder: (id, orderId) => request('DELETE', `/stations/${id}/orders/${orderId}`),
  notifications: (id, after = 0) => request('GET', `/worlds/${id}/notifications?after=${after}`),
  markRead: (id) => request('POST', `/worlds/${id}/notifications/read`, {}),
  exportWorld: (id) => request('GET', `/worlds/${id}/export`),
  importWorld: (data) => request('POST', '/worlds/import', data),
  advance: (id, hours) => request('POST', `/worlds/${id}/dev/advance`, { hours }),
};
