// node shares.mjs NEW OLD : the files that list the files of the games. NEW is the version to put online, OLD the version before.
// Each trial has a host of its own (<name>.localhost), hence its own worker, caches and server state. NEXT is made here from NEW: the same games, other lists of files.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
const [, , NEWDIR, OLDDIR, only = ''] = process.argv;
let port;
const began = Date.now();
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
const say = (...a) => console.log(new Date().toISOString().slice(14, 23), ...a);
let failed = 0,
  passed = 0;
const check = (name, ok, ...more) => {
  if (ok) passed++;
  else failed++;
  say(ok ? 'PASSED' : 'FAILED', name, ...more);
  return ok;
};
const sha = (b) => createHash('sha256').update(b).digest('base64');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (await f()) return true;
    await wait(150);
  }
  return false;
};
// ---- the versions
const metaOf = (html, name) =>
  new RegExp(`<meta name="${name}" content=(?:"([^"]*)"|'([^']*)')`)
    .exec(html)
    ?.slice(1)
    .find((v) => v !== undefined) ?? '';
const listsIn = (meta) =>
  meta.startsWith('{') || !meta ? [] : meta.split(' ').map((p) => p.replace('./', '/'));
function versionIn(dir, over = new Map()) {
  const read = (p) =>
    over.get(p) ??
    (fs.existsSync(path.join(dir, p)) && fs.statSync(path.join(dir, p)).isFile()
      ? fs.readFileSync(path.join(dir, p))
      : null);
  const html = read('/index.html').toString();
  const lists = listsIn(metaOf(html, 'packs'));
  const texts = lists.length
    ? lists.map((p) => read(p)?.toString())
    : [
        metaOf(html, 'packs')
          .replaceAll('&#39;', "'")
          .replaceAll('&quot;', '"')
          .replaceAll('&lt;', '<')
          .replaceAll('&amp;', '&'),
      ];
  const packs = texts.flatMap((t) => JSON.parse(t).games.map((g) => g.id));
  return {
    read,
    html,
    lists,
    id: metaOf(html, 'version'),
    games: packs.filter((i) => !i.includes('/')),
    parts: packs.filter((i) => i.includes('/')),
    worker: read('/sw.js').toString(),
  };
}
function following(v) {
  // other lists, so other names; the page and the worker name them
  const over = new Map();
  let html = v.html.replace(v.id, 'next ' + v.id),
    worker = v.worker.replace(/(const VERSION = ')[^']*/, '$1next00000000');
  for (const p of v.lists) {
    const text = v.read(p).toString() + '\n';
    const h = sha(text);
    const to = `/assets/packs-${h.slice(0, 8).replaceAll('+', '-').replaceAll('/', '_')}.json`;
    over.set(to, Buffer.from(text));
    html = html.replaceAll('.' + p, '.' + to);
    worker = worker.replace(
      new RegExp(p.slice(1).replaceAll('.', '\\.') + '("|\')(,\\s*)("|\')sha256-[^"\']*'),
      (_, a, b, c) => `${to.slice(1)}${a}${b}${c}sha256-${h}`,
    );
  }
  worker = worker.replace(/(["']\.\/["'],\s*["'])sha256-[^"']*/, (_, a) => a + 'sha256-' + sha(html));
  over.set('/index.html', Buffer.from(html));
  over.set('/sw.js', Buffer.from(worker));
  return versionIn(NEWDIR, over);
}
const OLD = versionIn(OLDDIR),
  NEW = versionIn(NEWDIR);
const NEXT = NEW.lists.length ? following(NEW) : null;
const NAMES = new Map([[OLD.id, OLD], [NEW.id, NEW], ...(NEXT ? [[NEXT.id, NEXT]] : [])]);
// ---- the server: `kept` are the versions whose files stay online, as on the real site
const hosts = new Map();
const zipped = new Map();
const zip = (b) => {
  const k = sha(b);
  if (!zipped.has(k)) zipped.set(k, zlib.gzipSync(b));
  return zipped.get(k);
};
const server = http.createServer((q, r) => {
  const h = hosts.get(q.headers.host.split('.')[0]);
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  if (!h) {
    r.writeHead(404);
    r.end();
    return;
  }
  h.asked.push(p);
  h.onAsk?.(p);
  if (h.off || h.refuse?.(p)) {
    q.socket.destroy();
    return;
  }
  const e = path.extname(p);
  const head = {
    'content-type': TYPES[e] ?? 'application/octet-stream',
    'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  const bad = h.fault?.(p);
  if (bad) {
    h.faulty++;
    r.writeHead(bad.status ?? 200, {
      ...head,
      ...(bad.status ? { 'content-type': 'text/html', 'cache-control': 'no-store' } : {}),
    });
    r.end(bad.body);
    return;
  }
  let b = null;
  for (const v of p.startsWith('/assets/') ? [h.root, ...h.kept] : [h.root]) if ((b = v.read(p))) break;
  if (!b) {
    r.writeHead(404, { 'content-type': 'text/html' });
    r.end('<h1>404</h1>');
    return;
  }
  if (/html|js|css|json|manifest|svg/.test(e)) {
    b = zip(b);
    head['content-encoding'] = 'gzip';
  }
  r.writeHead(200, head);
  r.end(b);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
port = server.address().port;
const browser = await chromium.launch();
const phone = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, locale: 'fr-FR' };
// ---- what is done with a page
async function device(name, root) {
  const h = { root, kept: [root], asked: [], faulty: 0, off: false };
  hosts.set(name, h);
  const c = await browser.newContext(phone);
  const p = await c.newPage();
  p.on('pageerror', (e) => say('   page error', name, e.message));
  return { h, c, p, name, site: `http://${name}.localhost:${port}/` };
}
const version = (p) =>
  p.evaluate(() => document.querySelector('meta[name="version"]')?.content).catch(() => null);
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
const play = (p) => p.getByRole('button', { name: /^(Jouer|Reprendre)$/ });
const text = async (p) => (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
async function installed(d, v) {
  await d.p.goto(d.site);
  const ok =
    (await appears(d.p.locator('a.card'))) &&
    (await d.p
      .waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 })
      .then(
        () => true,
        () => false,
      ));
  await d.p.waitForTimeout(1200);
  return ok && (await version(d.p)) === v.id;
}
/** Every entry of every cache, with the hash of its content. */
const stored = (p) =>
  p.evaluate(async () => {
    const all = {};
    for (const k of await caches.keys()) {
      const c = await caches.open(k);
      for (const r of await c.keys()) {
        const b = await (await c.match(r, { ignoreVary: true })).arrayBuffer();
        all[k + ' | ' + new URL(r.url).pathname] = [
          ...new Uint8Array(await crypto.subtle.digest('SHA-256', b)),
        ]
          .slice(0, 8)
          .join('.');
      }
    }
    return all;
  });
const lost = (before, after) => Object.keys(before).filter((k) => after[k] !== before[k]);
const askUpdate = (p) =>
  p
    .evaluate(() =>
      navigator.serviceWorker
        .getRegistration()
        .then((r) => r.update())
        .then(
          () => '',
          (e) => String(e),
        ),
    )
    .catch((e) => e.message);
const worker = (p) =>
  p
    .evaluate(() =>
      navigator.serviceWorker
        .getRegistration()
        .then((r) => ({ installing: !!r.installing, waiting: !!r.waiting, active: !!r.active })),
    )
    .catch(() => ({}));
/** The page and the lists that it has asked for are of one version, and each list in the caches holds what its name says. */
async function tied(d, v, when) {
  const s = await d.p.evaluate(async () => {
    const inCaches = [];
    for (const k of await caches.keys()) {
      const c = await caches.open(k);
      for (const r of await c.keys())
        if (/\/packs-/.test(r.url)) {
          const b = await (await c.match(r, { ignoreVary: true })).arrayBuffer();
          inCaches.push([
            new URL(r.url).pathname,
            btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', b)))).slice(
              0,
              8,
            ),
          ]);
        }
    }
    return {
      version: document.querySelector('meta[name="version"]').content,
      packs: document.querySelector('meta[name="packs"]')?.content ?? '',
      inCaches,
      asked: performance
        .getEntriesByType('resource')
        .map((e) => new URL(e.name).pathname)
        .filter((n) => /\/packs-/.test(n)),
    };
  });
  const asked = [...new Set(s.asked)];
  const wrong = asked.filter((p) => !v.lists.includes(p));
  const false_ = s.inCaches.filter(
    ([p, h]) => !p.includes(`-${h.replaceAll('+', '-').replaceAll('/', '_')}.json`),
  );
  return check(
    `${d.name}: page and lists of one version, ${when}`,
    s.version === v.id &&
      listsIn(s.packs).join() === v.lists.join() &&
      wrong.length === 0 &&
      false_.length === 0 &&
      (v.lists.length === 0 || asked.length === v.lists.length),
    `${s.version}, ${v.lists.length ? `${asked.length} of ${v.lists.length} lists asked for` : 'lists in the page'}`,
    wrong.join(' '),
    false_.join(' '),
  );
}
/** Opens games one after the other: each one must show its own name and « Jouer ». */
async function opens(p, ids, ms = 9000) {
  const bad = [];
  for (const id of ids) {
    await go(p, '#/');
    await p
      .waitForFunction(() => !document.querySelector('.g-dock .g-play'), null, { timeout: 4000 })
      .catch(() => {});
    await go(p, '#/jeu/' + id);
    if (!(await appears(play(p), ms))) bad.push(id);
  }
  await go(p, '#/');
  return bad;
}
async function offline(d, yes) {
  d.h.off = yes;
  await d.c.setOffline(yes);
}
const SOME = OLD.games
  .filter((g) => NEW.games.includes(g))
  .filter((_, i, l) => i % Math.ceil(l.length / 5) === 0);
async function usable(d, v, ids, when) {
  await offline(d, true);
  await d.p.goto(d.site + '#/').catch(() => {});
  await d.p.reload().catch(() => {});
  const cat = await appears(d.p.locator('a.card'));
  const same = (await version(d.p)) === v.id;
  const bad = await opens(d.p, ids);
  check(
    `${d.name}: ${v === OLD ? 'the version before' : 'the version'} is usable offline, ${when}: ${ids.length - bad.length} of ${ids.length} games`,
    cat && same && bad.length === 0,
    await version(d.p),
    bad.join(' '),
  );
}
async function reaches(d, v, ms = 40000) {
  await go(d.p, '#/').catch(() => {});
  await askUpdate(d.p);
  let n = 0;
  return until(async () => {
    if ((await version(d.p)) === v.id) return true;
    if (++n % 40 === 0) await d.p.reload().catch(() => {});
    return false;
  }, ms);
}
// ---- the trials
const trials = [];
const trial = (name, run) => {
  if (!only || only.split(',').some((o) => name.startsWith(o))) trials.push([name, run]);
};
trial('1-names', async () => {
  // on the files alone
  check('1: the page names its lists', NEW.lists.length > 0, NEW.lists.join(' '));
  for (const p of NEW.lists) {
    const b = NEW.read(p);
    const h = b && sha(b);
    check(
      `1: ${p} is named by its content`,
      !!h && p === `/assets/packs-${h.slice(0, 8).replaceAll('+', '-').replaceAll('/', '_')}.json`,
    );
    check(
      `1: the worker holds the whole hash of ${p}`,
      new RegExp(
        p.slice(1).replaceAll('.', '\\.') + `["'],\\s*["']sha256-${h.replace(/[+/=]/g, '\\$&')}["']`,
      ).test(NEW.worker),
    );
  }
  check(
    '1: the worker holds the whole hash of the page that names them',
    new RegExp(
      `["']\\./["'],\\s*["']sha256-${sha(NEW.read('/index.html')).replace(/[+/=]/g, '\\$&')}["']`,
    ).test(NEW.worker),
  );
  check(
    '1: no other list is published',
    fs.readdirSync(NEWDIR + '/assets').filter((f) => f.startsWith('packs-')).length === NEW.lists.length,
  );
  const missing = NEW.lists
    .flatMap((p) => JSON.parse(NEW.read(p)).files)
    .filter(([p, i]) => !NEW.read(p.slice(1)) || !('sha256-' + sha(NEW.read(p.slice(1)))).startsWith(i));
  check(
    '1: every file that they name is there, with that content',
    missing.length === 0,
    missing.map(([p]) => p).join(' '),
  );
});
for (const [label, from, to] of [['before', OLD, NEW], ...(NEXT ? [['next', NEW, NEXT]] : [])])
  trial('1-' + label, async () => {
    const d = await device('t1-' + label, from);
    const { h, p } = d;
    const fresh = new Set(to.lists.filter((f) => !from.lists.includes(f)));
    check(`${d.name}: installed`, (await installed(d, from)) && fresh.size > 0);
    await tied(d, from, 'at the start');
    h.root = to;
    h.kept = [from, to];
    // before the install: the new version is online, and its worker cannot be read
    h.refuse = (f) => f === '/sw.js';
    await p.reload();
    await appears(p.locator('a.card'));
    await p.waitForTimeout(1500);
    await tied(d, from, 'new version online, before the install');
    // during: cut when the list is asked for, then cut once the lists are stored
    for (const [when, after] of [
      ['cut when the list is asked for', false],
      ['cut once the lists have come', true],
    ]) {
      const got = new Set();
      let cut = false,
        refused = 0;
      h.refuse = (f) => {
        if (cut) {
          refused++;
          return true;
        }
        if (fresh.has(f)) {
          if (!after) {
            cut = true;
            refused++;
            return true;
          }
          got.add(f);
          return false;
        }
        if (after) {
          if (got.size === fresh.size) {
            cut = true;
            refused++;
            return true;
          }
          if (f.startsWith('/assets/') && !from.read(f)) {
            if (f.length % 2) {
              refused++;
              return true;
            }
          }
        }
        return false;
      };
      await askUpdate(p);
      const over = await until(async () => {
        const w = await worker(p);
        return refused > 0 && w.active && !w.installing && (!after || got.size === fresh.size);
      });
      await p.waitForTimeout(300);
      const w = await worker(p);
      check(
        `${d.name}: the install was cut (${when}), and nothing waits`,
        over && !w.waiting && !w.installing,
        `${refused} refused`,
        after ? `${got.size} lists served` : '',
      );
      await offline(d, true);
      h.refuse = null;
      await p.reload();
      await appears(p.locator('a.card'));
      await p.waitForTimeout(1200);
      await tied(d, from, 'after the update ' + when);
      const bad = await opens(p, SOME.slice(0, 2));
      check(`${d.name}: games open offline, after the update ${when}`, bad.length === 0, bad.join(' '));
      await offline(d, false);
    }
    // before the activation: a round is open, the new worker waits
    await go(p, '#/jeu/serpent');
    const ready = await appears(play(p));
    await p.waitForTimeout(900);
    await play(p).first().tap();
    const round = ready && (await appears(p.locator('canvas')));
    await askUpdate(p);
    check(
      `${d.name}: a round is open and the new worker waits`,
      round && (await until(async () => (await worker(p)).waiting, 30000)),
    );
    await tied(d, from, 'before the activation');
    await offline(d, true);
    await go(p, '#/jeu/sudoku');
    check(
      `${d.name}: another game opens offline, before the activation`,
      (await appears(play(p))) && (await version(p)) === from.id,
    );
    await tied(d, from, 'before the activation, offline');
    await offline(d, false);
    const there = await until(async () => {
      await go(p, '#/').catch(() => {});
      return version(p).then((v) => v === to.id);
    }, 30000);
    await appears(p.locator('a.card'));
    await p.waitForTimeout(1500);
    check(`${d.name}: the new version is applied`, there);
    await tied(d, to, 'after the activation');
    const bad = (await offline(d, true), await opens(p, SOME.slice(0, 2)));
    check(`${d.name}: games open offline with the new version`, bad.length === 0, bad.join(' '));
    await d.c.close();
  });
const list = NEW.lists.find((p) => !OLD.lists.includes(p)) ?? ''; // one that a device with the version before has to ask for
const whole = list ? NEW.read(list) : Buffer.alloc(0);
const FAULTS = {
  absent: () => ({ status: 404, body: '<h1>404</h1>' }),
  short: () => ({ body: whole.subarray(0, whole.length >> 1) }),
  unreadable: () => ({ body: Buffer.from('<!doctype html><title>Portal</title>') }),
  other: () => ({ body: NEXT.read(NEXT.lists[0]) }),
};
for (const [fault, answer] of Object.entries(FAULTS))
  trial('2-' + fault, async () => {
    const d = await device('t2-' + fault, OLD);
    const { h, p } = d;
    const wrong = (f) => (f === list ? answer() : null);
    check(`${d.name}: the version before is installed`, await installed(d, OLD));
    const before = await stored(p);
    h.root = NEW;
    h.kept = [OLD, NEW];
    h.fault = wrong;
    await askUpdate(p);
    const done = await until(async () => h.faulty > 0 && !(await worker(p)).installing, 25000);
    await p.waitForTimeout(300);
    const w = await worker(p);
    check(
      `${d.name}: the faulty list was served and the install refused`,
      done && !w.waiting && w.active,
      `served ${h.faulty} times`,
    );
    await p.waitForTimeout(500);
    const gone = lost(before, await stored(p));
    check(
      `${d.name}: nothing is erased from the caches`,
      Object.keys(before).length > 0 && gone.length === 0,
      `${Object.keys(before).length} entries`,
      gone.slice(0, 4).join(' '),
    );
    await usable(d, OLD, fault === 'other' || fault === 'absent' ? OLD.games : SOME, 'after the fault');
    const later = lost(before, await stored(p));
    check(`${d.name}: nothing is erased after that visit`, later.length === 0, later.slice(0, 4).join(' '));
    // the list is right again: the update goes on, then the same fault comes back
    h.fault = null;
    await offline(d, false);
    await p.reload();
    check(`${d.name}: the update goes on once the list is right`, await reaches(d, NEW));
    await appears(p.locator('a.card'));
    await p.waitForTimeout(1500);
    const own = await stored(p);
    h.fault = wrong;
    h.faulty = 0;
    await p.reload();
    await appears(p.locator('a.card'));
    await askUpdate(p);
    await p.waitForTimeout(1500);
    const online = await opens(p, SOME.slice(0, 2));
    check(
      `${d.name}: the same fault on a device that has the new version: games open`,
      online.length === 0 && (await version(p)) === NEW.id,
      online.join(' '),
    );
    await usable(d, NEW, SOME, 'with the same fault');
    const less = lost(own, await stored(p));
    check(
      `${d.name}: the same fault erases nothing there`,
      less.length === 0,
      `${Object.keys(own).length} entries`,
      less.slice(0, 4).join(' '),
    );
    await d.c.close();
  });
for (const where of ['game', 'home'])
  trial('3-' + where, async () => {
    const d = await device('t3-' + where, NEW);
    const { h, p, c } = d;
    const lists = new Set(NEW.lists);
    let cut = 0;
    h.onAsk = (f) => {
      if (lists.has(f) && !cut) {
        cut = Date.now();
        h.off = true;
        void c.setOffline(true);
      }
    };
    await p.goto(d.site + (where === 'game' ? '#/jeu/sudoku' : '#/'), { waitUntil: 'commit' });
    check(`${d.name}: the connection is cut between the page and the list`, await until(() => cut > 0));
    if (where === 'home') {
      check(`${d.name}: the first page is there`, await appears(p.locator('a.card')));
      await p.waitForTimeout(1000);
      await go(p, '#/jeu/sudoku');
    }
    const told = await until(async () =>
      /Pas de connexion, et ce jeu n.est pas encore sur cet appareil/.test(await text(p)),
    );
    check(`${d.name}: a clear message`, told, (await text(p)).slice(0, 190));
    check(`${d.name}: it does not open meanwhile`, (await play(p).count()) === 0);
    h.onAsk = null;
    await p.waitForTimeout(1500);
    h.off = false;
    await c.setOffline(false);
    check(
      `${d.name}: it comes back by itself with the network, without a tap`,
      await appears(play(p), 20000),
    );
    check(`${d.name}: no message is left`, !/Pas de connexion/.test(await text(p)));
    await tied(d, NEW, 'after the return of the network');
    await c.close();
  });
trial('3-silent', async () => {
  // the browser believes that it is connected, and the server does not answer
  const d = await device('t3-silent', NEW);
  const { h, p } = d;
  const lists = new Set(NEW.lists);
  h.onAsk = (f) => {
    if (lists.has(f)) h.off = true;
  };
  await p.goto(d.site + '#/jeu/sudoku', { waitUntil: 'commit' });
  const retry = p.getByRole('button', { name: 'Réessayer', exact: true });
  check(
    `${d.name}: the server stops answering at the list: a message and « Réessayer »`,
    (await appears(retry)) &&
      (await p.locator('[role=alert]').first().isVisible()) &&
      (await p.evaluate(() => navigator.onLine)),
  );
  say(
    '    exact words:',
    JSON.stringify((await p.locator('[role=alert]').allTextContents()).join(' ')),
    '| buttons:',
    (await p.locator('main button').allTextContents()).join(' ; '),
  );
  h.onAsk = null;
  h.off = false;
  await p.waitForTimeout(900);
  await retry.tap();
  check(`${d.name}: one tap on « Réessayer » brings the game`, await appears(play(p), 20000));
  await d.c.close();
});
trial('5-rounds', async () => {
  // offline after the update: three rounds of different kinds are played, one of them on a part loaded apart with the version before
  const d = await device('t5-rounds', OLD);
  const { h, p } = d;
  const part = 'flipper/tour-du-monde',
    [game, value] = part.split('/');
  check(`${d.name}: the version before is installed`, await installed(d, OLD));
  const choose = () =>
    p
      .locator(`input[type=radio][value="${value}"]`)
      .first()
      .evaluate((e) => e.click());
  await go(p, '#/jeu/' + game);
  await appears(play(p));
  await choose();
  check(
    `${d.name}: the part ${part} is on the device`,
    OLD.parts.includes(part) &&
      (await until(() =>
        p.evaluate((m) => caches.match(new URL('kept/' + m, location.origin + '/')).then(Boolean), part),
      )),
  );
  h.root = NEW;
  h.kept = [OLD, NEW];
  check(`${d.name}: updated`, await reaches(d, NEW));
  await appears(p.locator('a.card'));
  await p.waitForTimeout(1500);
  await offline(d, true);
  await p.reload();
  await appears(p.locator('a.card'));
  const spoken = () =>
    p.evaluate(() => document.querySelector('main.play p.status')?.textContent.replace(/\s+/g, ' ') ?? '');
  const picture = async () => sha(await p.locator('canvas').first().screenshot());
  const begin = async (id, before) => {
    await go(p, '#/jeu/' + id);
    if (!(await appears(play(p)))) return false;
    await before?.();
    await p.waitForTimeout(900);
    await play(p).first().tap();
    const ok = await appears(p.locator('canvas, .n-panel'));
    await p.waitForTimeout(1800);
    return ok;
  };
  // a grid: nothing moves without the player, so the picture can only change by the tap
  let ok = await begin('sudoku');
  let a = await picture();
  await p.waitForTimeout(800);
  const still = a === (await picture());
  const box = await p.locator('canvas').first().boundingBox();
  let moved = false;
  for (const [x, y] of [
    [0.3, 0.3],
    [0.5, 0.3],
    [0.3, 0.45],
    [0.6, 0.45],
    [0.45, 0.4],
  ]) {
    await p.touchscreen.tap(box.x + box.width * x, box.y + box.height * y);
    await p.waitForTimeout(500);
    if ((moved = a !== (await picture()))) break;
  }
  check(
    `${d.name}: sudoku, offline: the round starts, and a tap on the grid changes it`,
    ok && still && moved,
    `still before: ${still}, changed after: ${moved}`,
  );
  await go(p, '#/');
  // a story: the text changes by a choice
  ok = await begin('gare-en-retard');
  const told = () => p.locator('.n-panel').first().innerText();
  a = await told().catch(() => '');
  await p.waitForTimeout(800);
  const same = a === (await told().catch(() => ''));
  moved = false;
  for (let i = 0; i < 4 && !moved; i++) {
    const b = p.locator('.n-panel button:visible');
    if (!(await b.count())) break;
    await b
      .nth(Math.min(i, (await b.count()) - 1))
      .tap({ timeout: 3000 })
      .catch(() => {});
    await p.waitForTimeout(700);
    moved = a !== (await told().catch(() => a));
  }
  check(
    `${d.name}: gare-en-retard, offline: the round starts, and a choice changes the story`,
    ok && a.length > 0 && same && moved,
    JSON.stringify(a.slice(0, 60)),
    'then',
    JSON.stringify((await told().catch(() => '')).slice(0, 60)),
  );
  await go(p, '#/');
  // a pinball table of its own file: the ball waits, then the launcher sends it
  ok = await begin(game, choose);
  a = await spoken();
  await p.waitForTimeout(2500);
  const ball = /^Balle 1 sur 3/;
  const waits = ball.test(a) && a === (await spoken()); // the way to say it follows the fingers or the keys: only the ball that leaves takes these words away
  await p.keyboard.down('ArrowDown');
  await p.waitForTimeout(1100);
  await p.keyboard.up('ArrowDown');
  let after = '';
  moved = await until(async () => !!(after = await spoken()) && !ball.test(after), 9000);
  const chosen = await p.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((e) => new URL(e.name).pathname)
      .filter((n) => n.includes('tour-du-monde')),
  );
  check(
    `${d.name}: ${part}, offline: the round starts, and the launcher changes what is said`,
    ok && waits && moved && chosen.length > 0,
    `waits before: ${waits}, ${chosen.length} files of the part`,
    JSON.stringify(a),
    'then',
    JSON.stringify(after),
  );
  check(`${d.name}: all of it with the new version`, (await version(p)) === NEW.id);
  await d.c.close();
});
trial('4-back', async () => {
  const d = await device('t4-back', NEW);
  const { h, p } = d;
  check(`${d.name}: the new version is installed`, await installed(d, NEW));
  const pick = async (part) => {
    const [game, value] = part.split('/');
    await go(p, '#/');
    await go(p, '#/jeu/' + game);
    if (!(await appears(play(p)))) return false;
    const radio = p.locator(`input[type=radio][value="${value}"]`);
    if (!(await radio.count())) return false;
    await radio.first().evaluate((e) => e.click());
    return until(
      async () =>
        (await radio.first().isChecked()) &&
        (await play(p).first().isVisible()) &&
        (await play(p).first().isEnabled()) &&
        !(await p.locator('.loading').count()),
      9000,
    );
  };
  const got = [];
  for (const part of NEW.parts)
    if (
      (await pick(part)) &&
      (await until(
        () =>
          p.evaluate((m) => caches.match(new URL('kept/' + m, location.origin + '/')).then(Boolean), part),
        6000,
      ))
    )
      got.push(part);
  check(
    `${d.name}: the parts are on the device: ${got.length} of ${NEW.parts.length}`,
    got.length === NEW.parts.length,
    NEW.parts.filter((x) => !got.includes(x)).join(' '),
  );
  await offline(d, true);
  await p.reload();
  const first = await opens(p, NEW.games);
  check(
    `${d.name}: all the games are offline with the new version: ${NEW.games.length - first.length} of ${NEW.games.length}`,
    first.length === 0,
    first.join(' '),
  );
  h.root = OLD;
  h.kept = [NEW, OLD];
  await offline(d, false);
  await p.reload();
  check(`${d.name}: the site goes back to the version before`, await reaches(d, OLD));
  await appears(p.locator('a.card'));
  await tied(d, OLD, 'after the way back');
  await offline(d, true);
  await p.reload();
  await appears(p.locator('a.card'));
  await p.waitForTimeout(11500); // the older files go after ten seconds
  const names = await p.evaluate(() => caches.keys());
  say('   caches', names.join(' ; '));
  const bad = await opens(p, OLD.games);
  check(
    `${d.name}: all the games open offline after the way back: ${OLD.games.length - bad.length} of ${OLD.games.length}`,
    bad.length === 0 && (await version(p)) === OLD.id,
    bad.join(' '),
  );
  const parts = [];
  for (const part of OLD.parts.filter((x) => NEW.parts.includes(x)))
    if (!(await pick(part))) parts.push(part);
  check(`${d.name}: and their parts`, parts.length === 0, parts.join(' '));
  await d.c.close();
});
// ---- four at a time
say(
  'new',
  NEW.id,
  '| before',
  OLD.id,
  '| games',
  NEW.games.length,
  'and',
  OLD.games.length,
  '| parts',
  NEW.parts.length,
);
const end = async () => {
  const all = failed === 0 && passed > 0;
  say(all ? 'ALL PASSED' : `${failed || 1} FAILED`);
  await Promise.race([browser.close(), wait(3000)]);
  process.exit(all ? 0 : 1);
};
const late = setTimeout(() => {
  failed++;
  say(
    'FAILED not finished in time:',
    [...running].join(' '),
    '| not begun:',
    trials.map(([n]) => n).join(' '),
  );
  void end();
}, 166000);
const running = new Set();
trials.sort(([a], [b]) => (b === '4-back') - (a === '4-back'));
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let t = trials.shift(); t; t = trials.shift()) {
      const [name, run] = t;
      running.add(name);
      const s = Date.now();
      try {
        await run();
      } catch (e) {
        failed++;
        say('FAILED', name, 'stopped:', e.stack.split('\n').slice(0, 3).join(' '));
      }
      running.delete(name);
      say('   ', name, 'took', Math.round((Date.now() - s) / 1000), 's');
    }
  }),
);
clearTimeout(late);
say('in', Math.round((Date.now() - began) / 1000), 's,', passed, 'passed');
await end();
