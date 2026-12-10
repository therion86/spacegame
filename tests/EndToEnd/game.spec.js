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

  // Gebäude
  await page.locator('.nav-item', { hasText: 'Gebäude' }).first().click();
  const card = page.locator('.bcard', { hasText: 'Metallmine' }).first();
  await expect(card).toBeVisible();
  const levelBefore = await card.locator('.b-level').innerText();
  await card.getByRole('button', { name: /Ausbau auf|Errichten/ }).click();
  await expect(card.locator('.b-level')).not.toHaveText(levelBefore);
  await page.screenshot({ path: 'screenshots/06-buildings.png' });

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

  expect(errors, errors.join('\n')).toEqual([]);
});

test('API schützt den Heimatplaneten und verlangt CSRF', async ({ request }) => {
  const s = await (await request.get('/api/v1/session')).json();
  const noCsrf = await request.post('/api/v1/worlds', { data: { name: 'x' } });
  expect(noCsrf.status()).toBe(403);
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
