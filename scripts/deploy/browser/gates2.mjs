// Roll back a browser from the candidate to the previously served release.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from '@playwright/test';
const [, , HEAD, OTHER] = process.argv;
let site;
// A large game comes to the device only when the player asks: the lists of the previous release name them.
const packs = fs
  .readdirSync(path.join(OTHER, 'assets'))
  .filter((name) => /^packs-.*\.json$/.test(name))
  .flatMap((name) => JSON.parse(fs.readFileSync(path.join(OTHER, 'assets', name), 'utf8')).games);
if (!packs.length) throw new Error('No list of games in the previous site');
const largeGames = new Set(packs.filter((pack) => pack.large).map((pack) => pack.id));
console.log('Games downloaded on request:', [...largeGames].join(', ') || 'none');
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
// root: the version online. kept: whose files are still served, as the real site does.
let root = HEAD,
  kept = [HEAD],
  off = false;
const gz = new Map();
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, site).pathname);
  if (p.endsWith('/')) p += 'index.html';
  if (off) {
    q.socket.destroy();
    return;
  }
  const dirs = p.startsWith('/assets/') ? [root, ...kept] : [root];
  const f = dirs.map((d) => path.join(d, p)).find((f) => fs.existsSync(f));
  if (!f) {
    r.writeHead(404, { 'content-type': 'text/html' });
    r.end('<h1>404</h1>');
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
let failed = 0;
const check = (name, ok, ...more) => {
  if (!ok) failed++;
  say(ok ? 'PASSED' : 'FAILED', name, ...more);
};
const text = async (p) =>
  (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 260);
const version = (p) => p.evaluate(() => document.querySelector('meta[name="version"]')?.content);
const idOf = (d) =>
  /<meta name="version" content="([^"]*)"/.exec(fs.readFileSync(d + '/index.html', 'utf8'))[1];
const see = async (p, name) => {
  say('   sees', name, '|', await version(p), '|', await text(p));
};
const names = (d) => new Set(fs.readdirSync(d + '/assets'));
const go = (p, hash) =>
  p.evaluate((h) => {
    location.hash = h;
  }, hash);
const appears = (l, ms = 12000) =>
  l
    .first()
    .waitFor({ timeout: ms })
    .then(
      () => true,
      () => false,
    );
const button = (p, name) => p.getByRole('button', { name, exact: true });
const watch = (p, name) => p.on('pageerror', (e) => check('page error in ' + name, false, e.message));
const PARENTS = { name: 'Réglages des parents' };
try {
  // HEAD is installed, rounds are kept, then the site goes back to OTHER
  const a = idOf(HEAD),
    b = idOf(OTHER);
  say('from', a, 'back to', b);
  const c = await browser.newContext(phone);
  const p = await c.newPage();
  watch(p, 'A');
  await p.goto(site);
  await appears(p.locator('a.card'));
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  check('installed with the new version', (await version(p)) === a);
  const start = async (p, id) => {
    await go(p, '#/jeu/' + id);
    const ok = await appears(button(p, 'Jouer'));
    if (ok) {
      await p.waitForTimeout(900);
      await button(p, 'Jouer').tap();
      await appears(p.locator('canvas'));
      await p.waitForTimeout(1200);
    }
    return ok;
  };
  const store = (p) =>
    p.evaluate(() =>
      Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('stp-games.'))),
    );
  const round = (s) => JSON.parse(s['stp-games.saved'] ?? '{}').games?.['gare-en-retard']?.round;
  // a story kept in the middle, by its own buttons
  await start(p, 'gare-en-retard');
  for (let i = 0; i < 30 && !round(await store(p)); i++) {
    const all = p.locator('.n-panel button:visible');
    const k = await all.count();
    if (!k) {
      await p.waitForTimeout(500);
      continue;
    }
    const labels = await all.allTextContents();
    let at = labels.findIndex((l) => l.trim() === 'Continuer');
    if (at < 0) at = i % k;
    await all
      .nth(at)
      .tap({ timeout: 3000 })
      .catch(() => {});
    await p.waitForTimeout(700);
  }
  await see(p, 'story-in-progress');
  // a level of a game of tiles, by its hints: its own entry
  await go(p, '#/');
  await p.waitForTimeout(800);
  await start(p, 'dernier-pion');
  const box = await p.locator('canvas').first().boundingBox();
  // The upright hint target in the released layout (src/tiles/layout.ts).
  const hint = { x: 314.25 / 360, y: 499 / 528 };
  for (let i = 0; i < 14 && !(await store(p))['stp-games.dernier-pion']; i++) {
    await p.touchscreen.tap(box.x + box.width * hint.x, box.y + box.height * hint.y);
    await p.waitForTimeout(900);
  }
  await see(p, 'tiles');
  await go(p, '#/');
  await p.waitForTimeout(1200);
  const before = await store(p);
  say('kept on the device:', Object.keys(before).join(' '));
  check('a round of the story is kept', !!round(before));
  check('the levels of the tiles are kept', !!before['stp-games.dernier-pion']);
  const q = await c.newPage();
  watch(q, 'B');
  await q.goto(site);
  await appears(q.locator('a.card'));
  check('a round is open in a second tab', await start(q, 'serpent'));
  // the way back
  root = OTHER;
  kept = [HEAD, OTHER];
  await p.bringToFront();
  for (let i = 0; i < 45 && (await version(p).catch(() => a)) === a; i++) {
    await p.waitForTimeout(1000);
    if (i % 10 === 4) await p.reload().catch(() => {});
  }
  await p.waitForTimeout(2500);
  check('the page goes back to the previous version', (await version(p)) === b, await version(p));
  await see(p, 'back-catalogue');
  check(
    'the round in the other tab stays',
    (await version(q)) === a && (await q.locator('canvas').first().isVisible()),
  );
  await see(q, 'other-tab');
  const files = names(OTHER);
  const mix = async (when) => {
    const used = await p.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((e) => new URL(e.name).pathname)
        .filter((n) => n.startsWith('/assets/')),
    );
    const strange = [...new Set(used)].filter((f) => !files.has(f.replace('/assets/', '')));
    check(
      'no file of the other version in the page, ' + when,
      used.length > 0 && strange.length === 0,
      used.length + ' files',
      strange.join(' '),
    );
  };
  const now = await store(p);
  check(
    'the kept entries are unchanged',
    JSON.stringify(round(now)) === JSON.stringify(round(before)) &&
      now['stp-games.dernier-pion'] === before['stp-games.dernier-pion'],
  );
  const resume = async (when) => {
    await go(p, '#/jeu/gare-en-retard');
    check('the story offers « Reprendre », ' + when, await appears(button(p, 'Reprendre')));
    await see(p, 'resume-' + when);
    await p.waitForTimeout(900);
    await button(p, 'Reprendre').tap();
    check('the story goes on, ' + when, await appears(p.locator('.n-panel')));
    await p.waitForTimeout(800);
    await see(p, 'story-' + when);
    await go(p, '#/');
    await p.waitForTimeout(800);
  };
  await resume('online');
  await go(p, '#/parents');
  check('the parents page, online', await appears(p.getByRole('heading', PARENTS)));
  await mix('online');
  off = true;
  await go(q, '#/jeu/reversi');
  check('the tab still on the newer version opens another game, offline', await appears(button(q, 'Jouer')));
  await go(q, '#/parents');
  check('and the parents page, offline', await appears(q.getByRole('heading', PARENTS)));
  await q.close();
  await go(p, '#/');
  await p.reload();
  check('the catalogue, offline', (await appears(p.locator('a.card'))) && (await version(p)) === b);
  await p.waitForTimeout(13000);
  await resume('offline');
  await go(p, '#/parents');
  check('the parents page, offline', await appears(p.getByRole('heading', PARENTS)));
  await go(p, '#/');
  await p.waitForTimeout(500);
  const list = await p.evaluate(() => [
    ...new Map(
      [...document.querySelectorAll('a.card')].map((e) => [
        e.getAttribute('href').split('/').pop(),
        e.querySelector('h3').textContent.trim(),
      ]),
    ),
  ]);
  const bad = [];
  const titled = (title) =>
    p
      .waitForFunction((t) => document.querySelector('h1')?.textContent.includes(t), title, { timeout: 8000 })
      .then(
        () => true,
        () => false,
      );
  const shown = new Set(list.map(([id]) => id));
  const unseen = [...largeGames].filter((id) => !shown.has(id));
  check('the catalogue shows the large games', list.length > 0 && unseen.length === 0, unseen.join(' '));
  // The large games come last: their download needs the network, which could bring what another game misses.
  const order = [...list].sort(([x], [y]) => largeGames.has(x) - largeGames.has(y));
  for (const [id, title] of order) {
    await go(p, '#/jeu/' + id);
    if (largeGames.has(id)) {
      // Offline, a large game that is not on the device says so. Downloaded once, it opens offline like the others.
      const download = p.getByRole('button', { name: /^(Télécharger|Reprendre) \(/ });
      const offered = (await titled(title)) && (await appears(download, 15000));
      check(`large game ${id}: offline and not downloaded, its page offers the download`, offered);
      off = false;
      // A page that has just come ignores a press for a moment (SETTLE_MS), against a second tap.
      await p.waitForTimeout(900);
      if (offered) await download.tap();
      check(`large game ${id}: downloaded on request`, offered && (await appears(button(p, 'Jouer'), 120000)));
      off = true;
      await p.reload();
    }
    const h = await titled(title);
    if (!h || !(await appears(p.getByRole('button', { name: /^(Jouer|Reprendre)$/ }), 8000))) bad.push(id);
  }
  check(`every game offline: ${list.length - bad.length} of ${list.length}`, list.length > 0 && bad.length === 0, bad.join(' '));
  await mix('offline');
  const stored = await p.evaluate(async () =>
    Promise.all(
      (await caches.keys()).map(async (k) => [
        k,
        (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname),
      ]),
    ),
  );
  for (const [k, l] of stored)
    say(
      'cache',
      k,
      l.length,
      'files, not of this version:',
      l.filter((f) => f.startsWith('/assets/') && !files.has(f.replace('/assets/', ''))).length,
    );
  check(
    'only the files of this version are left on the device',
    stored.every(([, l]) =>
      l.every((f) => !f.startsWith('/assets/') || files.has(f.replace('/assets/', ''))),
    ),
  );
} catch (e) {
  failed++;
  say('STOPPED', e.stack.split('\n').slice(0, 3).join(' '));
}
say(failed ? `${failed} FAILED` : 'ALL PASSED');
await browser.close();
server.close();
server.closeAllConnections();
process.exitCode = failed ? 1 : 0;
