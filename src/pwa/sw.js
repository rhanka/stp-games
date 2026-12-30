/*
 * Offline support, written by hand. src/pwa/plugin.ts fills in VERSION, FILES, GAMES and BOXES and publishes this file as sw.js,
 * next to index.html. Every path is relative to it, so it works in a sub-directory and at a domain root.
 *
 * Two kinds of caches
 * - One for each version: the page, the catalogue and the small games, all of them.
 * - One for the large games and the parts of the games, common to the versions. The page downloads one when the player asks
 *   (src/pwa/library.ts) and marks it as kept.
 *
 * Life of a version
 * - Install: every file of the version, except the ergonomics debugger, goes into its cache, then the changed files of the
 *   kept games into theirs. Each one is checked against its SHA-256. A file that an older version already has is copied, not
 *   downloaded. One missing or mismatched file (a deployment still in progress, for instance) fails the whole install: the
 *   previous version stays in use, and the browser tries again at a later visit.
 * - Wait: the new version never takes over by itself. It applies when a page asks for it: on the catalogue with
 *   nothing in use (src/shell/autoUpdate.ts), or when the player accepts the notice. Otherwise, at the next start.
 * - Activate: nothing is deleted. Another tab may still show an older version, and load one of its games: this worker answers it
 *   from the older caches. The names of these files hold a hash of their content, so a page can only get its own version.
 * - Clean: a page that has been open for a moment asks for it. The older files are deleted only if that page is the only window
 *   of the site, shows this very version, and no newer version is on its way. The page is told whether it was done, and asks again.
 *
 * Recovering from a bad deployment
 * 1. Publish a corrected build, or the previous one again. The browser itself looks for a new sw.js each time the
 *    page is opened, without the HTTP cache and without running any code of the page: a broken page cannot block
 *    it. The correction installs at the next visit and applies once every tab of the site has been closed.
 * 2. If this worker is the problem, set RETIRED to true and publish. That version takes over at once, deletes
 *    the caches, unregisters and handles no request: the site is a plain online page again from the next load. No open
 *    page is reloaded. Set it back to false to restore offline play.
 * Never delete or rename sw.js on the server: browsers would keep the last version they installed.
 */
const RETIRED = false;
const VERSION = '__VERSION__';
/** Pairs of relative URL and integrity. './' stands for index.html. */
const FILES = '__FILES__';
/** The files that only large games and parts need: for each one, the same pairs. */
const GAMES = '__GAMES__';
/**
 * The boxes that the games draw, by shelf: the same pairs. The install does not wait for them. One is kept once a shelf has shown it, which the page says
 * when this worker was not there yet, and all of them once the player has opened a game: the page then says so.
 */
const BOXES = '__BOXES__';

const BASE = new URL('./', self.location.href).href;
// Sites published under the same origin share the cache storage: the name says which one owns a cache.
const PREFIX = `stp-games ${BASE} `;
const CACHE = PREFIX + VERSION;
const GAMES_CACHE = `${PREFIX}games`; // the same names as in src/pwa/pack.ts
const CARS_CACHE = `${PREFIX}race-cars`; // Light cars are kept on demand
const MUSIC_CACHE = `${PREFIX}music`; // Recorded loops are kept once heard
const keptMark = (id) => `${BASE}kept/${id}`;
const absolute = (files) => files.map(([path, integrity]) => [new URL(path, BASE).href, integrity]);
const urls = new Map(absolute(FILES));
const boxes = new Map(absolute(BOXES));
/** Every file here has a hash of its content in its name. */
const ASSETS = `${BASE}assets/`;
const CARS = `${BASE}race-cars/v3/`;

const siteCaches = async () => (await caches.keys()).filter((name) => name.startsWith(PREFIX));

async function find(name, url) {
  return (await caches.open(name)).match(url, { ignoreVary: true });
}

async function hasContent(response, integrity) {
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  return integrity === `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}

/** A file of this version: from the caches when one has the same content, or else from the server. */
async function obtain(url, integrity) {
  for (const name of await siteCaches()) {
    const copy = await find(name, url);
    if (copy && (await hasContent(copy, integrity))) return copy;
  }
  // no-cache asks the server whether the copy of the browser is still current, so unchanged files cost little.
  const response = await fetch(url, { cache: 'no-cache', integrity });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

/** Puts these files in a cache. What an install that was cut short has left there is already checked. */
async function fill(name, files) {
  const cache = await caches.open(name);
  await Promise.all(files.map(async ([url, integrity]) => {
    if (!(await cache.match(url, { ignoreVary: true }))) await cache.put(url, await obtain(url, integrity));
  }));
}

/** The files of the large games and of the parts that the player keeps on this device. */
async function keptFiles() {
  if (!(await caches.has(GAMES_CACHE))) return [];
  const kept = await Promise.all(Object.entries(GAMES).map(async ([id, files]) => ((await find(GAMES_CACHE, keptMark(id))) ? absolute(files) : [])));
  return kept.flat();
}

/** Those that an older version had already, and that have not changed: its cache will go. Nothing is asked from the server, and one missing is no failure. */
async function keepOldBoxes() {
  const cache = await caches.open(CACHE);
  for (const [url, integrity] of boxes) {
    for (const name of await siteCaches()) {
      const copy = await find(name, url);
      if (!copy || !(await hasContent(copy, integrity))) continue;
      await cache.put(url, copy);
      break;
    }
  }
}

async function install() {
  const parts = [[CACHE, [...urls]], [GAMES_CACHE, await keptFiles()]].filter(([, files]) => files.length > 0);
  for (const [name, files] of parts) await fill(name, files);
  await keepOldBoxes();
  // The last word before this version can be used: nothing was deleted meanwhile, by the player or by an older version.
  for (const [name, files] of parts) {
    for (const [url] of files) if (!(await find(name, url))) throw new Error(`Lost during the install: ${url}`);
  }
}

async function activate() {
  if (!RETIRED) return self.clients.claim(); // so that the first visit can already open the games without a connection
  await Promise.all((await siteCaches()).map((name) => caches.delete(name)));
  await self.registration.unregister();
}

/**
 * `script` is the address of the main script of the page that asks. Its name changes with each version of the page or of a game.
 * False when it is refused for now.
 */
async function clean(script, asking) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // Another window can need the files of an older version. So can this one, if it is an old page.
  if (!urls.has(script) || windows.some(({ id, url }) => url.startsWith(BASE) && id !== asking?.id)) return false;
  const names = await siteCaches();
  const wanted = new Set(Object.entries(GAMES).flatMap(([id, files]) => [keptMark(id), ...absolute(files).map(([url]) => url)]));
  const games = names.includes(GAMES_CACHE) ? await caches.open(GAMES_CACHE) : null;
  const stale = games ? (await games.keys()).filter(({ url }) => !wanted.has(url)) : [];
  // Asked last: what a newer version has already stored must stay.
  if (self.registration.installing || self.registration.waiting) return false;
  await Promise.all([
    ...names.filter((name) => name !== CACHE && name !== GAMES_CACHE && name !== CARS_CACHE && name !== MUSIC_CACHE).map((name) => caches.delete(name)),
    ...stale.map((request) => games.delete(request, { ignoreVary: true })),
  ]);
  return true;
}

/** A file of this version, or one that a page of an older version still needs, or a large game, or a part. */
async function answer(url, request) {
  const own = urls.has(url) ? await find(CACHE, url) : undefined;
  if (own) return own;
  if (url.startsWith(ASSETS)) {
    for (const name of await siteCaches()) {
      const found = await find(name, url);
      if (found) return found;
    }
  }
  if (!boxes.has(url)) return fetch(request);
  const box = await obtain(url, boxes.get(url));
  // Without room for it, the shelf shows it all the same.
  await caches.open(CACHE).then((cache) => cache.put(url, box.clone())).catch(() => {});
  return box;
}

const LIGHT_CAR = /^[a-z-]+-(?:low|light)\.(?:car|webp)$/;

/** Never keep a redirected answer, nor a page served in a car's place, as if it were the car. */
const keepableCar = (reply) => reply.ok && !reply.redirected && !(reply.headers.get('content-type') || '').includes('text/html');

/** A page names the light cars it downloaded before this worker controlled it: fetch and keep them now. */
async function keepCars(urls) {
  const cache = await caches.open(CARS_CACHE).catch(() => undefined);
  if (!cache) return;
  await Promise.allSettled([...new Set(urls)]
    .filter((url) => typeof url === 'string' && url.startsWith(CARS) && LIGHT_CAR.test(url.slice(CARS.length)))
    .map(async (url) => {
      if (await cache.match(url, { ignoreVary: true })) return;
      const reply = await fetch(url);
      if (keepableCar(reply)) await cache.put(url, reply);
    }));
}

/** Only keep the small meshes used by the garage and by the offline race. */
async function lightCar(url, request, keep) {
  const cache = await caches.open(CARS_CACHE).catch(() => undefined);
  const saved = await cache?.match(url).catch(() => undefined);
  if (saved) return saved;
  const response = await fetch(request);
  if (keepableCar(response) && cache) keep(cache.put(url, response.clone()).catch(() => {}));
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(RETIRED ? self.skipWaiting() : install());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(activate());
});

self.addEventListener('message', (event) => {
  if (event.data === 'apply-update') event.waitUntil(self.skipWaiting());
  // Without a connection, the shelves still to be seen wait for the next game.
  if (event.data === 'boxes' && !RETIRED) event.waitUntil(fill(CACHE, [...boxes]).catch(() => {}));
  if (event.data?.seen && !RETIRED) event.waitUntil(fill(CACHE, [...boxes].filter(([url]) => event.data.seen.includes(url))).catch(() => {}));
  if (Array.isArray(event.data?.cars) && !RETIRED) event.waitUntil(keepCars(event.data.cars));
  if (typeof event.data?.clean === 'string' && !RETIRED) {
    event.waitUntil(clean(event.data.clean, event.source).then((done) => event.ports?.[0]?.postMessage(done)));
  }
  // A page reloads by itself once for each version. A retired worker stays silent: no open page is reloaded for it.
  if (event.data === 'version' && !RETIRED) event.ports[0].postMessage(VERSION);
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (RETIRED || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(?:api|auth)(?:\/|$)/.test(url.pathname)) return;
  url.hash = '';
  if (request.mode === 'navigate') url.search = '';
  if (url.href === `${BASE}index.html`) url.href = BASE;
  // Anything that is not a file of the site goes to the network as if there were no worker.
  if (url.href.startsWith(CARS) && LIGHT_CAR.test(url.href.slice(CARS.length))) {
    let written;
    const response = lightCar(url.href, request, (task) => { written = task; });
    event.respondWith(response);
    event.waitUntil(response.then(() => written, () => {}));
  } else if (urls.has(url.href) || url.href.startsWith(ASSETS)) {
    event.respondWith(answer(url.href, request));
  }
});
