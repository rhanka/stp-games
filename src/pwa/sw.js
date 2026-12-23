/*
 * Offline support, written by hand. src/pwa/plugin.ts fills in VERSION and FILES and publishes this file as sw.js,
 * next to index.html. Every path is relative to it, so it works in a sub-directory and at a domain root.
 *
 * Life of a version
 * - Install: every built file, except the ergonomics debugger, goes into a cache of its own, checked against its
 *   SHA-256. One missing or mismatched file (a deployment still in progress, for instance) fails the whole install:
 *   the previous version stays in use, and the browser tries again at a later visit.
 * - Wait: the new version never takes over by itself. It applies when a page asks for it: on the catalogue with
 *   nothing in use (src/shell/autoUpdate.ts), or when the player accepts the notice. Otherwise, at the next start.
 * - Activate: the caches of the older versions are deleted.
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

const BASE = new URL('./', self.location.href).href;
// Sites published under the same origin share the cache storage: the name says which one owns a cache.
const PREFIX = `stp-games ${BASE} `;
const CACHE = PREFIX + VERSION;
const urls = new Map(FILES.map(([path, integrity]) => [new URL(path, BASE).href, integrity]));

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all([...urls].map(async ([url, integrity]) => {
    // Left by an install that was cut short: already checked, no need to download it again.
    if (await cache.match(url, { ignoreVary: true })) return;
    // no-cache asks the server whether the copy of the browser is still current, so unchanged files cost little.
    const response = await fetch(url, { cache: 'no-cache', integrity });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    await cache.put(url, response);
  }));
}

async function cleanUp() {
  const names = await caches.keys();
  const old = names.filter((name) => name.startsWith(PREFIX) && (RETIRED || name !== CACHE));
  await Promise.all(old.map((name) => caches.delete(name)));
  if (RETIRED) await self.registration.unregister();
}

async function answer(url, request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(url, { ignoreVary: true })) ?? fetch(request);
}

self.addEventListener('install', (event) => {
  event.waitUntil(RETIRED ? self.skipWaiting() : precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(cleanUp());
});

self.addEventListener('message', (event) => {
  if (event.data === 'apply-update') event.waitUntil(self.skipWaiting());
  // A page reloads by itself once for each version. A retired worker stays silent: no open page is reloaded for it.
  if (event.data === 'version' && !RETIRED) event.ports[0].postMessage(VERSION);
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (RETIRED || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  url.hash = '';
  if (request.mode === 'navigate') url.search = '';
  if (url.href === `${BASE}index.html`) url.href = BASE;
  // Anything that is not a file of this build goes to the network as if there were no worker.
  if (urls.has(url.href)) event.respondWith(answer(url.href, request));
});
