// Gemeinsamer Anwendungszustand und Navigation.
// Eigenes Modul, damit der Einstiegspunkt (app.js?v=…) nie von anderen Modulen importiert
// wird – sonst würde er unter zweiter URL ein zweites Mal ausgeführt.
export const state = { session: null, meta: null, screen: null };

let routeFn = () => {};

export function setRouter(fn) { routeFn = fn; }

export function navigate(hash) {
  if (location.hash === hash) routeFn(); else location.hash = hash;
}
