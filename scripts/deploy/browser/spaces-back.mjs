import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { buildCommit } from '../decision.mjs';

const [, , oldPath, newPath] = process.argv;
const old = resolve(oldPath);
const next = resolve(newPath);
const builds = new Map([old, next].map((root) => [root, buildCommit(readFileSync(resolve(root, 'index.html'), 'utf8'))]));
assert.notEqual(builds.get(old), builds.get(next), 'The trial needs two distinct builds');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let root = old;
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const file = resolve(root, `.${path === '/' ? '/index.html' : path}`);
  if (!file.startsWith(root + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  response.end(readFileSync(file));
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const site = `http://127.0.0.1:${server.address().port}/`;

const code = '1729';
const day = '2026-12-27';
const round = (page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('stp-games.saved') ?? '{}').games?.['gare-en-retard']?.round);
let browser;
try {
  browser = await chromium.launch();
  // The transition job covers the service worker. Use one origin and one storage area across all four page loads.
  const page = await browser.newPage({ locale: 'fr-FR', timezoneId: 'UTC', serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date(`${day}T12:00:00Z`));
  const go = (route) => page.goto(`${site}#/${route}`);
  const button = (name) => page.getByRole('button', { name, exact: true });
  // On a loaded machine a press can come before the page listens: press again until what follows is there.
  const press = (name, next) => expect(async () => {
    if (await next.isVisible()) return;
    await button(name).press('Enter', { timeout: 2_000 });
    await expect(next).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  const panel = page.locator('.n-panel');
  const mode = page.getByRole('checkbox', { name: 'Activer le mode éducatif' });
  await go('');
  await expect(page.locator('a.card').first()).toBeVisible();

  // Seed the earlier release's device data once. Subsequent writes are made by the games and settings pages.
  const learning = {
    version: 1, settings: { on: true, perDay: 30, code }, day, balance: 690, gift: 0, used: 190,
    limits: { settings: { on: true, games: { serpent: { perDay: 10 } } }, today: { day, used: { serpent: 600 } } },
  };
  // The feature is off: the shared count of 0.2.183 must not exist, and no field may move.
  const sameData = async (version) => {
    const kept = await page.evaluate(() => ({ ...localStorage }));
    assert.deepEqual(Object.keys(kept).filter((key) => key.includes('play-count') || key.includes('slot.')), [], `v${version}`);
    // A visit counts the milliseconds played: a counter may move by less than half a second over the whole trial.
    const near = (value) => typeof value === 'number' && !Number.isInteger(value) ? Math.round(value) : value;
    expect(JSON.parse(kept['stp-games.learning'], (_, value) => near(value)), `v${version}`).toMatchObject(learning);
  };
  await page.evaluate((learning) => {
    localStorage.setItem('stp-games.learning', JSON.stringify(learning));
    localStorage.setItem('stp-games.results', JSON.stringify({
      version: 2, results: { flipper: { 'ile-au-tresor/': { best: 1200, won: false, stars: 2 } } },
    }));
  }, learning);
  await go('jeu/gare-en-retard');
  await page.reload();
  await press('Jouer', panel);
  // Leave the opening scene so the saved round has a concrete position to compare on each build.
  await expect(async () => {
    if (!(await round(page))?.position) await button('Courir au quai').press('Enter', { timeout: 2_000 });
    await expect.poll(() => round(page), { timeout: 2_000 }).toMatchObject({ position: expect.any(String) });
  }).toPass({ timeout: 30_000 });
  const saved = await round(page);

  for (const [version, path] of [['0.2.182', old], ['0.2.183', next], ['0.2.182', old], ['0.2.183', next]]) {
    root = path;
    await go('jeu/gare-en-retard');
    await page.reload();
    await expect(page.locator('meta[name="version"]')).toHaveAttribute('content', new RegExp(`^${builds.get(path)} `));
    assert.equal(new URL(page.url()).search, '', 'Spaces stay off throughout the trial');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('stp-games.active-slot')), null);
    await expect(button('Reprendre')).toBeVisible();
    assert.equal((await round(page))?.position, saved.position);
    await press('Reprendre', page.locator('.n-place[aria-current]'));
    await expect(page.locator('.n-place[aria-current]')).toHaveText('La salle d’attente');

    await go('jeu/flipper');
    await expect(page.locator('.g-rank svg')).toHaveCount(2);
    await go('jeu/serpent');
    await expect(page.getByRole('heading', { name: 'C’est fini pour aujourd’hui' })).toBeVisible();

    await go('parents');
    await page.getByLabel('Votre code à 4 chiffres').fill(code);
    await press('Valider', mode);
    await expect(mode).toBeChecked();
    await expect(page.getByText('En réserve : 11 minutes.', { exact: true })).toBeVisible();
    await expect(page.getByText('Utilisées aujourd’hui : 3 minutes sur 30.', { exact: true })).toBeVisible();
    await press('Ajuster et voir le temps de chaque jeu', page.locator('.limits-games'));
    const serpent = page.locator('.limits-games > li').filter({ has: page.getByRole('heading', { name: 'Serpent', exact: true }) });
    await expect(serpent.getByText('Aujourd’hui : 10 minutes', { exact: true })).toBeVisible();
    await expect(serpent.getByLabel(/Par jour/)).toHaveValue('10');
    await sameData(version);
    assert.deepEqual(errors, []);
    console.log(`v${version} (${builds.get(path)}): saved round, stars, minutes, daily limits and parent code verified`);
  }

  // A second pass with a gift, which would have opened the game limited above.
  learning.gift = 300;
  await page.evaluate((data) => localStorage.setItem('stp-games.learning', JSON.stringify(data)), learning);
  for (const [version, path] of [['0.2.182', old], ['0.2.183', next], ['0.2.182', old], ['0.2.183', next]]) {
    root = path;
    await go('jeu/serpent');
    await page.reload();
    await expect(page.locator('meta[name="version"]')).toHaveAttribute('content', new RegExp(`^${builds.get(path)} `));
    await expect(button('Jouer')).toBeVisible();
    await go('parents');
    await page.getByLabel('Votre code à 4 chiffres').fill(code);
    await press('Valider', mode);
    await expect(mode).toBeChecked();
    await sameData(version);
    assert.deepEqual(errors, []);
    console.log(`v${version} (${builds.get(path)}): the gift and every counter are unchanged`);
  }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
