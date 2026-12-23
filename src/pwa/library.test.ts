import { effect } from '@preact/signals';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AT_ONCE, createLibrary, SILENCE, type Device, type PackState } from './library';
import { gamesCache, keptMark, type Pack } from './pack';
import { FakeCaches } from './testSite';

const base = 'https://games.example/';
const encode = (text: string) => new TextEncoder().encode(text);
async function file(path: string, content: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encode(content)));
  return [`./${path}`, `sha256-${btoa(String.fromCharCode(...digest))}`, content.length] as const;
}

const site: Record<string, string> = {
  'assets/small.js': 'small', 'assets/shared.js': 'shared by two', 'assets/big.js': 'big', 'assets/model.bin': 'm'.repeat(5000), 'assets/other.js': 'other',
};
const pack = async (id: string, large: boolean, ...paths: string[]): Promise<Pack> =>
  ({ id, ...(large && { large }), files: await Promise.all(paths.map((path) => file(path, site[path]))) });
const packs = await Promise.all([
  pack('small', false, 'assets/small.js'),
  pack('big', true, 'assets/big.js', 'assets/model.bin', 'assets/shared.js'),
  pack('other', true, 'assets/other.js', 'assets/shared.js'),
]);
const TOTAL = 3 + 5000 + 13;

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A body in parts, as a network gives it. */
const inParts = (content: string, size: number) => new ReadableStream<Uint8Array>({
  start(controller) {
    for (let at = 0; at < content.length; at += size) controller.enqueue(encode(content.slice(at, at + size)));
    controller.close();
  },
});

async function setup({ caches = new FakeCaches() as FakeCaches | undefined, files = site, storage, list = packs }:
{ caches?: FakeCaches; files?: Record<string, string>; storage?: Device['storage']; list?: Pack[] } = {}) {
  const served = { ...files };
  const fetch = vi.fn(async (url: string, _init: RequestInit) => {
    const content = served[url.slice(base.length)];
    return content === undefined ? new Response('', { status: 404 }) : new Response(inParts(content, 1000));
  });
  const library = createLibrary();
  await library.open(list, { base, fetch, caches: caches as unknown as CacheStorage | undefined, storage });
  const state = (id: string) => library.state(id).peek();
  const paths = () => fetch.mock.calls.map(([url]) => url.slice(base.length)).sort();
  return { library, fetch, served, caches, state, paths };
}

it('says that everything is ready without a list, as in npm run dev', async () => {
  const library = createLibrary();
  expect(library.state('small').value).toEqual({ phase: 'ready' });
  expect(await library.ensure('small')).toBe(true);
  expect(await library.isReady('small')).toBe(true);
  expect(library.busy.value).toBe(false);
});

it('asks again for the files that the page itself has cut, a shared one too', async () => {
  const library = createLibrary();
  let stops = 0;
  const fetch = vi.fn(async (url: string) => {
    if (fetch.mock.calls.length === 3) stops++; // the three files are on their way
    await Promise.resolve();
    if (fetch.mock.calls.length <= 3) throw new TypeError('Failed to fetch');
    return new Response(site[url.slice(base.length)]);
  });
  await library.open(packs, { base, fetch, caches: new FakeCaches() as unknown as CacheStorage, stops: () => stops });
  expect(await library.ensure('big')).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(6);
});

it('downloads nothing before it is asked, then tells its progress up to the total and keeps the game', async () => {
  const { library, fetch, caches, state } = await setup();
  expect(fetch).not.toHaveBeenCalled();
  expect(state('big')).toEqual({ phase: 'absent', missing: TOTAL });
  const seen: PackState[] = [];
  const stop = effect(() => void seen.push(library.state('big').value));
  expect(await library.ensure('big')).toBe(true);
  stop();
  const steps = seen.flatMap((state) => (state.phase === 'loading' ? [state.done] : []));
  expect(steps.length).toBeGreaterThan(5);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
  expect(steps.at(-1)).toBe(TOTAL);
  expect(seen.at(-1)).toEqual({ phase: 'ready' });
  expect(caches!.paths(base, 'games')).toEqual(['assets/big.js', 'assets/model.bin', 'assets/shared.js', 'kept/big']);
  expect([...caches!.stores.keys()]).toEqual([gamesCache(base)]);
});

it('stores a small game without marking it: the worker keeps all of them', async () => {
  const { library, caches } = await setup();
  expect(await library.ensure('small')).toBe(true);
  expect(caches!.paths(base)).toEqual(['assets/small.js']);
});

it('shares one download between two callers, and a few requests at once', async () => {
  const names = Array.from({ length: 12 }, (_, index) => `assets/part${index}.bin`);
  const files = Object.fromEntries(names.map((name) => [name, name]));
  const list: Pack[] = [{ id: 'many', large: true, files: await Promise.all(names.map((name) => file(name, name))) }];
  const { library, fetch } = await setup({ files, list });
  let open = 0;
  let most = 0;
  const plain = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (url, init) => {
    most = Math.max(most, ++open);
    await new Promise((resolve) => setTimeout(resolve, 1));
    open--;
    return plain(url, init);
  });
  expect(await Promise.all([library.ensure('many'), library.ensure('many')])).toEqual([true, true]);
  expect(fetch).toHaveBeenCalledTimes(12);
  expect(most).toBe(AT_ONCE);
});

it('goes on where a lost connection has cut it', async () => {
  const { library, fetch, state, paths } = await setup();
  const plain = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (url, init) => {
    if (url.endsWith('model.bin')) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      throw new TypeError('Failed to fetch');
    }
    return plain(url, init);
  });
  expect(await library.ensure('big')).toBe(false);
  expect(state('big')).toEqual({ phase: 'failed', reason: 'offline', missing: 5000 });
  await library.look();
  expect(state('big').phase).toBe('failed'); // still said on the screen
  fetch.mockClear();
  fetch.mockImplementation(plain);
  expect(await library.ensure('big')).toBe(true);
  expect(paths()).toEqual(['assets/model.bin']);
});

it.each([
  ['is no longer on the server', undefined],
  ['has another content', 'another version'],
])('stores nothing wrong when a file %s', async (_, content) => {
  const { library, served, state, caches } = await setup();
  if (content === undefined) delete served['assets/big.js'];
  else served['assets/big.js'] = content;
  expect(await library.ensure('big')).toBe(false);
  expect(state('big')).toMatchObject({ phase: 'failed', reason: 'replaced' });
  expect(caches!.paths(base)).not.toContain('assets/big.js');
  expect(caches!.paths(base)).not.toContain('kept/big');
});

it('tries once more after a long silence, then says that the connection is lost', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { library, fetch, state } = await setup();
  fetch.mockImplementation((_, { signal }) => new Promise((_, reject) => signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))));
  const result = library.ensure('small');
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  await vi.advanceTimersByTimeAsync(SILENCE);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(state('small').phase).toBe('loading');
  await vi.advanceTimersByTimeAsync(SILENCE);
  expect(await result).toBe(false);
  expect(state('small')).toEqual({ phase: 'failed', reason: 'offline', missing: 5 });
});

it('stops when asked, without calling it a failure', async () => {
  const { library, fetch, state } = await setup();
  const plain = fetch.getMockImplementation()!;
  fetch.mockImplementation((url, init) => (url.endsWith('model.bin')
    ? new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))))
    : plain(url, init)));
  const result = library.ensure('big');
  expect(library.busy.value).toBe(true);
  await vi.waitFor(() => expect(state('big')).toEqual({ phase: 'loading', done: TOTAL - 5000 }));
  await library.stop('big');
  expect(await result).toBe(false);
  expect(state('big')).toEqual({ phase: 'absent', missing: 5000 });
  expect(library.busy.value).toBe(false);
});

it('says when the device is full, before or during the download', async () => {
  const persist = vi.fn(async () => true);
  const small = await setup({ storage: { estimate: async () => ({ quota: 6000, usage: 5000 }), persist } });
  expect(await small.library.ensure('big')).toBe(false);
  expect(small.state('big')).toEqual({ phase: 'failed', reason: 'full', missing: TOTAL });
  expect(small.fetch).not.toHaveBeenCalled();

  const caches = new FakeCaches();
  const during = await setup({ caches, storage: { estimate: async () => { throw new Error('refused'); }, persist } });
  caches.refuse = Object.assign(new Error(), { name: 'QuotaExceededError' });
  expect(await during.library.ensure('big')).toBe(false);
  expect(during.state('big')).toMatchObject({ phase: 'failed', reason: 'full' });
  expect(persist).toHaveBeenCalledOnce();
  // A small game is still played: nothing has to be kept for that.
  expect(await during.library.ensure('small')).toBe(true);
});

it('plays from the network when nothing can be stored', async () => {
  const none = createLibrary();
  const { fetch } = await setup();
  await none.open(packs, { base, fetch });
  expect(await none.ensure('big')).toBe(true);
  expect(none.state('big').value).toEqual({ phase: 'ready' });
  await none.remove('big');

  const caches = new FakeCaches();
  caches.refuse = new Error('refused');
  const { library } = await setup({ caches });
  expect(await library.ensure('big')).toBe(true);
});

it('removes a game with its files, except those of another kept game', async () => {
  const { library, caches, state, fetch } = await setup();
  await library.ensure('big');
  await library.ensure('other');
  await library.remove('big');
  expect(caches!.paths(base)).toEqual(['assets/other.js', 'assets/shared.js', 'kept/other']);
  expect(state('big')).toEqual({ phase: 'absent', missing: 5003 });
  expect(state('other')).toEqual({ phase: 'ready' });
  await library.remove('other');
  expect(caches!.paths(base)).toEqual([]);
  fetch.mockClear();
  expect(await library.ensure('big')).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('sees what the worker and another tab have stored or removed, and never removes a file of the app', async () => {
  const { library, caches, state } = await setup();
  const app = await caches!.open(`stp-games ${base} 123`);
  await app.put(`${base}assets/small.js`, new Response('small'));
  await app.put(`${base}assets/shared.js`, new Response(site['assets/shared.js']));
  const games = await caches!.open(gamesCache(base));
  for (const path of ['assets/big.js', 'assets/model.bin']) await games.put(base + path, new Response(site[path]));
  await games.put(keptMark(base, 'big'), new Response(''));
  await library.look();
  expect([state('small'), state('big')]).toEqual([{ phase: 'ready' }, { phase: 'ready' }]);
  expect(await library.isReady('big')).toBe(true);
  await library.remove('big');
  expect(caches!.paths(base)).toEqual(['assets/shared.js', 'assets/small.js']);
  expect([library.ids(true), library.ids(false), library.smallTotal.value, library.total('big')]).toEqual([['big', 'other'], ['small'], 5, TOTAL]);
});
