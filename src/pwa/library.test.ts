import { effect } from '@preact/signals';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AT_ONCE, createLibrary, SILENCE, type Device, type PackState } from './library';
import { shareOf } from '../core/shares';
import { gamesCache, keptMark, type Pack, type PackFile } from './pack';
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

async function setup({ caches = new FakeCaches() as FakeCaches | undefined, files = site, storage, list = packs, scene, stops }:
{ caches?: FakeCaches; files?: Record<string, string>; storage?: Device['storage']; list?: Pack[]; scene?: PackFile[]; stops?: Device['stops'] } = {}) {
  const served = { ...files };
  const fetch = vi.fn(async (url: string, _init: RequestInit) => {
    const content = served[url.slice(base.length)];
    return content === undefined ? new Response('', { status: 404 }) : new Response(inParts(content, 1000));
  });
  const library = createLibrary();
  await library.open(list, { base, fetch, caches: caches as unknown as CacheStorage | undefined, storage, stops }, scene);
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

it('leaves the rest of the shell out of the size of the small games, whose lists have it', async () => {
  const library = createLibrary();
  const list = [await pack('one', false, 'assets/shared.js', 'assets/small.js'), await pack('two', false, 'assets/shared.js', 'assets/other.js')];
  const device = { base, fetch: async () => new Response(''), caches: undefined };
  await library.open(list, device);
  expect(library.smallTotal.value).toBe(23);
  await library.open(list, device, [], [list[0].files[0]]);
  expect(library.smallTotal.value).toBe(10);
  expect(library.total('one')).toBe(18); // what the game needs, as before
});

it('keeps a part once it has come, apart from the list of the games, and removes it with its game', async () => {
  const list = [packs[0], packs[1], { ...(await pack('big/two', false, 'assets/other.js', 'assets/shared.js')), part: true as const }];
  const { library, caches, state, paths } = await setup({ list });
  expect([library.ids(true), library.ids(false), library.smallTotal.value]).toEqual([['big'], ['small'], 5]);
  expect(state('big/two')).toEqual({ phase: 'absent', missing: 18 });
  await library.ensure('big');
  expect(await library.ensure('big/two')).toBe(true);
  expect(paths()).toEqual(['assets/big.js', 'assets/model.bin', 'assets/other.js', 'assets/shared.js']);
  expect(caches!.paths(base)).toEqual([...paths(), 'kept/big', 'kept/big/two'].sort());
  await library.remove('big');
  expect(caches!.paths(base)).toEqual([]);
  expect(state('big/two')).toEqual({ phase: 'absent', missing: 18 });
});

it('gives a part to the round when the device is full, without saying that it is kept', async () => {
  const caches = new FakeCaches();
  const { library } = await setup({ caches, list: [{ ...packs[0], id: 'game/two', part: true }] });
  caches.refuse = Object.assign(new Error(), { name: 'QuotaExceededError' });
  expect(await library.ensure('game/two')).toBe(true);
  expect(caches.paths(base)).toEqual([]);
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

/** Two games in 3D that share a part, which the page asks for early. */
async function setup3D(options: Parameters<typeof setup>[0] = {}) {
  const files = { 'assets/solid.js': 's'.repeat(3000), 'assets/a.js': 'a', 'assets/b.js': 'b' };
  const [solid, a, b] = await Promise.all(Object.entries(files).map(([path, content]) => file(path, content)));
  const given = await setup({ files, list: [{ id: 'a', files: [solid, a] }, { id: 'b', files: [solid, b] }], scene: [solid], ...options });
  // The part comes when the test says so.
  const plain = given.fetch.getMockImplementation()!;
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  given.fetch.mockImplementation(async (url, init) => {
    if (url.endsWith('solid.js')) {
      await Promise.race([arrived, new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))))]);
    }
    return plain(url, init);
  });
  const count = () => given.paths().filter((path) => path === 'assets/solid.js').length;
  return { ...given, arrive, count };
}
const SOLID = `${base}assets/solid.js`;

it('downloads the 3D part once for the page and the games that ask for it at the same time', async () => {
  const { library, arrive, count, state, caches } = await setup3D();
  const early = library.ensureEarly();
  const games = [library.ensure('a'), library.ensure('b')];
  await vi.waitFor(() => expect([state('a'), state('b')]).toEqual([{ phase: 'loading', done: 1 }, { phase: 'loading', done: 1 }]));
  arrive();
  expect(await early).toEqual([SOLID]);
  expect(await Promise.all(games)).toEqual([true, true]);
  expect(count()).toBe(1);
  expect(caches!.paths(base)).toEqual(['assets/a.js', 'assets/b.js', 'assets/solid.js']);
  // Nor again later.
  expect(await library.ensureEarly()).toEqual([SOLID]);
  expect(await library.ensure('a')).toBe(true);
  expect(count()).toBe(1);
});

it.each([[true, 1], [true, 2], [false, 1]])('asks once again for a 3D part that the page has cut (early: %s, cuts: %i)', async (early, cuts) => {
  let stops = 0;
  const { library, fetch, arrive, count, state, caches } = await setup3D({ stops: () => stops });
  const plain = fetch.getMockImplementation()!;
  let cut = () => {};
  fetch.mockImplementation((url, init) => (url === SOLID
    ? Promise.race([plain(url, init), new Promise<Response>((_, reject) => (cut = () => reject(new TypeError('Failed to fetch'))))])
    : plain(url, init)));
  const scene = early ? library.ensureEarly() : undefined;
  if (early) await vi.waitFor(() => expect(count()).toBe(1));
  const games = [library.ensure('a'), library.ensure('b')];
  for (let turn = 1; turn <= cuts; turn++) {
    await vi.waitFor(() => expect(count()).toBe(turn));
    stops++; // as stayHere does, in the same turn as window.stop
    cut();
  }
  await vi.waitFor(() => expect(count()).toBe(cuts + 1));
  expect([state('a').phase, state('b').phase]).toEqual(['loading', 'loading']);
  arrive();
  expect(await Promise.all(games)).toEqual([true, true]);
  if (early) expect(await scene).toEqual([SOLID]);
  expect(count()).toBe(cuts + 1);
  expect(caches!.paths(base)).toContain('assets/solid.js');
});

it('gives no address to read ahead when the 3D part could not be stored', async () => {
  const caches = new FakeCaches();
  caches.refuse = new Error('refused');
  const { library, arrive } = await setup3D({ caches });
  arrive();
  expect(await library.ensureEarly()).toEqual([]);
});

it('does not hold a new version for the early download, and tells the game that joins it what has come', async () => {
  const { library, arrive, count } = await setup3D();
  const early = library.ensureEarly();
  await vi.waitFor(() => expect(count()).toBe(1));
  expect(library.busy.value).toBe(false);
  const seen: number[] = [];
  const stop = effect(() => {
    const now = library.state('a').value;
    if (now.phase === 'loading') seen.push(now.done);
  });
  const game = library.ensure('a');
  arrive();
  await Promise.all([early, game]);
  stop();
  expect(seen).toEqual([...seen].sort((x, y) => x - y));
  expect(seen.at(-1)).toBe(3001);
});

it('keeps the download for the others when one stops waiting, and ends it with the last one', async () => {
  const { library, arrive, count, state } = await setup3D();
  const [a, b] = [library.ensure('a'), library.ensure('b')];
  await vi.waitFor(() => expect(count()).toBe(1));
  await library.stop('a');
  expect([await a, state('a').phase, state('b').phase]).toEqual([false, 'absent', 'loading']);
  await library.stop('b');
  expect([await b, state('b').phase]).toEqual([false, 'absent']);
  // Asked for again, it starts again.
  const again = library.ensure('a');
  arrive();
  expect(await again).toBe(true);
  expect(count()).toBe(2);
});

it('says nothing when the early download fails, then gives the state of any game to the one that needs it', async () => {
  const { library, fetch, state } = await setup3D();
  const plain = fetch.getMockImplementation()!;
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  expect(await library.ensureEarly()).toEqual([]);
  expect(state('a').phase).toBe('absent');
  expect(console.error).not.toHaveBeenCalled();
  expect(await library.ensure('a')).toBe(false);
  expect(state('a')).toMatchObject({ phase: 'failed', reason: 'offline' });
  fetch.mockImplementation(plain);
  fetch.mockImplementation(async (url) => new Response(url.endsWith('solid.js') ? 's'.repeat(3000) : 'a'));
  expect(await library.ensure('a')).toBe(true);
});

it('asks for nothing when it is stopped before the request leaves', async () => {
  const { library, fetch, caches, state } = await setup3D();
  const { match } = caches!;
  let looks = 0;
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  // The second look at the caches, just before the request, takes its time.
  caches!.match = async (url) => {
    if (++looks > 2) await held;
    return match(url);
  };
  const game = library.ensure('a');
  await vi.waitFor(() => expect(looks).toBeGreaterThan(2));
  const stopped = library.stop('a');
  answer();
  await stopped;
  expect([await game, state('a').phase]).toEqual([false, 'absent']);
  expect(fetch).not.toHaveBeenCalled();
});

it('starts a new request rather than follow one that has just been given up', async () => {
  const { library, arrive, count, state } = await setup3D();
  const a = library.ensure('a');
  await vi.waitFor(() => expect(count()).toBe(1));
  // Not awaited: the request that ends is still there when the other game asks for the same file.
  const b = library.ensure('b');
  const stopped = library.stop('a');
  arrive();
  await stopped;
  expect([await a, await b, state('b').phase]).toEqual([false, true, 'ready']);
});

it.each([['a part', { part: true as const }], ['a large game', { large: true as const }]])('does not say that %s is kept when a file of it could not be stored', async (_, kind) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const caches = new FakeCaches();
  const { large: _large, ...rest } = packs[0];
  const { library } = await setup({ caches, list: [{ ...rest, ...kind, id: 'game/two' }] });
  caches.refuse = new Error('any other reason');
  const kept = library.ensure('game/two');
  await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
  caches.refuse = null; // the mark itself could be stored
  expect(await kept).toBe(true);
  expect(caches.paths(base).filter((path) => path.startsWith('kept/'))).toEqual([]);
});

/** The lists in two shares, as a published page has them, and a server that can be cut. */
async function setupShares(ids = ['small', 'big', 'other']) {
  const texts = [0, 1].map((share) => JSON.stringify(packs.filter(({ id }) => ids.includes(id) && shareOf(id, 2) === share)));
  const files = await Promise.all(texts.map(async (text, share) => {
    const [path, integrity] = await file(`assets/packs-${share}.json`, text);
    return [path, integrity.slice(0, 'sha256-'.length + 8), 0] as const; // the page has the beginning only
  }));
  const served: Record<string, string> = { ...site, 'assets/packs-0.json': texts[0], 'assets/packs-1.json': texts[1] };
  let online = true;
  const fetch = vi.fn(async (url: string, _init: RequestInit) => {
    if (!online) throw new TypeError('Failed to fetch');
    const content = served[url.slice(base.length)];
    return content === undefined ? new Response('', { status: 404 }) : new Response(content);
  });
  const library = createLibrary();
  const caches = new FakeCaches();
  library.openShares({ files, read: (text) => ({ packs: JSON.parse(text) as Pack[], early: [packs[0].files[0]], rest: [] }) }, { base, fetch, caches: caches as unknown as CacheStorage });
  const lists = () => fetch.mock.calls.map(([url]) => url).filter((url) => url.endsWith('.json')).length;
  return { library, fetch, served, lists, connect: (value: boolean) => { online = value; } };
}

it('asks for the share of a game when the game is opened, once, and for no other', async () => {
  const { library, fetch, lists } = await setupShares();
  expect(library.hasLists).toBe(true);
  expect(library.state('small').value).toEqual({ phase: 'absent', missing: 0 });
  expect(fetch).not.toHaveBeenCalled();
  const seen: string[] = [];
  const stop = effect(() => { seen.push(library.state('small').value.phase); });
  expect(await Promise.all([library.ensure('small'), library.ensure('small'), library.isReady('small')])).toEqual([true, true, expect.any(Boolean)]);
  stop();
  expect(seen.at(-1)).toBe('ready'); // who followed the game before its list goes on
  expect(lists()).toBe(1);
  await library.look();
  expect(lists()).toBe(2);
  await library.look();
  expect(lists()).toBe(2);
  expect(library.ids(false)).toEqual(['small']);
  expect(library.ids(true).sort()).toEqual(['big', 'other']);
  // A part that no list names comes with its game: there is nothing to wait for.
  expect(library.state('small/first').value).toEqual({ phase: 'ready' });
  expect(await library.ensure('small/first')).toBe(true);
  expect(await library.ensureEarly()).toEqual([`${base}assets/small.js`]);
});

it('says of a missing share what it says of a missing file, and tries again', async () => {
  const { library, served, lists, connect } = await setupShares();
  connect(false);
  expect(await library.isReady('big')).toBe(false);
  expect(await library.ensure('small')).toBe(false);
  expect(library.state('small').value).toEqual({ phase: 'failed', reason: 'offline', missing: 0 });
  await library.look(); // nothing breaks
  connect(true);
  expect(await library.ensure('small')).toBe(true);
  expect(library.state('small').value).toEqual({ phase: 'ready' });

  const other = await setupShares();
  const name = `assets/packs-${shareOf('small', 2)}.json`;
  other.served[name] = '<!doctype html>'; // a host that answers every address with a page
  expect(await other.library.ensure('small')).toBe(false);
  expect(other.library.state('small').value).toMatchObject({ phase: 'failed', reason: 'replaced' });
  delete other.served[name];
  expect(await other.library.ensure('small')).toBe(false);
  expect(other.library.state('small').value).toMatchObject({ phase: 'failed', reason: 'replaced' });
  expect([lists(), served[name]]).toEqual([expect.any(Number), expect.any(String)]);
});
