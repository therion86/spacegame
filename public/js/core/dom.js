// Kleine DOM-Hilfen. Texte werden immer über textContent gesetzt (XSS-sicher).

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v; // nur für statische, vertrauenswürdige Inhalte (SVG-Icons)
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

let toastRoot = null;
export function toast(title, body = '', kind = 'info', ms = 4200) {
  if (!toastRoot) {
    toastRoot = h('div', { id: 'toasts' });
    document.body.append(toastRoot);
  }
  const t = h('div', { class: `toast ${kind}` }, h('div', { class: 't-title' }, title), body ? h('div', { class: 'dim' }, body) : null);
  toastRoot.append(t);
  setTimeout(() => t.remove(), ms);
}

export function modal(title, content, actions = []) {
  return new Promise((resolve) => {
    const close = (v) => { back.remove(); resolve(v); };
    const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(null); } },
      h('div', { class: 'modal panel' },
        h('div', { class: 'panel-head' }, title),
        h('div', { class: 'panel-body' }, content,
          h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '16px' } },
            actions.map((a) => h('button', { class: `btn ${a.class || ''}`, onclick: () => close(a.value) }, a.label)))),
      ));
    document.body.append(back);
  });
}

export function confirmDialog(title, text, okLabel = 'Bestätigen', danger = false) {
  return modal(title, h('p', { class: 'dim' }, text), [
    { label: 'Abbrechen', value: false, class: 'ghost' },
    { label: okLabel, value: true, class: danger ? 'danger' : 'primary' },
  ]);
}

/**
 * Dialog zum Umbenennen. Bleibt bei einer abgelehnten Eingabe offen und zeigt den Grund.
 * @param {string} title @param {string} value aktueller Name
 * @param {(name: string) => Promise<void>} save
 * @param {{hint?: string, reset?: boolean}} o reset: Schaltfläche, die einen leeren Namen übergibt (erzeugter Name)
 */
export function renameDialog(title, value, save, { hint, reset = false } = {}) {
  const input = h('input', { type: 'text', class: 'input', maxlength: 40, value, 'aria-label': title, style: { width: '100%' } });
  const error = h('div', { class: 'bad', style: { marginTop: '8px' } });
  const close = () => back.remove();
  const submit = async (name, generated = false) => {
    if (!generated && name.trim().length < 2) { error.textContent = 'Der Name muss 2–40 Zeichen lang sein.'; return; }
    try { await save(name); close(); } catch (e) { error.textContent = e.message; }
  };
  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } },
    h('form', { class: 'modal panel rename-dialog', onsubmit: (e) => { e.preventDefault(); submit(input.value); }, onkeydown: (e) => { if (e.key === 'Escape') close(); } },
      h('div', { class: 'panel-head' }, title),
      h('div', { class: 'panel-body' }, input, hint ? h('p', { class: 'faint', style: { margin: '8px 0 0' } }, hint) : null, error,
        h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '16px' } },
          reset ? h('button', { type: 'button', class: 'btn ghost', onclick: () => submit('', true) }, 'Ursprünglicher Name') : null,
          h('button', { type: 'button', class: 'btn ghost', onclick: close }, 'Abbrechen'),
          h('button', { type: 'submit', class: 'btn primary' }, 'Umbenennen')))));
  document.body.append(back);
  input.focus();
  input.select();
  return back;
}

/** Führt fn aus, sobald der Browser untätig ist (Fallback: nächster Tick). */
export function whenIdle(fn) {
  if (typeof window.requestIdleCallback === 'function') return window.requestIdleCallback(fn, { timeout: 250 });
  return setTimeout(fn, 1);
}
