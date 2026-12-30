// The cars of v0.2.186, taken back to v0.2.185 and forward again, in a real browser with its service worker.
// node cars-back.mjs OLD NEW: OLD is the 0.2.185 site folder, NEW the 0.2.186 one, as built by GitHub.
// Midnight Wake (quai-sillage) is new in 0.2.186. Its light cars are kept by name alone in a shared cache, so the
// way back can only be safe if nothing else on the device moves: the profile, and the parts kept for offline play.
// The worker of 0.2.185 deletes every cache it does not know, cars included: that cache, and only it, may go.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium, expect } from '@playwright/test';
import { buildCommit } from '../decision.mjs';

const [, , OLD, NEW] = process.argv;
if (!OLD || !NEW) throw new Error('Usage: cars-back.mjs <0.2.185 site folder> <0.2.186 site folder>');
const oldRoot = path.resolve(OLD);
const newRoot = path.resolve(NEW);
const builds = new Map([[oldRoot, '0.2.185'], [newRoot, '0.2.186']].map(([root, version]) => [
  root, { version, build: buildCommit(fs.readFileSync(path.join(root, 'index.html'), 'utf8')) },
]));
assert.notEqual(builds.get(oldRoot).build, builds.get(newRoot).build, 'The trial needs two distinct builds');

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
  '.txt': 'text/plain; charset=utf-8',
};
// root: the version online. The assets of the other one are still served, as the real site does.
let root = oldRoot;
let off = false;
let site;
const gz = new Map();
const received = [];
const server = http.createServer((request, response) => {
  received.push([request.url, Date.now()]);
  let pathname = decodeURIComponent(new URL(request.url, site).pathname);
  // Like the real site: an unknown address without an extension, such as the closed accounts, gets the home page.
  if (pathname.endsWith('/')) pathname += 'index.html';
  else if (!path.extname(pathname)) pathname = '/index.html';
  if (off) {
    request.socket.destroy();
    return;
  }
  const dirs = pathname.startsWith('/assets/') ? [root, root === oldRoot ? newRoot : oldRoot] : [root];
  const file = dirs.map((dir) => [dir, path.join(dir, pathname)]).find(([dir, candidate]) =>
    !path.relative(dir, candidate).startsWith('..') && fs.statSync(candidate, { throwIfNoEntry: false })?.isFile())?.[1];
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  const ext = path.extname(file);
  let body = fs.readFileSync(file);
  const headers = {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  if (/html|js|css|json|manifest|svg|txt/.test(ext)) {
    if (!gz.has(file)) gz.set(file, zlib.gzipSync(body));
    body = gz.get(file);
    headers['content-encoding'] = 'gzip';
  }
  response.writeHead(200, headers);
  response.end(body);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
site = `http://127.0.0.1:${server.address().port}/`;
const origin = new URL(site).origin;

// The default grid of Midnight Wake: Ternik, and its three road rivals. Their light cars are tier 0.
const LIGHT_CARS = ['ternik-low.car', 'orvane-low.car', 'cadrin-gt-low.car', 'sorell-low.car'];
// Two parts kept for offline play, with the option and value that name each one.
const KEPT_PARTS = [['echecs', 'mode', 'apprendre'], ['la-barque-coincee', 'partie', 'jour']];
// The entries a driven round may move, and nothing else may move. A race left unfinished writes no result and
// no round: only the played seconds, the played timestamps and the learnt 3D quality (fields in assertStorage).
// The garage of the race learns its own picture quality, for the device, under the name `game`: a slow machine stores it.
const GARAGE_QUALITY = 'stp-games.3d-quality.game';
// v0.2.185 itself stores this one when a slow machine opens one of its own 3D games: here a kept part.
const DEVICE_QUALITY = 'stp-games.3d-quality';
const RACE_KEYS = ['stp-games.learning', 'stp-games.catalogue', 'stp-games.3d-quality.quai-sillage', GARAGE_QUALITY];

const started = Date.now();
// Under the 480 s that check.mjs allows the play step: past it, the trial stops here and says so.
const BUDGET = 420_000;
setTimeout(() => {
  console.error('cars-back FAILED: over budget');
  process.exit(1);
}, BUDGET).unref();
let browser;
let livePage;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'fr-FR',
    timezoneId: 'UTC',
  });
  const page = await context.newPage();
  livePage = page;
  const pageErrors = [];
  const consoleErrors = [];
  // The version that the page is leaving, only while an update goes on. The browser stops the worker of that version when the
  // new one takes over: the files that the old page was reading at this very moment fail, then the page reloads.
  let leaving = null;
  const isFileOf = (dir, url) => {
    const name = url.split('/assets/')[1] ?? '';
    return /^[\w.-]+$/.test(name) && fs.existsSync(path.join(dir, 'assets', name));
  };
  const external = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (line) => { if (line.type() === 'error') consoleErrors.push({ text: `${line.text()} ${line.location().url}`, off, at: Date.now() - started, url: line.location().url, leaving: /net::ERR_FAILED/.test(line.text()) && leaving && isFileOf(leaving, line.location().url) ? leaving : null }); });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== origin) external.push(request.url());
  });
  const say = (...parts) => console.log(`${Math.round((Date.now() - started) / 1000)}s`, ...parts);
  // Polls until the check holds, with a bounded wait and a message that names the step.
  const until = async (label, check, timeout = 30_000) => {
    const deadline = Math.min(Date.now() + timeout, started + BUDGET);
    let last;
    for (;;) {
      try {
        if (await check()) return;
      } catch (error) {
        last = error;
      }
      if (Date.now() >= deadline) {
        throw new Error(`${label} did not happen in ${Math.round(timeout / 1000)}s${last ? ` (${last.message})` : ''}`);
      }
      await page.waitForTimeout(500);
    }
  };
  const quiet = (when) => {
    assert.deepEqual(pageErrors, [], `Page error ${when}: ${pageErrors.join(' | ')}`);
    // A request cut by the deliberate loss of connection is reported by the browser, not by the page.
    const noise = consoleErrors.filter((entry) => !(entry.off && /Failed to load resource/.test(entry.text)))
      .filter((entry) => !entry.leaving)
      .map((entry) => `${entry.text} (at ${entry.at} ms)`);
    assert.deepEqual(noise, [], `Console error ${when}: ${noise.join(' | ')}`);
    assert.deepEqual(external, [], `Request to another site ${when}: ${external.join(' | ')}`);
  };
  const button = (name) => page.getByRole('button', { name, exact: true });
  const startButton = page.getByRole('button', { name: /^(Jouer|Reprendre)$/ });
  // The board of a round in progress. The garage of Midnight Wake already shows a canvas (its car, named by
  // the car), so a plain canvas locator would pass without the race ever starting.
  const board = page.getByRole('img', { name: /^Plateau du jeu/ });
  const submitButton = page.locator('form button[type="submit"]');
  const partRadio = (option, value) => page.locator(`input[name="${option}"][value="${value}"]`);
  const metaVersion = () => page.evaluate(() => document.querySelector('meta[name="version"]')?.content ?? '');
  const go = async (route) => {
    await page.goto(`${site}#/${route}`);
    await page.reload();
  };
  // On a loaded machine a press can come before the page listens: press again until what follows is there.
  const press = (name, next) => expect(async () => {
    if (await next.isVisible()) return;
    await button(name).press('Enter', { timeout: 2_000 });
    await expect(next).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  // The site online is the requested build: reloads help the worker on its way, as update.mjs does.
  const awaitBuild = async (which, label) => {
    const { version, build } = builds.get(which);
    let rounds = 0;
    leaving = which === oldRoot ? newRoot : oldRoot;
    await until(label, async () => {
      if ((await metaVersion()).startsWith(`${build} `)) return true;
      if (++rounds % 6 === 0) await page.reload().catch(() => {});
      return false;
    }, 75_000);
    leaving = null;
    // A file cut by the update is forgiven only if the page of the new version gets it at once.
    for (const entry of consoleErrors.filter((one) => one.leaving && !one.checked)) {
      entry.checked = true;
      const name = entry.url.split('/assets/')[1];
      const asked = received.filter(([url, at]) => url.endsWith(name) && Math.abs(at - started - entry.at) < 3_000).length;
      const size = await page.evaluate(async (url) => { const reply = await fetch(url); return reply.ok ? (await reply.arrayBuffer()).byteLength : 0; }, entry.url);
      say(`cut by the update at ${entry.at} ms: ${name}; asked of the server ${asked} times around it; also in the new version: ${isFileOf(which, entry.url)}; read just after: ${size} bytes`);
      assert.equal(size, fs.statSync(path.join(entry.leaving, 'assets', name)).size, `${label}: ${name} is still not there after the update`);
    }
    assert.ok((await metaVersion()).startsWith(`${build} `), `${label}: the page is not v${version} (${build})`);
    say(label, `v${version} (${build})`);
  };
  const storage = () => page.evaluate(() =>
    Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)])));
  // Inside the race entries, only these fields may differ: in the catalogue the played timestamp of each
  // driven round (a round start marks its game played, quai-sillage for the races and the kept parts when
  // they are opened below); in learning the balance, the used seconds, the quai-sillage seconds of today and
  // the two in-one-go counters. The 3d-quality entry may differ whole. Learning is compared with
  // toMatchObject because its first writing adds the defaults the seed leaves out; the catalogue is compared
  // exactly. With `strict`, after the update alone, no entry may differ at all.
  const changedKeys = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => before[key] !== after[key]);
  const parseEntry = (text) => {
    if (text === undefined) return undefined;
    try { return JSON.parse(text); } catch { return text; }
  };
  const withoutFields = (value, remove) => {
    const copy = JSON.parse(JSON.stringify(value ?? {}));
    remove(copy);
    return copy;
  };
  // The quality of the garage holds four values of the picture and nothing about the player.
  const checkGarageQuality = (entries, when) => {
    const text = entries[GARAGE_QUALITY];
    if (text === undefined) return;
    const value = JSON.parse(text);
    assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${when}: ${GARAGE_QUALITY} is not an object`);
    assert.deepEqual(Object.keys(value).filter((key) => !['step', 'wait', 'next', 'room'].includes(key)), [],
      `${when}: ${GARAGE_QUALITY} holds more than the four values of the picture`);
    for (const [key, one] of Object.entries(value)) {
      assert.ok(one === null || typeof one === 'number' || (key === 'room' && typeof one === 'boolean'),
        `${when}: ${GARAGE_QUALITY} holds ${key} of type ${typeof one}`);
    }
  };
  const assertStorage = (before, after, when, { strict = false, openedParts = false } = {}) => {
    const changed = changedKeys(before, after);
    if (strict) {
      assert.deepEqual(after, before,
        `${when}: the update alone moved storage entries: ${changed.join(', ') || 'none'}`);
      say(when, 'storage unchanged');
      return;
    }
    // A kept part opened in 3D can learn its quality too.
    const learnt = openedParts ? [DEVICE_QUALITY, ...KEPT_PARTS.map(([id]) => `${DEVICE_QUALITY}.${id}`)] : [];
    if (openedParts && after[DEVICE_QUALITY] !== undefined) {
      assert.deepEqual(Object.keys(JSON.parse(after[DEVICE_QUALITY])).filter((key) => !['level', 'since', 'last', 'best', 'falls', 'wait', 'held'].includes(key)), [],
        `${when}: ${DEVICE_QUALITY} holds more than the picture quality of the device`);
    }
    const unexpected = changed.filter((key) => !RACE_KEYS.includes(key) && !learnt.includes(key));
    assert.deepEqual(unexpected, [],
      `${when}: entries changed that a driven round does not write: ${unexpected.join(', ')} (changed: ${changed.join(', ') || 'none'})`);
    checkGarageQuality(after, when);
    const catalogue = (entries) => withoutFields(parseEntry(entries['stp-games.catalogue']), (value) => {
      if (value && typeof value === 'object') {
        value.played = { ...(value.played ?? {}) };
        delete value.played['quai-sillage'];
        if (openedParts) for (const [id] of KEPT_PARTS) delete value.played[id];
      }
    });
    assert.deepEqual(catalogue(after), catalogue(before),
      `${when}: the catalogue changed beyond the played timestamps of the driven rounds`);
    const learning = (entries) => withoutFields(parseEntry(entries['stp-games.learning']), (value) => {
      if (value && typeof value === 'object') {
        delete value.balance;
        delete value.used;
        if (value.limits && typeof value.limits === 'object') {
          delete value.limits.go;
          delete value.limits.long;
          if (value.limits.today?.used) delete value.limits.today.used['quai-sillage'];
        }
      }
    });
    expect(learning(after), `${when}: learning changed beyond the seconds played in the driven rounds`)
      .toMatchObject(learning(before));
    say(when, `only the race entries moved: ${changed.join(', ') || 'none'}`);
  };
  const cacheNames = () => page.evaluate(async () => caches.keys());
  const cacheFiles = (suffix) => page.evaluate(async (suffix) => {
    const name = (await caches.keys()).find((candidate) => candidate.endsWith(suffix));
    if (!name) return [];
    return (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname);
  }, suffix);
  const carsInCache = async () => (await cacheFiles(' race-cars')).map((pathname) => pathname.split('/').pop());
  const hasKeptMark = async (id, value) =>
    (await cacheFiles(' games')).includes(`/kept/${id}/${value}`);
  // The chosen part is open when its radio is checked and the form can be sent. Its label alone proves
  // nothing: online it always shows the result instead of the connection warning, and the submit button
  // stays visible while it is disabled, so both must be required.
  const partIsOpen = async (option, value) =>
    (await partRadio(option, value).isChecked()) && (await submitButton.isEnabled());

  await page.goto(site);
  await expect(page.locator('a.card').first()).toBeVisible({ timeout: 30_000 });
  await until('The service worker of v0.2.185 takes control', () =>
    page.evaluate(() => !!navigator.serviceWorker.controller), 60_000);
  say('v0.2.185 installed, profile seeded below');

  // A profile of 0.2.185: a named age band, a pinned game sorted by name, sound and language settings, parent
  // minutes with a code, stars in two games. The round below is then left in the middle by the game itself.
  // No clock rule may close a game during the trial: the limits keep their on switch but every amount is
  // null (no evening bedtime for the lively race, no daily minutes, no time in one go, nothing for a day
  // change at midnight to reopen or close), and the educational minutes stay off, their fields kept as
  // preserved data. The day is the device day (the context clock is UTC), as the limits read it.
  await page.evaluate(() => {
    const date = new Date();
    const two = (value) => String(value).padStart(2, '0');
    const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
    localStorage.setItem('stp-games.language', JSON.stringify({ version: 1, language: 'fr' }));
    localStorage.setItem('stp-games.sound', JSON.stringify({ version: 1, muted: false, music: true, effects: false, voice: true }));
    localStorage.setItem('stp-games.age', JSON.stringify({ version: 1, band: '11-14' }));
    localStorage.setItem('stp-games.catalogue', JSON.stringify({ version: 1, pinned: ['serpent'], sort: 'name', played: {} }));
    localStorage.setItem('stp-games.learning', JSON.stringify({
      version: 1, settings: { on: false, perDay: 30, code: '1729' }, day, balance: 690, gift: 0, used: 190,
      limits: {
        settings: {
          on: true, bed: null, goVery: null, goLively: null, very: null, lively: null, together: null,
          games: { serpent: { perDay: 10 } },
        },
        today: { day, used: { serpent: 600 } },
      },
    }));
    localStorage.setItem('stp-games.results', JSON.stringify({
      version: 2, results: {
        flipper: { 'ile-au-tresor/': { best: 1200, won: false, stars: 2 } },
        echecs: { 'apprendre/suite': { best: 42, won: true, stars: 3 } },
      },
    }));
  });

  // A round of the story, left in the middle (the way spaces-back.mjs leaves it).
  const round = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('stp-games.saved') ?? '{}').games?.['gare-en-retard']?.round);
  const panel = page.locator('.n-panel');
  await go('jeu/gare-en-retard');
  await press('Jouer', panel);
  await expect(async () => {
    if (!(await round())?.position) await button('Courir au quai').press('Enter', { timeout: 2_000 });
    await expect.poll(() => round(), { timeout: 2_000 }).toMatchObject({ position: expect.any(String) });
  }).toPass({ timeout: 30_000 });
  const savedPosition = (await round()).position;
  say('round left in the middle of gare-en-retard');

  // Two parts kept for offline play: choose each one, and wait for its mark in the shared games cache.
  const choosePart = async (id, option, value) => {
    await go(`jeu/${id}`);
    await expect(startButton.first()).toBeVisible({ timeout: 30_000 });
    await page.evaluate(([option, value]) => {
      document.querySelector(`input[name="${option}"][value="${value}"]`)?.click();
    }, [option, value]);
    await expect(partRadio(option, value)).toBeChecked({ timeout: 30_000 });
    await until(`The part ${id}/${value} is kept on this device`, async () =>
      (await partIsOpen(option, value)) && (await hasKeptMark(id, value)));
  };
  for (const [id, option, value] of KEPT_PARTS) await choosePart(id, option, value);
  say('two parts kept for offline:', KEPT_PARTS.map(([id, , value]) => `${id}/${value}`).join(', '));

  await page.waitForTimeout(2_000);
  const baseline = await storage();
  for (const key of ['stp-games.learning', 'stp-games.results', 'stp-games.saved']) {
    assert.ok(baseline[key], `The seeded profile lost ${key} before the trial could start`);
  }
  assert.equal(JSON.parse(baseline['stp-games.saved']).games?.['gare-en-retard']?.round?.position, savedPosition,
    'The round left in the middle is not in the seeded profile');
  quiet('while the v0.2.185 profile is seeded');
  say('profile seeded:', Object.keys(baseline).sort().join(' '));

  // The way forward: an ordinary update to v0.2.186. The update itself must not move any entry.
  root = newRoot;
  await go('');
  await awaitBuild(newRoot, 'Updated to v0.2.186');
  await page.waitForTimeout(2_000);
  assertStorage(baseline, await storage(), 'After the update to v0.2.186', { strict: true });
  quiet('after the update to v0.2.186');

  // One race of Midnight Wake, driven a little, until the light cars of its grid are in the cars cache.
  const drive = async (turns) => {
    const box = await board.boundingBox();
    assert.ok(box, 'The race canvas has no box');
    for (let turn = 0; turn < turns; turn++) {
      await page.touchscreen.tap(box.x + box.width * (turn % 2 ? 0.87 : 0.12), box.y + box.height * 0.89);
      await page.keyboard.press(turn % 3 ? 'ArrowUp' : 'Space', { delay: 110 });
      await page.waitForTimeout(700);
    }
  };
  // A race is running only when its status has left the grid: after the countdown the race itself says
  // its position (in French, Position X sur 4), which the garage canvas never gives.
  const raceStatus = () => page.locator('#message .status').first().textContent().catch(() => '');
  const proveRaceRunning = async (when) => {
    await until(`The race runs ${when}`, async () =>
      /Position \d+ (sur|of) 4|Dernier tour|Final lap|Victoire|You won/.test((await raceStatus()) ?? ''), 30_000);
    say('race running', when, ((await raceStatus()) ?? '').trim());
  };
  const openRace = async (when) => {
    await expect(async () => {
      if (await board.isVisible()) return;
      await startButton.first().tap({ timeout: 2_000 });
      await expect(board).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await proveRaceRunning(when);
  };
  const startRace = async (when) => {
    await go('jeu/quai-sillage');
    await expect(startButton.first()).toBeVisible({ timeout: 30_000 });
    await openRace(when);
  };
  const awaitLightCars = async (when) => {
    const deadline = Math.min(Date.now() + 60_000, started + BUDGET);
    for (;;) {
      const kept = await carsInCache();
      const missing = LIGHT_CARS.filter((car) => !kept.includes(car));
      if (!missing.length) {
        say('light cars in the cache', when, LIGHT_CARS.join(', '));
        return;
      }
      if (Date.now() >= deadline) {
        throw new Error(`The light cars are not all in the cache ${when}: missing ${missing.join(', ')} (kept: ${kept.join(', ') || 'none'})`);
      }
      await drive(2);
    }
  };
  await startRace('online on v0.2.186');
  await awaitLightCars('after the first race on v0.2.186');
  quiet('after the first race on v0.2.186');

  // Offline, the race opens again from the cache of cars.
  off = true;
  await page.evaluate(() => { location.hash = '#/jeu/quai-sillage'; });
  await page.reload();
  await expect(startButton.first()).toBeVisible({ timeout: 30_000 });
  await openRace('offline on v0.2.186');
  quiet('while the race runs offline on v0.2.186');
  off = false;

  // A fast machine does not store the quality of the garage: write it, so that v0.2.185 always starts with it.
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.locator('a.card').first()).toBeVisible({ timeout: 30_000 });
  await page.evaluate((key) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify({ step: 2, wait: 1, next: 2, room: false }));
  }, GARAGE_QUALITY);

  // The way back: v0.2.185 as an ordinary update. Its worker cleans what it does not know, so the cache of
  // cars goes with the old version cache; the shared games cache and every entry of the profile must stay.
  root = oldRoot;
  await page.evaluate(() => { location.hash = '#/'; });
  await awaitBuild(oldRoot, 'Returned to v0.2.185');
  await until('The clean of v0.2.185 removes the caches of the other versions', async () => {
    const names = await cacheNames();
    const versions = names.filter((name) => name.startsWith(`stp-games ${site}`) && !name.endsWith(' games') && !name.endsWith(' race-cars'));
    return versions.length === 1;
  }, 60_000);
  const carsAfterReturn = await cacheNames().then((names) => names.some((name) => name.endsWith(' race-cars')));
  say('cache of cars after the return:', carsAfterReturn ? 'still there' : 'gone, with the caches of v0.2.186');
  for (const [id, , value] of KEPT_PARTS) {
    assert.ok(await hasKeptMark(id, value), `The kept part ${id}/${value} is gone after the return to v0.2.185`);
  }
  const returned = await storage();
  assert.ok(returned[GARAGE_QUALITY], 'The quality of the garage is not there after the return: the trial proves nothing about it');
  assertStorage(baseline, returned, 'After the return to v0.2.185');
  quiet('after the return to v0.2.185');

  // Offline on v0.2.185: the round is still there to resume, and the two kept parts open.
  off = true;
  await page.evaluate(() => { location.hash = '#/'; });
  await page.reload();
  await expect(page.locator('a.card').first()).toBeVisible({ timeout: 30_000 });
  assert.ok((await metaVersion()).startsWith(`${builds.get(oldRoot).build} `),
    'Offline after the return: the catalogue is not v0.2.185');
  await go('jeu/gare-en-retard');
  await expect(button('Reprendre')).toBeVisible({ timeout: 30_000 });
  assert.equal((await round())?.position, savedPosition,
    'Offline after the return: the round left in the middle moved');
  say('round in the middle still there, offline on v0.2.185');
  for (const [id, option, value] of KEPT_PARTS) {
    await go(`jeu/${id}`);
    await expect(startButton.first()).toBeVisible({ timeout: 30_000 });
    await page.evaluate(([option, value]) => {
      document.querySelector(`input[name="${option}"][value="${value}"]`)?.click();
    }, [option, value]);
    await expect(partRadio(option, value)).toBeChecked({ timeout: 30_000 });
    await until(`The kept part ${id}/${value} can be opened offline on v0.2.185`, async () =>
      (await partIsOpen(option, value)) && (await hasKeptMark(id, value)));
    await expect(async () => {
      if (await board.isVisible()) return;
      await submitButton.tap({ timeout: 2_000 });
      await expect(board).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    say(`kept part opened offline on v0.2.185: ${id}/${value}`);
  }
  assertStorage(baseline, await storage(), 'Offline on v0.2.185 after the return', { openedParts: true });
  quiet('offline on v0.2.185 after the return');
  off = false;

  // With the quality of the garage on the device, v0.2.185 still drives its own race (Burnt Rubber), online then offline.
  const driveOldRace = async (when) => {
    await go('jeu/degringolade');
    await expect(startButton.first()).toBeVisible({ timeout: 30_000 });
    await expect(submitButton).toBeEnabled({ timeout: 30_000 });
    await expect(async () => {
      if (await board.isVisible()) return;
      await submitButton.tap({ timeout: 2_000 });
      await expect(board).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    // The race itself says its lap, once the countdown is over.
    await until(`The race of v0.2.185 runs ${when}`, async () => {
      await page.keyboard.press('ArrowLeft', { delay: 110 });
      return /Tour \d+ sur \d+/.test((await raceStatus()) ?? '');
    });
    say('race of v0.2.185 running', when, ((await raceStatus()) ?? '').trim());
  };
  assert.ok((await metaVersion()).startsWith(`${builds.get(oldRoot).build} `), 'The old race is not driven on v0.2.185');
  await driveOldRace('online');
  // Its first circuit belongs to the game itself, which has no mark of its own: every file of the game must be in a cache.
  const assets = path.join(oldRoot, 'assets');
  const oldRace = fs.readdirSync(assets).filter((name) => /^packs-.*\.json$/.test(name)).flatMap((name) => {
    const { files, games = [] } = JSON.parse(fs.readFileSync(path.join(assets, name), 'utf8'));
    return games.filter(({ id }) => id === 'degringolade').flatMap((pack) => pack.files.map((at) => files[at][0]));
  });
  assert.ok(oldRace.length, 'The files of the old race are not listed in v0.2.185');
  await until('Every file of the old race is kept on this device', () => page.evaluate(async (urls) =>
    (await Promise.all(urls.map((url) => caches.match(new URL(url, document.baseURI).href)))).every(Boolean), oldRace));
  say('files of the old race kept on this device:', oldRace.length);
  off = true;
  await driveOldRace('offline');
  quiet('while v0.2.185 drives its own race');
  off = false;
  // That race writes its own entries: the last comparison starts from here.
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForTimeout(1_000);
  const beforeLast = await storage();
  for (const key of Object.keys(baseline)) {
    if (!RACE_KEYS.includes(key) && key !== DEVICE_QUALITY) assert.equal(beforeLast[key], baseline[key], `The race of v0.2.185 changed ${key}`);
  }

  // Forward once more: the race opens on v0.2.186, and its light cars come back to the cache.
  root = newRoot;
  await page.evaluate(() => { location.hash = '#/'; });
  await awaitBuild(newRoot, 'Forward again to v0.2.186');
  await startRace('online again on v0.2.186');
  await awaitLightCars('after the return forward to v0.2.186');
  for (const [id, , value] of KEPT_PARTS) {
    assert.ok(await hasKeptMark(id, value), `The kept part ${id}/${value} is gone after the final round trip`);
  }
  assertStorage(beforeLast, await storage(), 'After the final round trip', { openedParts: true });
  quiet('after the final round trip');
  say(`cars-back passed in ${Math.round((Date.now() - started) / 1000)}s`);
} catch (error) {
  // Nobody can look at the runner: the failure keeps the buttons on the page (and the race status with them).
  let context = 'page context unavailable';
  if (livePage) {
    try {
      const names = await livePage.evaluate(() => [...document.querySelectorAll('button')]
        .map((item) => `${item.getAttribute('aria-label') || item.textContent?.trim() || '(button)'}${item.disabled ? ' (disabled)' : ''}`));
      const status = (await livePage.locator('#message .status').first().textContent().catch(() => ''))?.trim();
      context = `Page buttons: ${names.join(' | ') || 'none'}${status ? `; race status: ${status}` : ''} (${livePage.url()})`;
    } catch { /* keep the unavailable context */ }
  }
  console.error(`cars-back FAILED: ${error.message}\n${context}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}


