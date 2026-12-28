import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

let site;
const game = 'bocaux-de-sable';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

let passed = 0;
let failed = 0;
let step = 'start the trial';
const check = (name, ok, detail = '') => {
  if (ok) passed++;
  else failed++;
  console.log(ok ? 'ok    ' : 'FAILED', name, detail);
};
const finish = () => {
  console.log(failed ? `${failed} FAILED ${passed} passed` : `ALL PASSED ${passed}`);
  process.exit(failed ? 1 : 0);
};
const deadline = setTimeout(() => {
  check(step, false, '140 s trial deadline exceeded');
  finish();
}, 140_000);

const built = process.argv[2];
const root = built && path.resolve(built);
let apiHits = 0;
let authHits = 0;
const server = http.createServer((request, response) => {
  let pathname = decodeURIComponent(new URL(request.url, site).pathname);
  if (pathname.startsWith('/api/')) {
    response.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ code: 'unauthenticated', hit: ++apiHits }));
    return;
  }
  if (pathname.startsWith('/auth/')) {
    response.writeHead(200, { 'content-type': types['.html'], 'cache-control': 'no-store' });
    response.end(`<title>auth</title><p>AUTHPAGE ${++authHits}</p>`);
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.join(root, pathname);
  if (path.relative(root, file).startsWith('..') || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'content-type': types[path.extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  response.end(fs.readFileSync(file));
});

const modes = [
  { name: 'Moyen', value: 'hauts', firstJar: 'Bocal 1, 5/5 : traits, pois, pois, pois, pois' },
  { name: 'Difficile', value: 'secrets', firstJar: 'Bocal 1, 5/5 : pois, traits, caché, pois, pois' },
  { name: 'Facile', value: 'plage', firstJar: 'Bocal 1, 4/4 : traits, pois, pois, pois' },
];
// Easy level 1 (aaab/bbba//). Pour 1 → 3, then 2 → 1.
// Logical touch coordinates are the centers of the hit areas from plan(upright, 4).
const easyTaps = [
  [92, 218],
  [92, 389],
  [268, 218],
  [92, 218],
];

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const start = (page) => page.locator('main.g-start');
const radio = (name, value) => `input[name="${name}"][value="${value}"]`;
const choice = (scope, name, value) =>
  scope.locator('label').filter({ has: scope.page().locator(radio(name, value)) });
const selected = (scope, name, value) => scope.locator(`${radio(name, value)}:checked`);
const level = (page, n) =>
  page.locator('.play-bar .g-capsule-name').filter({ hasText: new RegExp(`^Niveau ${n}$`) });
const map = (page) => start(page).locator('.g-level-map');
const wonTile = (page, n) => choice(map(page), 'niveau', n).locator('.g-tick');

let browser;
const newContext = () =>
  browser.newContext({
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    isMobile: true,
    locale: 'fr-FR',
  });
const openGame = async (context) => {
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  page.setDefaultNavigationTimeout(15_000);
  await page.goto(`${site}#/jeu/${game}`, { waitUntil: 'domcontentloaded' });
  await map(page).waitFor();
  return page;
};

try {
  if (!root || !fs.existsSync(path.join(root, 'index.html'))) {
    throw new Error('Usage: node sand-modes.mjs <built site folder>');
  }
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  site = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ timeout: 20_000 });

  const descriptions = [];
  let easyPage;
  let easyCanvas;
  for (const { name, value, firstJar } of modes) {
    step = `${name} level 1 has the expected first jar`;
    const context = await newContext();
    const page = await openGame(context);
    const form = start(page);
    await page.waitForTimeout(600);
    await form.locator(radio('chapitre', value)).tap();
    await selected(form, 'chapitre', value).waitFor({ state: 'attached' });
    await selected(map(page), 'niveau', 1).waitFor({ state: 'attached' });
    await button(form, 'Réglages').tap();
    await form.locator(radio('vue', '2d')).tap();
    await selected(form, 'vue', '2d').waitFor({ state: 'attached' });
    await button(form, 'Jouer').tap();
    await level(page, 1).waitFor();
    const canvasSelector = 'main.play .stage canvas';
    const canvas = page.locator(canvasSelector);
    // GameCanvas focuses the board after attaching its input handlers.
    await page.locator(`${canvasSelector}:focus`).waitFor();

    // Move off the initial jar and back to read the actual layers announced by the game.
    const status = page.locator('main.play #message .status');
    await canvas.press('ArrowRight');
    await status.filter({ hasText: /^Bocal 2,/ }).waitFor({ state: 'attached' });
    await canvas.press('ArrowLeft');
    const description = status.filter({ hasText: /^Bocal 1,/ });
    const actual = (await description.textContent()).replaceAll('\u00a0', ' ').trim();
    descriptions.push(actual);
    check(step, actual === firstJar, actual);

    if (value === 'plage') {
      easyPage = page;
      easyCanvas = canvas;
    } else {
      await context.close();
    }
  }
  check('the three boards differ', new Set(descriptions).size === modes.length);

  step = 'solve Facile level 1 with real canvas taps';
  const board = easyPage.locator('main.play .stage .board');
  await board.waitFor();
  const box = await board.boundingBox();
  const surface = await easyCanvas.boundingBox();
  if (!box || !surface) throw new Error('The board or canvas has no screen bounds');
  for (const [x, y] of easyTaps) {
    await easyCanvas.tap({
      position: {
        x: box.x - surface.x + (x * box.width) / 360,
        y: box.y - surface.y + (y * box.height) / 528,
      },
    });
  }
  await easyPage.getByRole('heading', { name: 'Niveau 1 réussi', exact: true }).waitFor();
  check(step, true);

  step = 'the win bar shows Niveau suivant, Rejouer and Niveaux';
  const dock = easyPage.locator('.end-rung .rung-dock');
  const next = button(dock, 'Niveau suivant');
  await Promise.all(
    [next, button(dock, 'Rejouer'), button(dock, 'Niveaux')].map((control) => control.waitFor()),
  );
  check(step, true);

  step = 'tap Niveau suivant and see Niveau 2 in the capsule';
  await easyPage.waitForTimeout(600);
  await next.tap();
  await level(easyPage, 2).waitFor();
  check(step, true);

  step = 'reload with Facile level 2 selected and level 1 ticked on the map';
  await easyPage.reload({ waitUntil: 'domcontentloaded' });
  await selected(start(easyPage), 'chapitre', 'plage').waitFor({ state: 'attached' });
  await selected(map(easyPage), 'niveau', 2).waitFor({ state: 'attached' });
  await wonTile(easyPage, 1).waitFor();
  check(step, true);

  step = 'the old 75-flag save shows Facile level 2 as won';
  const legacy = await newContext();
  // Flag 0 was the first beach board, now Facile level 2 (levels.ts legacySlot).
  const oldSave = { version: 1, games: { [game]: { progress: '1' + '0'.repeat(74) } } };
  await legacy.addInitScript(
    ({ origin, oldSave }) => {
      if (location.origin === origin) localStorage.setItem('stp-games.saved', JSON.stringify(oldSave));
    },
    { origin: new URL(site).origin, oldSave },
  );
  const oldPage = await openGame(legacy);
  await wonTile(oldPage, 2).waitFor();
  check(step, true);
} catch (error) {
  check(step, false, error.message.split('\n')[0]);
} finally {
  try {
    await browser?.close();
  } catch (error) {
    check('close the browser', false, error.message.split('\n')[0]);
  }
  if (server.listening) server.close();
  clearTimeout(deadline);
}
finish();
