// Asked by Sentropic (26 Dec) for the one line added to the worker: once it is installed, /api/ and /auth/ are never served from a cache nor kept in one, and a solo game still opens offline.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
const [, , NEW] = process.argv;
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
let off = false,
  hits = { api: 0, auth: 0 };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, site).pathname);
  if (off) {
    q.socket.destroy();
    return;
  }
  if (p.startsWith('/api/')) {
    hits.api++;
    r.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    r.end(`{"code":"unauthenticated","hit":${hits.api}}`);
    return;
  }
  if (p.startsWith('/auth/')) {
    hits.auth++;
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    r.end(`<title>auth</title><p>AUTHPAGE ${hits.auth}</p>`);
    return;
  }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(NEW, p);
  if (!f.startsWith(NEW) || !fs.existsSync(f)) {
    r.writeHead(404);
    r.end();
    return;
  }
  r.writeHead(200, {
    'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  r.end(fs.readFileSync(f));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
site = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
let failed = 0,
  passed = 0;
const check = (name, ok, more = '') => {
  ok ? passed++ : failed++;
  console.log(ok ? 'ok    ' : 'FAILED', name, more);
  return ok;
};
try {
  const c = await browser.newContext({
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    isMobile: true,
    locale: 'fr-FR',
  });
  const p = await c.newPage();
  await p.goto(site);
  await p.locator('a.card').first().waitFor();
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
  check('the worker controls the page', true);
  const get = (u) =>
    p.evaluate(async (u) => {
      try {
        const r = await fetch(u);
        return r.status + ' ' + (await r.text());
      } catch {
        return 'no answer';
      }
    }, u);
  const a1 = await get('/api/games/v1/me'),
    a2 = await get('/api/games/v1/me');
  check('me is asked of the server each time', a1.includes('"hit":1') && a2.includes('"hit":2'), a2);
  const s1 = await get('/auth/session'),
    s2 = await get('/auth/session');
  check(
    'auth is asked of the server each time',
    s1.includes('AUTHPAGE 1') && s2.includes('AUTHPAGE 2'),
    s2.slice(0, 60),
  );
  const n = await c.newPage();
  await n.goto(site + 'auth/login?return_to=%2F');
  check('a visit to /auth/ shows the server page, not the app', (await n.content()).includes('AUTHPAGE'));
  await n.close();
  const kept = await p.evaluate(async () => {
    const out = [];
    for (const k of await caches.keys())
      for (const q of await (await caches.open(k)).keys())
        if (/^\/(api|auth)(\/|$)/.test(new URL(q.url).pathname)) out.push(q.url);
    return out;
  });
  check('no cache keeps anything of /api/ or /auth/', kept.length === 0, kept.join(' '));
  await p.evaluate(() => {
    location.hash = '#/jeu/serpent';
  });
  await p.getByRole('button', { name: 'Jouer', exact: true }).waitFor({ timeout: 15000 });
  await p.waitForTimeout(3000);
  off = true;
  check('offline, me has no answer from a cache', (await get('/api/games/v1/me')) === 'no answer');
  check('offline, auth has no answer from a cache', (await get('/auth/session')) === 'no answer');
  const q = await c.newPage();
  await q.goto(site + '#/jeu/serpent');
  const b = q.getByRole('button', { name: 'Jouer', exact: true });
  const opens = await b.waitFor({ timeout: 20000 }).then(
    () => true,
    () => false,
  );
  if (opens) {
    await q.waitForTimeout(600);
    await b.tap();
  }
  check(
    'offline, the solo game opens and starts',
    opens &&
      (await q
        .locator('canvas')
        .first()
        .waitFor({ timeout: 15000 })
        .then(
          () => true,
          () => false,
        )),
  );
} catch (e) {
  check('the trial ran to its end', false, e.message.split('\n')[0]);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `${failed} FAILED ${passed} passed` : `ALL PASSED ${passed}`);
process.exit(failed ? 1 : 0);
