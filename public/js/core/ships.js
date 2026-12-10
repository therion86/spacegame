// Reine Hilfsfunktionen zum Schiffbau (ohne DOM/Netzwerk, testbar unter Node).

/** Anzahl Schiffe eines Werftauftrags, die zum Zeitpunkt `now` fertig sind – wie der Server rechnet. */
export function deliveredAt(order, now) {
  if (now <= order.start_at) return order.delivered;
  return Math.max(order.delivered, Math.min(order.quantity, Math.floor((now - order.start_at) / order.unit_ms)));
}
