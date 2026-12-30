import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

let site;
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

// levels.ts: 131/.../.1. and 3.2/2../.23.
// The solver gives one bridge per pair below. The 2D tray has rim 0,
// so flatEye uses centers of the 352/3-unit cells from gridIn(upright.board).
const levelOne = [
  [188 / 3, 413 / 3],
  [180, 413 / 3],
  [892 / 3, 413 / 3],
  [180, 1117 / 3],
];
const bridges = [
  [0, 1],
  [1, 2],
  [1, 3],
];
const levelTwoFirst = levelOne[0];

let browser;
try {
  if (!root || !fs.existsSync(path.join(root, 'index.html'))) {
    throw new Error('Usage: node bridges-next.mjs <built site folder>');
  }
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  site = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ timeout: 20_000 });
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    isMobile: true,
    locale: 'fr-FR',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  page.setDefaultNavigationTimeout(15_000);

  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
  const start = page.locator('main.g-start');
  const selected = (name, value) => start.locator(`input[name="${name}"][value="${value}"]:checked`);
  const stage = page.locator('main.play .stage');
  const board = stage.locator('.board');
  const canvas = stage.getByRole('img', { name: 'Plateau du jeu Ponts et îlots', exact: true });
  const capsule = page.locator('.play-bar .g-capsule-name');
  const level = (n) => capsule.filter({ hasText: new RegExp(`^Niveau ${n}$`) });
  const tapIsland = async ([x, y]) => {
    await board.waitFor();
    const box = await board.boundingBox();
    const surface = await canvas.boundingBox();
    if (!box || !surface) throw new Error('The board or canvas has no screen bounds');
    await canvas.tap({
      position: {
        x: box.x - surface.x + (x * box.width) / 360,
        y: box.y - surface.y + (y * box.height) / 528,
      },
    });
  };

  step = 'start level 1 in 2D';
  await page.goto(site + '#/jeu/ponts-et-ilots', { waitUntil: 'domcontentloaded' });
  await selected('niveau', '1').waitFor({ state: 'attached' });
  await page.waitForTimeout(600);
  await button('Réglages', start).tap();
  await start
    .locator('label')
    .filter({ has: page.locator('input[name="vue"][value="2d"]') })
    .tap();
  await selected('vue', '2d').waitFor({ state: 'attached' });
  await button('Jouer', start).tap();
  await level(1).waitFor();
  await canvas.waitFor();
  check(step, true);

  step = 'solve level 1 with canvas taps';
  for (const [a, b] of bridges) {
    await tapIsland(levelOne[a]);
    await tapIsland(levelOne[b]);
  }
  const dock = page.locator('.end-rung .rung-dock');
  await page.getByText('Niveau 1 réussi', { exact: true }).waitFor();
  check(step, true);

  step = 'the dock shows Niveau suivant, Rejouer and Niveaux';
  const next = button('Niveau suivant', dock);
  await Promise.all(
    [next, button('Rejouer', dock), button('Niveaux', dock)].map((control) => control.waitFor()),
  );
  check(step, true);

  step = 'tap Niveau suivant and see Niveau 2 in the capsule';
  await page.waitForTimeout(600);
  await next.tap();
  await level(2).waitFor();
  await dock.waitFor({ state: 'hidden' });
  check(step, true);

  step = 'level 2 responds to a canvas tap';
  const status = page.locator('.play #message .status');
  // Selecting an island verifies input without leaving a round to resume on reload.
  await tapIsland(levelTwoFirst);
  await status
    .filter({ hasText: /^Départ choisi\. Ligne 1, colonne 1\. Ligne 1, colonne 1\s*:\s*0 pont sur 3\./ })
    .waitFor({ state: 'attached' });
  check(step, true);

  step = 'reloading preselects level 2 on the start page';
  await page.reload({ waitUntil: 'domcontentloaded' });
  await button('Jouer', start).waitFor();
  await selected('niveau', '2').waitFor({ state: 'attached' });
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
