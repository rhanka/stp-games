import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from '@playwright/test';
const [, , OLD, NEW] = process.argv;
let site;
const TYPES = {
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
let root = OLD,
  mode = 'on',
  left = 8,
  interrupted = false;
const oldAssets = new Set(fs.readdirSync(path.join(OLD, 'assets')));
const fewNewAssets = fs.readdirSync(path.join(NEW, 'assets')).filter((name) => !oldAssets.has(name)).length <= 8;
// A large game comes to the device only when the player asks: the published lists name them.
const packs = fs
  .readdirSync(path.join(NEW, 'assets'))
  .filter((name) => /^packs-.*\.json$/.test(name))
  .flatMap((name) => JSON.parse(fs.readFileSync(path.join(NEW, 'assets', name), 'utf8')).games);
if (!packs.length) throw new Error('No list of games in the new site');
const largeGames = new Set(packs.filter((pack) => pack.large).map((pack) => pack.id));
console.log('Games downloaded on request:', [...largeGames].join(', ') || 'none');
const gz = new Map();
const asked = [];
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, site).pathname);
  if (p.endsWith('/')) p += 'index.html';
  const cut = mode === 'cut' && (fewNewAssets ? p === '/sw.js' : p.startsWith('/assets/') && --left < 0);
  if (cut) interrupted = true;
  if (mode === 'off' || cut) {
    q.socket.destroy();
    return;
  }
  asked.push(p);
  const f = path.join(root, p);
  if (path.relative(root, f).startsWith('..') || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) {
    r.writeHead(404);
    r.end();
    return;
  }
  const e = path.extname(f);
  let b = fs.readFileSync(f);
  const h = {
    'content-type': TYPES[e] ?? 'application/octet-stream',
    'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  if (/html|js|css|json|manifest|svg/.test(e)) {
    if (!gz.has(f)) gz.set(f, zlib.gzipSync(b));
    b = gz.get(f);
    h['content-encoding'] = 'gzip';
  }
  r.writeHead(200, h);
  r.end(b);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
site = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const phone = {
  viewport: { width: 360, height: 640 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  locale: 'fr-FR',
};
const say = (...a) => console.log(new Date().toISOString().slice(14, 23), ...a);
const version = (p) => p.evaluate(() => document.querySelector('meta[name="version"]')?.content);
const text = async (p) =>
  (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 230);
const see = async (p, name) => {
  say(name, '| version', await version(p), '|', await text(p));
};
let failed = 0;
const check = (name, ok) => {
  say(ok ? 'PASSED' : 'FAILED', name);
  if (!ok) failed++;
};
try {
  const c = await browser.newContext(phone);
  const watch = (p, n) => {
    p.on('pageerror', (e) => check(`page error in ${n}: ${e.message}`, false));
    p.on('framenavigated', (f) => {
      if (f === p.mainFrame()) say('navigated', n, f.url());
    });
  };
  const open = async (p, id, start = true) => {
    await p.evaluate((h) => {
      location.hash = h;
    }, `#/jeu/${id}`);
    if (!start) await p.waitForTimeout(400);
    const b = p.getByRole('button', { name: 'Jouer', exact: true });
    const ok = await b.waitFor({ timeout: 15000 }).then(
      () => true,
      () => false,
    );
    if (!ok) {
      say('NOT OPEN', id, await text(p));
      return false;
    }
    if (start) {
      await p.waitForTimeout(900);
      await b.tap();
      await p.locator('canvas').first().waitFor({ timeout: 10000 });
      await p.waitForTimeout(900);
    }
    return true;
  };
  const a = await c.newPage();
  watch(a, 'A');
  await a.goto(site);
  await a.locator('a.card').first().waitFor();
  await a.evaluate(() => navigator.serviceWorker.ready);
  await a.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
  await see(a, '1-old-first-visit');
  const oldVersion = await version(a);
  check('the old round starts', await open(a, 'serpent'));
  await see(a, '2-old-round');
  // Interrupt the worker download for small releases, or the asset installation after eight files.
  root = NEW;
  mode = 'cut';
  const beforeCut = asked.length;
  const b = await c.newPage();
  watch(b, 'B');
  await b.goto(site);
  await b.locator('a.card').first().waitFor();
  await b.waitForTimeout(6000);
  check('a request for the new build was interrupted', interrupted);
  say('requests served during the cut:', asked.length - beforeCut);
  mode = 'off';
  check('the second tab still uses the old version during the cut', (await version(b)) === oldVersion);
  await see(b, '3-second-tab-during-cut-update');
  await see(a, '4-round-during-cut-update');
  check('the second tab opens sudoku offline', await open(b, 'sudoku'));
  await see(b, '5-old-game-offline-during-update');
  // connection back
  mode = 'on';
  await b.evaluate(() => {
    location.hash = '#/';
  });
  await b.waitForTimeout(500);
  await b.bringToFront();
  for (let i = 0; i < 40 && (await version(b).catch(() => 0)) === (await version(a)); i++) {
    await b.waitForTimeout(1000);
    if (i % 8 === 3) await b.reload().catch(() => {});
  }
  await b.waitForTimeout(1500);
  const newVersion = /<meta name="version" content="([^"]+)"/.exec(
    fs.readFileSync(path.join(NEW, 'index.html'), 'utf8'),
  )[1];
  check('the second tab uses the candidate after the connection returns', (await version(b)) === newVersion);
  check(
    'the old tab retains its build and round',
    (await version(a)) === oldVersion && (await a.locator('canvas').first().isVisible()),
  );
  await see(b, '6-second-tab-after-update');
  await see(a, '7-old-round-after-update');
  // the child goes on with the old round, then loses the connection
  const touch = await c.newCDPSession(a);
  const swipe = async (dx, dy) => {
    const box = await a.locator('canvas').first().boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 5; i++)
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * i) / 5, y: y + (dy * i) / 5 }],
      });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const again = a.getByRole('button', { name: 'Rejouer', exact: true });
  const resume = a.getByRole('button', { name: 'Reprendre', exact: true });
  const playOn = async (name) => {
    await a.bringToFront();
    await a.waitForTimeout(800);
    if (await resume.isVisible().catch(() => false)) {
      say('the round was paused, "Reprendre" is tapped');
      await resume.tap();
      await a.waitForTimeout(800);
    }
    const before = await a.locator('canvas').first().screenshot();
    await swipe(0, -90);
    await a.waitForTimeout(500);
    await swipe(90, 0);
    await a.waitForTimeout(350);
    const after = await a.locator('canvas').first().screenshot();
    say(name, 'the board has moved:', !before.equals(after));
    await see(a, name);
    const ended = await again.waitFor({ timeout: 20000 }).then(
      () => true,
      () => false,
    );
    say(name, 'round ends with "Rejouer":', ended);
    await see(a, name + '-end');
    return ended;
  };
  const one = await playOn('7b-old-round-played-on');
  mode = 'off';
  await a.waitForTimeout(500);
  if (one) {
    await a.waitForTimeout(900);
    await again.tap();
    await a.waitForTimeout(1200);
    await playOn('7c-old-second-round-offline');
  }
  await b.bringToFront();
  check('the updated tab opens draughts offline', await open(b, 'dames'));
  await see(b, '8-new-3d-game-offline');
  await b.evaluate(() => {
    location.hash = '#/parents';
  });
  await b.waitForTimeout(2500);
  await see(b, '9-new-parents-offline');
  check('the old tab opens reversi offline', await open(a, 'reversi'));
  await see(a, '10-old-tab-other-game-offline');
  await a.evaluate(() => {
    location.hash = '#/parents';
  });
  await a.waitForTimeout(2000);
  await see(a, '11-old-tab-parents-offline');
  await a.close();
  await b.evaluate(() => {
    location.hash = '#/';
  });
  await b.reload();
  await b.locator('a.card').first().waitFor();
  await b.waitForTimeout(13000);
  await see(b, '12-new-alone-offline-reloaded');
  check('the updated build reloads offline', (await version(b)) === newVersion);
  const list = await b.evaluate(async () => [
    ...new Map(
      [...document.querySelectorAll('a.card')].map((e) => [
        e.getAttribute('href').split('/').pop(),
        e.querySelector('h3').textContent.trim(),
      ]),
    ),
  ]);
  const ids = list.map(([id]) => id);
  const names = new Map(list);
  const bad = [];
  const large = ids.filter((id) => largeGames.has(id));
  const downloadOf = (p) => p.getByRole('button', { name: /^(Télécharger|Reprendre) \(/ });
  for (const id of ids) {
    if (largeGames.has(id)) continue;
    const ok = await open(b, id, false);
    const h = await b.locator('h1').first().textContent();
    if (!ok || !h.includes(names.get(id))) bad.push([id, h]);
  }
  // Offline, a large game that is not on the device says so. Downloaded once, it opens offline after a reload.
  for (const id of large) {
    await b.evaluate((h) => {
      location.hash = h;
    }, `#/jeu/${id}`);
    const offered = await downloadOf(b).waitFor({ timeout: 15000 }).then(
      () => true,
      () => false,
    );
    check(`large game ${id}: offline and not downloaded, its page offers the download`, offered);
    mode = 'on';
    // A page that has just come ignores a press for a moment (SETTLE_MS), against a second tap.
    await b.waitForTimeout(900);
    if (offered) await downloadOf(b).tap();
    const came =
      offered &&
      (await b
        .getByRole('button', { name: 'Jouer', exact: true })
        .waitFor({ timeout: 120000 })
        .then(
          () => true,
          () => false,
        ));
    check(`large game ${id}: downloaded on request`, came);
    mode = 'off';
    await b.reload();
    const stays = came && (await open(b, id, false));
    const h = await b.locator('h1').first().textContent();
    if (!stays || !h.includes(names.get(id))) bad.push([id, h]);
  }
  check(
    `all games offline after the update: ${ids.length - bad.length} of ${ids.length} offer "Jouer"`,
    ids.length > 0 && bad.length === 0,
  );
  if (bad.length) say('Games that did not open:', bad);
  say(
    'caches',
    JSON.stringify(
      await b.evaluate(async () =>
        Promise.all(
          (await caches.keys()).map(async (k) => [k, (await (await caches.open(k)).keys()).length]),
        ),
      ),
    ),
  );
  // a first visit straight on the parents' page of the new build, then on the old one is not needed
  await c.close();
  mode = 'on';
} catch (error) {
  check(error.message, false);
}
await browser.close();
server.close();
server.closeAllConnections();
process.exitCode = failed ? 1 : 0;
