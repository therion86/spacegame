// End-to-End: echtes Frontend gegen echte API (Docker-Stack). Keine Mocks.
import { test, expect } from '@playwright/test';

test('Neues Spiel → freie Heimatweltwahl → Gründung → Gebäudebau', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('/');
  await expect(page.getByRole('button', { name: /Neues Spiel/ })).toBeVisible();
  await page.screenshot({ path: 'screenshots/01-menu.png' });

  await page.getByRole('button', { name: /Neues Spiel/ }).click();
  await page.getByLabel('Spielstand').fill('E2E ' + Date.now());
  await page.getByLabel('Name des Imperiums').fill('Union der Prüfer');
  await page.screenshot({ path: 'screenshots/02-new-game.png' });
  await page.getByRole('button', { name: /Universum erzeugen/ }).click();

  await expect(page).toHaveURL(/#\/setup\/\d+/);
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.screenshot({ path: 'screenshots/03-galaxy.png' });

  await page.getByRole('button', { name: 'Geeigneten Startplatz vorschlagen' }).click();
  const found = page.getByRole('button', { name: 'Zivilisation hier gründen' });
  await expect(found).toBeEnabled({ timeout: 60_000 });
  await page.waitForTimeout(1500); // Planetenvorschau rendern lassen
  await page.screenshot({ path: 'screenshots/04-homeworld-choice.png' });
  await found.click();

  await expect(page).toHaveURL(/#\/w\/\d+\/overview/);
  await expect(page.locator('.topbar')).toBeVisible();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'screenshots/05-overview.png' });

  // Nahansicht des Kolonieviertels: Umschalter, Gebäudename unter dem Mauszeiger, zurück in den Orbit
  await page.locator('.view-switch button', { hasText: 'Kolonie' }).click();
  await expect(page.locator('.overview-stage')).toHaveClass(/near/);
  const stageBox = await page.locator('.overview-stage').boundingBox();
  await expect(async () => {
    for (const [x, y] of [[0.5, 0.5], [0.45, 0.45], [0.55, 0.55], [0.4, 0.55], [0.6, 0.45], [0.5, 0.65], [0.5, 0.38]]) {
      await page.mouse.move(stageBox.x + stageBox.width * x, stageBox.y + stageBox.height * y);
      if (await page.locator('.site-tip').isVisible()) break;
    }
    await expect(page.locator('.site-tip')).toContainText(/Stufe 1/, { timeout: 500 });
  }).toPass({ timeout: 45_000 });
  await page.screenshot({ path: 'screenshots/05b-colony.png' });
  // Stadt und Planet umbenennen; ungültige Namen werden im Dialog abgelehnt
  const cityName = page.locator('.town-switch .town-label strong');
  const generated = await cityName.innerText();
  expect(generated.length).toBeGreaterThan(2);
  await page.locator('[data-action="town-rename"]').click();
  await page.locator('.rename-dialog input').fill('x');
  await page.locator('.rename-dialog button[type="submit"]').click();
  await expect(page.locator('.rename-dialog .bad')).toContainText('2–40 Zeichen');
  await page.screenshot({ path: 'screenshots/05c-rename.png' });
  await page.locator('.rename-dialog input').fill('Prüfstadt');
  await page.locator('.rename-dialog button[type="submit"]').click();
  await expect(cityName).toHaveText('Prüfstadt');
  await page.locator('[data-action="planet-rename"]').click();
  await page.locator('.rename-dialog input').fill('Prüfwelt');
  await page.locator('.rename-dialog button[type="submit"]').click();
  await expect(page.locator('.overview-title .h1')).toHaveText('Prüfwelt');
  await expect(page.locator('.colony-chip').first()).toContainText('Prüfwelt');
  await page.locator('.view-switch button', { hasText: 'Orbit' }).click();
  await expect(page.locator('.overview-stage')).not.toHaveClass(/near/);

  // Gebäude
  await page.locator('.nav-item', { hasText: 'Gebäude' }).first().click();
  const card = page.locator('.bcard', { hasText: 'Metallmine' }).first();
  await expect(card).toBeVisible();
  const levelBefore = await card.locator('.b-level').innerText();
  await card.getByRole('button', { name: /Ausbau auf|Errichten/ }).click();
  await expect(card.locator('.b-level')).not.toHaveText(levelBefore);
  await page.screenshot({ path: 'screenshots/06-buildings.png' });

  // Ressourcen-Info beim Überfahren der Baukosten: Name, Vorrat, Wartezeit
  const waiting = page.locator('.bcard', { has: page.locator('.afford-in') }).first();
  const costCard = (await waiting.count()) ? waiting : page.locator('.bcard', { has: page.locator('.costs .c') }).first();
  await costCard.scrollIntoViewIfNeeded();
  await costCard.locator('.costs .c.short, .costs .c').first().hover();
  const tip = page.locator('.res-tip');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('Benötigt');
  await expect(tip).toContainText(/Leistbar in|Genug vorhanden|Nicht erreichbar/);
  await page.screenshot({ path: 'screenshots/06b-cost-tooltip.png' });
  await page.mouse.move(5, 5);
  await expect(tip).toBeHidden();

  // Vorrat gezielt aufbrauchen: Danach zeigt eine Karte „leistbar in …“ und die Info die Wartezeit
  for (let i = 0; i < 3 && !(await page.locator('.afford-in').count()); i++) {
    const kv = page.locator('.bcard', { hasText: 'Kolonieverwaltung' }).first();
    const b = kv.getByRole('button', { name: /Ausbau auf/ });
    if (!(await b.isEnabled())) break;
    const before = await kv.locator('.b-level').innerText();
    await b.click();
    await expect(kv.locator('.b-level')).not.toHaveText(before);
  }
  const waitEl = page.locator('.afford-in', { hasText: /leistbar in|nicht leistbar/ }).first();
  await expect(waitEl).toBeVisible();
  const waitCard = page.locator('.bcard', { has: waitEl });
  await waitCard.locator('.costs .c.short').first().hover();
  await expect(tip).toContainText('Fehlt');
  await expect(tip).toContainText(/Leistbar in|Nicht erreichbar/);
  await page.screenshot({ path: 'screenshots/06c-cost-wait.png' });
  await page.mouse.move(5, 5);

  // Forschung: Technologiebaum mit Verbindungslinien; ohne Labor ist der Einstieg gesperrt
  await page.locator('.nav-item', { hasText: 'Forschung' }).first().click();
  await expect(page.locator('.tech-card[data-tech="basic_science"]')).toBeVisible();
  await expect(page.locator('.tech-card[data-tech="fusion_power"]')).toContainText('Fusionskraftwerk');
  await expect(page.locator('.tech-card[data-tech="basic_science"]')).toContainText('Forschungslabor');
  expect(await page.locator('.tech-lines path').count()).toBeGreaterThan(5);
  await page.screenshot({ path: 'screenshots/06d-research.png' });
  await expect(page.locator('.tech-card[data-tech="space_engineering"]')).toContainText('Orbitalwerft');

  // Orbitalwerft: ohne Raumfahrttechnik gesperrt, Schiffstypen mit Silhouette und Voraussetzungen sichtbar
  await page.locator('.nav-item', { hasText: 'Schiffswerft' }).first().click();
  await expect(page.locator('.shipyard-view .h1')).toHaveText('Orbitalwerft');
  await expect(page.locator('.ship-card[data-ship="probe"]')).toContainText('Erkundungssonde');
  await expect(page.locator('.ship-card[data-ship="colony_ship"]')).toContainText('Kolonisierung');
  expect(await page.locator('.ship-card .art svg').count()).toBe(5);
  await expect(page.locator('.shipyard-view')).toContainText('noch keine Orbitalwerft');
  await page.screenshot({ path: 'screenshots/06e-shipyard.png' });

  // Flotten: ohne Schiffe leer, mit Hinweis auf die Werft
  await page.locator('.nav-item', { hasText: 'Flotten' }).first().click();
  await expect(page.locator('.fleets-view .h1')).toHaveText('Flotten');
  await expect(page.locator('.fleets-view .fleet-empty')).toContainText('Noch keine Flotten');
  await expect(page.locator('.fleets-view')).toContainText('In keinem Hangar warten Schiffe');
  await page.screenshot({ path: 'screenshots/06f-fleets.png' });

  // Raumstationen: freigeschaltet, ohne Station mit Anleitung; Editor verweist zurück
  await page.locator('.nav-item', { hasText: 'Raumstationen' }).first().click();
  await expect(page.locator('.stations-view .h1')).toHaveText('Raumstationen');
  await expect(page.locator('.stations-view')).toContainText('Noch keine Raumstation');
  await page.locator('.nav-item', { hasText: 'Stationseditor' }).first().click();
  await expect(page.locator('.planned-view')).toContainText('Es gibt noch keine Raumstation');
  await page.screenshot({ path: 'screenshots/06g-stations.png' });

  // Sonnensystem- und Galaxieansicht
  await page.locator('.nav-item', { hasText: 'Sonnensystem' }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'screenshots/07-system.png' });
  await page.locator('.nav-item', { hasText: 'Galaxie' }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'screenshots/08-galaxy-ingame.png' });

  // Neu laden: Zustand bleibt erhalten (serverseitig persistiert)
  await page.reload();
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('.colony-chip').first()).toContainText('Prüfwelt');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('API schützt den Heimatplaneten und verlangt CSRF', async ({ request }) => {
  const s = await (await request.get('/api/v1/session')).json();
  const noCsrf = await request.post('/api/v1/worlds', { data: { name: 'x' } });
  expect(noCsrf.status()).toBe(403);
  const fleetNoCsrf = await request.post('/api/v1/fleets', { data: { colony_id: 1, name: 'xx', ships: {} } });
  expect(fleetNoCsrf.status()).toBe(403);
  const worlds = await (await request.get('/api/v1/worlds')).json();
  const active = worlds.worlds.find((w) => w.status === 'active');
  test.skip(!active, 'Kein aktiver Spielstand vorhanden');
  const detail = await (await request.get(`/api/v1/worlds/${active.id}`)).json();
  const colonyId = detail.world.colonies?.[0]?.id ?? detail.colonies?.[0]?.id;
  test.skip(!colonyId, 'Keine Kolonie im Spielstand');
  const r = await request.post(`/api/v1/colonies/${colonyId}/abandon`, { headers: { 'x-csrf-token': s.csrf_token } });
  expect(r.status()).toBe(403);
  expect((await r.json()).error.code).toBe('HOMEWORLD_PROTECTED');
});
