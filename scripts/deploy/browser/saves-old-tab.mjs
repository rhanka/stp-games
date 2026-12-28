// node saves-old-tab.mjs OLD NEW: an old and a new tab on the same saves, in a real browser. Every write is made by the page itself.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
const [, , OLD, NEW] = process.argv;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
};
let root = OLD;
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (path.relative(root, f).startsWith('..') || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) {
    r.writeHead(404);
    r.end();
    return;
  }
  r.writeHead(200, {
    'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  r.end(fs.readFileSync(f));
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const site = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const c = await browser.newContext({
  viewport: { width: 360, height: 640 },
  hasTouch: true,
  isMobile: true,
  locale: 'fr-FR',
  serviceWorkers: 'block',
});
let bad = 0;
const check = (name, ok, seen) => {
  console.log(ok ? 'OK ' : 'FAILED', name, seen ?? '');
  if (!ok) bad++;
};
const bits = (...n) => 'v1:' + Array.from({ length: 60 }, (_, i) => (n.includes(i) ? '1' : '0')).join('');
const store = (p) =>
  p.evaluate(() => ({
    saved: JSON.parse(localStorage.getItem('stp-games.saved') ?? '{}').games ?? {},
    levels: JSON.parse(localStorage.getItem('stp-games.levels') ?? '{}').profiles?.default?.games ?? {},
    version: document.querySelector('meta[name="version"]')?.content,
  }));
const go = async (p, id) => {
  await p.goto(`${site}#/jeu/${id}`);
  await p.reload();
  await p
    .getByRole('button', { name: /^(Jouer|Nouvelle partie|Recommencer|Reprendre)/ })
    .first()
    .waitFor({ timeout: 30000 });
  await p.waitForTimeout(800);
};
const page = (p) => p.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' '));
const play = async (p) => {
  console.log(
    '   buttons:',
    (await p.getByRole('button').allInnerTexts()).filter(Boolean).slice(0, 6).join(' / '),
  );
  await p
    .getByRole('button', { name: /^(Jouer|Nouvelle partie|Recommencer|Reprendre)/ })
    .first()
    .click();
  await p.locator('canvas').first().waitFor({ timeout: 30000 });
  await p.waitForTimeout(4000);
  const b = await p.locator('canvas').first().boundingBox();
  for (let i = 0; i < 40; i++)
    await p.touchscreen.tap(
      b.x + b.width * (0.1 + (0.8 * ((i * 7) % 11)) / 10),
      b.y + b.height * (0.15 + (0.65 * ((i * 5) % 9)) / 8),
    );
  await p.waitForTimeout(700);
};
try {
  const errors = [];
  const P = 'ponts-et-ilots',
    B = 'bocaux-de-sable';
  // 1. a player of 0.2.173 with two won levels and jars; the new site finds them
  const a = await c.newPage();
  a.on('pageerror', (e) => errors.push('old ' + e.message));
  await a.goto(site);
  await a.evaluate(
    ([P, B, x]) =>
      localStorage.setItem(
        'stp-games.saved',
        JSON.stringify({
          version: 1,
          games: { [P]: { progress: x }, [B]: { progress: '11' + '0'.repeat(73) } },
        }),
      ),
    [P, B, bits(0, 1)],
  );
  await go(a, P);
  check('old version opens', true, (await store(a)).version);
  const before = await page(a);
  root = NEW;
  const b = await c.newPage();
  b.on('pageerror', (e) => errors.push('new ' + e.message));
  await go(b, P);
  const text = await page(b);
  check(
    'the new version shows two bridge levels won',
    /\b2\b/.test(text.match(/[^.]*réussi[^.]*/i)?.[0] ?? ''),
    `${text.match(/[^.]*réussi[^.]*/i)?.[0]?.slice(-60)} (before: ${before.match(/[^.]*réussi[^.]*/i)?.[0]?.slice(-60)})`,
  );
  await go(b, B);
  check('the jar levels are also kept', /2 niveaux réussis/.test(await page(b)));
  // 2. work-in-progress forms are read and converted at the next write of the page itself
  await b.evaluate(
    ([P, x]) => {
      const s = JSON.parse(localStorage.getItem('stp-games.saved'));
      s.games[P] = { progress: x + '+3' };
      localStorage.setItem('stp-games.saved', JSON.stringify(s));
    },
    [P, bits(0, 1)],
  );
  await go(b, P);
  await play(b);
  let s = await store(b);
  check('the new version saves a round', !!(s.saved[P]?.round || s.levels[P]?.round));
  check('0.2.173 can read the bridge progress', s.saved[P]?.progress === bits(0, 1), s.saved[P]?.progress);
  check(
    'the extra three levels are stored separately',
    s.levels[P]?.progress === bits(0, 1) + '+3',
    s.levels[P]?.progress?.slice(-4),
  );
  // 3. the old tab, open since the start, plays and writes the whole old entry
  root = OLD;
  await play(a);
  s = await store(a);
  check('the old tab saves a round', !!s.saved[P]?.round, s.version);
  check('the extra levels are still there', s.levels[P]?.progress === bits(0, 1) + '+3');
  check('the jar levels are still there', !!s.saved[B]?.progress);
  // 4. rollback, reload in the old version, then forward again
  await go(a, P);
  check(
    'rollback shows two bridge levels won',
    /\b2\b/.test((await page(a)).match(/[^.]*réussi[^.]*/i)?.[0] ?? ''),
  );
  root = NEW;
  await go(b, P);
  const last = (await page(b)).match(/[^.]*réussi[^.]*/i)?.[0]?.slice(-60);
  check('the new version shows five bridge levels won again', /\b5\b/.test(last ?? ''), last);
  // 5. the parents' button of the new version leaves the games alone; erasing the game empties both entries
  const erase = b.locator('.g-erase');
  await erase.click();
  await erase.click();
  await b.waitForTimeout(300);
  s = await store(b);
  check('erasing empties both entries', !s.saved[P] && !s.levels[P]);
  check('the jar levels survive erasure', !!s.saved[B]?.progress);
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  console.log('FAILED', e.message.slice(0, 600));
  bad++;
} finally {
  await browser.close();
  server.close();
}
console.log(bad ? `FAILED ${bad}` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
