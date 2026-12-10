// AETERNIS – Einstiegspunkt der Single-Page-Anwendung.
import { api, ApiError } from './core/api.js';
import { h, clear, toast } from './core/dom.js';
import { mountStarfield } from './render/starfield.js';
import { applyUiScale } from './core/settings.js';
import { renderMenu } from './views/menu.js';
import { renderNewGame, renderSetup } from './views/newgame.js';
import { GameScreen } from './views/game.js';
import { state, navigate, setRouter } from './core/router.js';


const root = document.getElementById('app');

function disposeScreen() {
  state.screen?.dispose?.();
  state.screen = null;
}

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  try {
    if (parts[0] === 'w' && parts[1]) {
      const wid = Number(parts[1]);
      if (state.screen instanceof GameScreen && state.screen.worldId === wid) {
        state.screen.show(parts[2] || 'overview', parts.slice(3));
        return;
      }
      disposeScreen();
      clear(root);
      state.screen = new GameScreen(root, wid);
      await state.screen.init(parts[2] || 'overview', parts.slice(3));
      return;
    }
    disposeScreen();
    clear(root);
    if (parts[0] === 'new') state.screen = await renderNewGame(root);
    else if (parts[0] === 'setup' && parts[1]) state.screen = await renderSetup(root, Number(parts[1]));
    else state.screen = await renderMenu(root);
  } catch (e) {
    console.error(e);
    if (e instanceof ApiError && e.status === 404) {
      toast('Nicht gefunden', e.message, 'error');
      navigate('#/');
      return;
    }
    clear(root);
    root.append(h('div', { class: 'planned-view' },
      h('div', { class: 'h2' }, 'Verbindung gestört'),
      h('div', { class: 'dim' }, e.message || String(e)),
      h('button', { class: 'btn', onclick: () => route() }, 'Erneut versuchen')));
  }
}

async function boot() {
  applyUiScale();
  mountStarfield(document.getElementById('starfield'));
  if (!hasWebGL()) {
    clear(root);
    root.append(h('div', { class: 'planned-view' }, h('div', { class: 'h2' }, 'WebGL nicht verfügbar'), h('div', { class: 'dim' }, 'AETERNIS benötigt einen Desktop-Browser mit WebGL 2.')));
    return;
  }
  try {
    state.session = await api.session();
    state.meta = await api.meta();
  } catch (e) {
    clear(root);
    root.append(h('div', { class: 'planned-view' }, h('div', { class: 'h2' }, 'Server nicht erreichbar'), h('div', { class: 'dim' }, e.message), h('button', { class: 'btn', onclick: () => location.reload() }, 'Neu laden')));
    return;
  }
  root.classList.remove('app-loading');
  setRouter(route);
  window.addEventListener('hashchange', route);
  route();
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch { return false; }
}

boot();
