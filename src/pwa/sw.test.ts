import { describe, expect, it, vi } from 'vitest';
import { LIMITS } from './packs';
import { servedPath } from '../voice/hop';
import { FakeCaches, publish, readSite, sharesOf, start, template, type FakeWindow, type Files, type Games } from './testSite';

const build: Files = {
  'index.html': '<script src="./assets/index-1.js">',
  'manifest.webmanifest': '{}',
  'assets/index-1.js': 'one',
  'assets/index-1.css': 'body {}',
  'icons/icon-192.png': 'png',
  'icons/deep/a b.svg': 'svg',
};

const listOf = (site: Files): [string, string][] => JSON.parse(/const FILES = (\[.*?\n\]);/s.exec(site['sw.js'])![1]);
const versionOf = (site: Files) => /const VERSION = '(.*?)';/.exec(site['sw.js'])![1];

describe('file list', () => {
  it('holds every published file, at any depth', async () => {
    const site = await publish({ ...build, 'assets/index-1.js.map': 'map', '.nojekyll': '', 'sw.js': 'previous' });
    expect(listOf(site).map(([path]) => path).sort()).toEqual([
      './', './assets/index-1.css', './assets/index-1.js', './icons/deep/a%20b.svg', './icons/icon-192.png', './manifest.webmanifest',
    ]);
  });

  it('leaves the ergonomics debugger out, and takes it from the server', async () => {
    const base = 'https://family.example/stp-games/';
    const site = await publish({ ...build, 'assets/ergo-D_x-12ab.js': 'debugger' });
    expect(listOf(site)).toEqual(listOf(await publish(build)));
    const worker = start(site, base);
    await worker.run('install');
    expect(worker.fetch.mock.calls.filter(([url]) => String(url).includes('ergo'))).toEqual([]);
    expect(await worker.request(`${base}?debug=ergo`, { mode: 'navigate' })).toBe(build['index.html']);
    // Its name is under assets/, where an old page looks for its files: no cache has it, so the server answers.
    expect(await worker.request(`${base}assets/ergo-D_x-12ab.js`)).toBe('debugger');
    expect(worker.caches.paths(base).filter((path) => path.includes('ergo'))).toEqual([]);
  });

  it('versions the voice bank without listing or installing it', async () => {
    const base = 'https://family.example/stp-games/';
    const clip = `${servedPath}/lea.mp3`;
    const manifest = `${servedPath}/manifest.json`;
    const withVoice = { ...build, [clip]: 'speech', [manifest]: '{}' };
    const site = await publish(withVoice);
    expect(site['sw.js']).not.toContain(servedPath);
    expect(listOf(site)).toEqual(listOf(await publish(build)));
    for (const files of [build, { ...withVoice, [clip]: 'other speech' }, { ...withVoice, [manifest]: '{"clips":[]}' }]) {
      expect(versionOf(await publish(files))).not.toBe(versionOf(site));
    }
    const worker = start(site, base);
    await worker.run('install');
    expect(worker.fetch.mock.calls.filter(([url]) => String(url).includes(servedPath))).toEqual([]);
    expect(await worker.request(base + clip)).toBe('speech');
    expect((await worker.respond(`${base}${servedPath}/missing.mp3`))!.status).toBe(404);
    expect(worker.caches.paths(base).filter((path) => path.startsWith(servedPath))).toEqual([]);
  });

  it('versions the recorded loops in the games manifest and installs only their credits', async () => {
    const base = 'https://family.example/stp-games/';
    const loop = 'music/ile-au-tresor.mp3';
    const credits = 'music/CREDITS.md';
    const withMusic = { ...build, [loop]: 'loop', [credits]: 'credits' };
    const site = await publish(withMusic);
    expect(site['sw.js']).toContain(loop);
    expect(listOf(site).map(([path]) => path)).toContain(`./${credits}`);
    expect(listOf(site).map(([path]) => path)).not.toContain(`./${loop}`);
    for (const files of [build, { ...withMusic, [loop]: 'other loop' }]) {
      expect(versionOf(await publish(files))).not.toBe(versionOf(site));
    }
    const worker = start(site, base);
    await worker.run('install');
    expect(worker.fetch.mock.calls.filter(([url]) => String(url).endsWith(loop))).toEqual([]);
    worker.fetch.mockRejectedValueOnce(new Error('offline'));
    expect(await worker.request(base + credits)).toBe('credits');
  });

  it('enforces the per-file and aggregate limits on public MP3s', async () => {
    const one = 'music/ile-au-tresor.mp3';
    await expect(publish({ ...build, [one]: 'a'.repeat(LIMITS.recordedPiece + 1) })).rejects.toThrow(one);
    const five = Object.fromEntries(Array.from({ length: 5 }, (_, index) =>
      [`music/table-${index}.mp3`, 'a'.repeat(LIMITS.recordedPiece)]));
    await expect(publish({ ...build, ...five })).rejects.toThrow('Recorded music:');
  });

  it('publishes vehicle meshes and textures without precaching them', async () => {
    const files = {
      'race-cars/v1/goblin-high.car': 'geometry', 'race-cars/v1/goblin-high.webp': 'texture',
      'boat-models/v1/petit-port/barque-enfant-low.car': 'geometry', 'boat-models/v1/petit-port/atlas.png': 'texture',
    };
    const site = await publish({ ...build, ...files });
    const base = 'https://family.example/stp-games/';
    expect(listOf(site)).toEqual(listOf(await publish(build)));
    const worker = start(site, base);
    await worker.run('install');
    for (const path of Object.keys(files)) expect(await worker.request(base + path)).toBeNull();
  });

  it('keeps requested Light cars available offline and through version cleanup', async () => {
    const base = 'https://family.example/stp-games/';
    const path = 'race-cars/v3/goblin-light.car';
    const worker = start(await publish({ ...build, [path]: 'geometry' }), base);
    await worker.run('install');
    const car = base + path;
    expect(await worker.caches.match(car)).toBeUndefined();
    expect(await worker.request(car)).toBe('geometry');
    await worker.run('message', { data: { clean: base + 'assets/index-1.js' } });
    worker.fetch.mockRejectedValueOnce(new Error('offline'));
    expect(await worker.request(car)).toBe('geometry');
    await expect(worker.request(base + 'race-cars/v3/selva-low.car')).rejects.toThrow('offline');
  });

  it('preserves heard loops in the games cache without a kept marker', async () => {
    const base = 'https://family.example/stp-games/';
    const path = 'music/ile-au-tresor.mp3';
    const worker = start(await publish({ ...build, [path]: 'loop' }), base);
    await worker.run('install');
    const cache = await worker.caches.open(`stp-games ${base} games`);
    const heard = base + path;
    await cache.put(heard, new Response('loop'));
    await cache.put(base + 'music/removed.mp3', new Response('retired'));
    await worker.run('message', { data: { clean: base + 'assets/index-1.js' } });
    await expect((await cache.match(heard))?.text()).resolves.toBe('loop');
    expect(await cache.match(base + 'music/removed.mp3')).toBeUndefined();
  });

  it('keeps the light cars a page names after downloading them before this worker', async () => {
    const base = 'https://family.example/stp-games/';
    const path = 'race-cars/v3/goblin-light.car';
    const worker = start(await publish({ ...build, [path]: 'geometry', 'race-cars/v3/goblin-light.webp': 'texture' }), base);
    await worker.run('install');
    const car = base + path;
    expect(await worker.caches.match(car)).toBeUndefined();
    await worker.run('message', {
      data: {
        cars: [
          car,
          base + 'race-cars/v3/goblin-light.webp',
          base + 'race-cars/v3/selva-high.car',
          'https://elsewhere.example/race-cars/v3/goblin-light.car',
          `${base}assets/index-1.js`,
        ],
      },
    });
    await expect((await worker.caches.match(car))?.text()).resolves.toBe('geometry');
    expect(await worker.caches.match(base + 'race-cars/v3/goblin-light.webp')).toBeDefined();
    expect(await worker.caches.match(base + 'race-cars/v3/selva-high.car')).toBeUndefined();
    expect(await worker.caches.match('https://elsewhere.example/race-cars/v3/goblin-light.car')).toBeUndefined();
    worker.fetch.mockRejectedValueOnce(new Error('offline'));
    expect(await worker.request(car)).toBe('geometry');
  });

  it('never keeps a redirected or HTML answer as a car', async () => {
    const base = 'https://family.example/stp-games/';
    const path = 'race-cars/v3/goblin-light.car';
    const worker = start(await publish({ ...build, [path]: 'geometry', 'race-cars/v3/selva-low.car': 'geometry', 'race-cars/v3/ioneve-light.webp': 'texture' }), base);
    await worker.run('install');
    const car = base + path;
    worker.fetch.mockResolvedValueOnce(new Response('<html>page</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    expect(await worker.request(car)).toBe('<html>page</html>');
    expect(await worker.caches.match(car)).toBeUndefined();
    const redirected = new Response('geometry');
    Object.defineProperty(redirected, 'redirected', { value: true });
    worker.fetch.mockResolvedValueOnce(redirected);
    const other = base + 'race-cars/v3/selva-low.car';
    expect(await worker.request(other)).toBe('geometry');
    expect(await worker.caches.match(other)).toBeUndefined();
    const texture = base + 'race-cars/v3/ioneve-light.webp';
    worker.fetch.mockResolvedValueOnce(new Response('<html>page</html>', { headers: { 'content-type': 'text/html' } }));
    await worker.run('message', { data: { cars: [texture] } });
    expect(await worker.caches.match(texture)).toBeUndefined();
    expect(await worker.request(car)).toBe('geometry');
    await expect((await worker.caches.match(car))?.text()).resolves.toBe('geometry');
  });

  it('refuses a directory without a page and a worker without its placeholders', async () => {
    await expect(publish({ 'a.js': '' })).rejects.toThrow('index.html');
    await expect(publish(build, '')).rejects.toThrow('__VERSION__');
  });
});

describe('version', () => {
  it('depends on the content alone', async () => {
    const version = versionOf(await publish(build));
    expect(version).toMatch(/^[0-9a-f]{12}$/);
    expect(versionOf(await publish(build))).toBe(version);
    expect(versionOf(await publish({ ...build, 'icons/icon-192.png': 'new' }))).not.toBe(version);
    expect(versionOf(await publish({ ...build, 'assets/new.js': '' }))).not.toBe(version);
    expect(versionOf(await publish(build, `${template}\n`))).not.toBe(version);
  });
});

describe.each(['https://family.example/stp-games/', 'https://games.example/'])('worker at %s', (base) => {
  it('answers every file and the page without a connection', async () => {
    const worker = start(await publish(build), base);
    await worker.run('install');
    await worker.run('activate');
    worker.fetch.mockClear();

    for (const [path, content] of Object.entries(build)) expect(await worker.request(new URL(path, base).href)).toBe(content);
    for (const page of ['', '?source=home', 'index.html', '#/jeu/dames']) {
      expect(await worker.request(base + page, { mode: 'navigate' })).toBe(build['index.html']);
    }
    expect(worker.fetch).not.toHaveBeenCalled();
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
  });

  it('leaves other origins, other methods and unknown files to the browser', async () => {
    const worker = start(await publish(build), base);
    await worker.run('install');
    expect(await worker.request('https://elsewhere.example/assets/index-1.js')).toBeNull();
    expect(await worker.request(`${base}assets/index-1.js`, { method: 'POST' })).toBeNull();
    expect(await worker.request(`${base}unknown.js`)).toBeNull();
    expect(await worker.request(`${new URL(base).origin}/other-site/`, { mode: 'navigate' })).toBeNull();
  });

  it('takes over only when the browser says so, and touches no cache of another site', async () => {
    const first = start(await publish(build), base);
    await first.run('install');
    await first.run('activate');
    const others = [`stp-games ${base}preview/ 123`, 'another-site'];
    for (const name of others) await first.caches.open(name);

    const windows: FakeWindow[] = [{ id: 'new', url: base }];
    const { 'assets/index-1.js': _, ...rest } = build;
    const next = start(await publish({ ...rest, 'index.html': '<script src="./assets/index-2.js">', 'assets/index-2.js': 'two' }), base, first.caches, windows);
    await next.run('install');
    expect(await first.request(base, { mode: 'navigate' })).toBe(build['index.html']);
    expect(next.self.skipWaiting).not.toHaveBeenCalled();
    await next.run('activate');
    expect(next.self.clients.claim).toHaveBeenCalledOnce();
    expect(await next.request(base, { mode: 'navigate' })).toContain('index-2');
    await next.run('message', { data: { clean: `${base}assets/index-2.js` }, source: windows[0] });
    const names = await next.caches.keys();
    expect(names).toEqual(expect.arrayContaining(others));
    expect(names).toHaveLength(others.length + 1);
  });
});

describe('deployments', () => {
  const base = 'https://family.example/stp-games/';

  it('applies an update only when asked', async () => {
    const worker = start(await publish(build), base);
    await worker.run('message', { data: 'something else' });
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
    await worker.run('message', { data: 'apply-update' });
    expect(worker.self.skipWaiting).toHaveBeenCalledOnce();
  });

  it('tells its version, unless it is retired', async () => {
    const site = await publish(build);
    const answer = vi.fn();
    await start(site, base).run('message', { data: 'version', ports: [{ postMessage: answer }] });
    expect(answer.mock.calls).toEqual([[versionOf(site)]]);
    const retired = template.replace('const RETIRED = false;', 'const RETIRED = true;');
    await start(await publish(build, retired), base).run('message', { data: 'version', ports: [{ postMessage: answer }] });
    expect(answer).toHaveBeenCalledOnce();
  });

  it('fails the install on a missing or stale file, then resumes it', async () => {
    const site = await publish(build);
    const script = site['assets/index-1.js'];
    const caches = new FakeCaches();
    delete site['assets/index-1.js'];
    await expect(start(site, base, caches).run('install')).rejects.toThrow('404');
    site['assets/index-1.js'] = 'from another deployment';
    await expect(start(site, base, caches).run('install')).rejects.toThrow('integrity');

    site['assets/index-1.js'] = script;
    const worker = start(site, base, caches);
    await worker.run('install');
    expect(worker.fetch).toHaveBeenCalledOnce();
    expect(await worker.request(`${base}assets/index-1.js`)).toBe('one');
  });

  it('goes back to the network when the browser has dropped the cache', async () => {
    const worker = start(await publish(build), base);
    expect(await worker.request(`${base}assets/index-1.js`)).toBe('one');
    expect(worker.fetch).toHaveBeenCalledOnce();
  });

  it('publishes the announcement of a new address as an ordinary update, which waits and plays offline', async () => {
    const first = start(await publish(build), base);
    await first.run('install');
    await first.run('activate');
    const moved = { ...build, 'index.html': '<script src="./assets/index-2.js">', 'assets/index-2.js': 'https://games.example/' };
    const worker = start(await publish(moved), base, first.caches);
    await worker.run('install');
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
    await worker.run('activate');
    expect(worker.self.registration.unregister).not.toHaveBeenCalled();
    worker.fetch.mockClear();
    expect(await worker.request(base, { mode: 'navigate' })).toBe(moved['index.html']);
    expect(await worker.request(`${base}assets/index-2.js`)).toBe('https://games.example/');
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it('removes itself when retired', async () => {
    const first = start(await publish(build), base);
    await first.run('install');
    const retired = template.replace('const RETIRED = false;', 'const RETIRED = true;');
    expect(retired).not.toBe(template);
    const worker = start(await publish(build, retired), base, first.caches);
    await worker.run('install');
    expect(worker.self.skipWaiting).toHaveBeenCalledOnce();
    await worker.run('activate');
    expect(await worker.caches.keys()).toEqual([]);
    expect(worker.self.registration.unregister).toHaveBeenCalledOnce();
    expect(await worker.request(base, { mode: 'navigate' })).toBeNull();
  });
});

/** The lists of files of a site, as the worker names them. */
const listsOf = (site: Parameters<typeof sharesOf>[0]) => sharesOf(site).map(([path]) => path.replace('./', ''));

describe('games', () => {
  const base = 'https://family.example/stp-games/';
  const kept = (id: string) => `${base}kept/${id}`;
  const page = (version: string) => ({ 'index.html': `<head></head>${version}`, 'icons/icon.svg': 'svg' });
  const one: Files = {
    ...page('1'), 'assets/index-aaaaaaa1.js': 'page 1', 'assets/small-aaaaaaa1.js': 'small 1',
    'assets/big-aaaaaaa1.js': 'big 1', 'assets/model-aaaaaaaa.bin': 'model', 'assets/shared-aaaaaaaa.js': 'shared', 'assets/huge-aaaaaaa1.js': 'huge',
  };
  const two: Files = {
    ...page('2'), 'assets/index-bbbbbbb2.js': 'page 2', 'assets/small-bbbbbbb2.js': 'small 2',
    'assets/big-bbbbbbb2.js': 'big 2', 'assets/model-aaaaaaaa.bin': 'model', 'assets/shared-aaaaaaaa.js': 'shared', 'assets/huge-aaaaaaa1.js': 'huge',
  };
  const games = (end: string): Games => ({
    small: { files: [`assets/small-${end}.js`, 'assets/shared-aaaaaaaa.js'] },
    big: { weight: 'large', files: [`assets/big-${end}.js`, 'assets/model-aaaaaaaa.bin', 'assets/shared-aaaaaaaa.js'] },
    huge: { weight: 'large', files: ['assets/huge-aaaaaaa1.js'] },
  });
  const script = (path: string) => ({ data: { clean: base + path } });

  /** The first version, installed, with the game `big` kept as src/pwa/library.ts does. */
  async function playing(windows: FakeWindow[] = []) {
    const first = start(await publish(one, template, games('aaaaaaa1')), base, new FakeCaches(), windows);
    await first.run('install');
    await first.run('activate');
    const cache = await first.caches.open(`stp-games ${base} games`);
    for (const path of ['assets/big-aaaaaaa1.js', 'assets/model-aaaaaaaa.bin']) await cache.put(base + path, new Response(one[path]));
    await cache.put(kept('big'), new Response(''));
    return first;
  }
  const deploy = async (first: { caches: FakeCaches }, windows: FakeWindow[] = [], site = two) =>
    start(await publish(site, template, games('bbbbbbb2')), base, first.caches, windows);

  it('installs the page and the small games, and no large one', async () => {
    const site = await publish(one, template, games('aaaaaaa1'));
    const worker = start(site, base);
    await worker.run('install');
    expect(worker.caches.paths(base)).toEqual(['', 'assets/index-aaaaaaa1.js', ...listsOf(site), 'assets/shared-aaaaaaaa.js', 'assets/small-aaaaaaa1.js', 'icons/icon.svg']);
    // A large game comes from the network, through the worker.
    expect(await worker.request(`${base}assets/huge-aaaaaaa1.js`)).toBe('huge');
  });

  it('takes the boxes of the shelves one by one as they are seen, all of them after a game, and carries them to the next version', async () => {
    const shelf = (name: string) => `assets/_virtual_shelf-${name}-aaaaaaaa.js`;
    const drawn = { [shelf('cartes')]: 'cards', [shelf('calcul')]: 'numbers' };
    const worker = start(await publish({ ...one, ...drawn }, template, games('aaaaaaa1')), base);
    await worker.run('install');
    const boxes = (from = worker) => from.caches.paths(base).filter((path) => path.includes('shelf'));
    expect(boxes()).toEqual([]);
    expect(await worker.request(base + shelf('cartes'))).toBe('cards');
    expect(boxes()).toEqual([shelf('cartes')]);
    // Those that the page had shown before this worker came: the page names all that it has loaded.
    const early = start(await publish({ ...one, ...drawn }, template, games('aaaaaaa1')), base);
    await early.run('install');
    await early.run('message', { data: { seen: [base, `${base}assets/huge-aaaaaaa1.js`, base + shelf('calcul')] } });
    expect(boxes(early)).toEqual([shelf('calcul')]);
    expect(early.caches.paths(base)).not.toContain('assets/huge-aaaaaaa1.js');
    await worker.run('message', { data: 'boxes' });
    expect(boxes()).toEqual([shelf('calcul'), shelf('cartes')]);
    // Without a connection from here on.
    worker.fetch.mockClear();
    expect(await worker.request(base + shelf('calcul'))).toBe('numbers');
    expect(worker.fetch).not.toHaveBeenCalled();

    const next = await deploy(worker, [], { ...two, ...drawn });
    await next.run('install');
    expect(next.fetch.mock.calls.filter(([url]) => String(url).includes('shelf'))).toEqual([]);
    expect(next.caches.paths(base).filter((path) => path === shelf('cartes'))).toHaveLength(2); // in the cache of each version
  });

  it('keeps the worlds of a small game through the version that makes parts of them, without a connection', async () => {
    const page = { 'index.html': '<head></head>', 'assets/index-00000000.js': 'page' };
    const before = await publish({ ...page, 'assets/hop-00000001.js': 'game with all its worlds' }, template, { hop: { files: ['assets/hop-00000001.js'] } });
    const worlds = ['assets/port-00000002.js', 'assets/marche-00000002.js'];
    const split = { ...page, 'assets/hop-00000002.js': 'game', [worlds[0]]: 'port', [worlds[1]]: 'marche', 'assets/later-00000002.js': 'all of them' };
    const games = { hop: { files: ['assets/hop-00000002.js'] }, 'hop/port': { files: [worlds[0]] }, 'hop/marche': { files: [worlds[1]] } };
    const after = await publish(split, template, games, ['assets/later-00000002.js', ...worlds]);
    const caches = new FakeCaches();
    await start(before, base, caches).run('install');
    // The worlds come with the version: nobody has asked for one, and none has a mark.
    await start(after, base, caches).run('install');
    const offline = start(after, base, caches, [], {});
    for (const path of worlds) expect(await offline.request(base + path)).toBe(split[path as keyof typeof split]);
    expect(offline.fetch).not.toHaveBeenCalled();
    // One that does not come stops the whole version, and the former one stays.
    const { [worlds[1]]: _, ...cut } = after;
    await expect(start(after, base, new FakeCaches(), [], cut).run('install')).rejects.toThrow();
  });

  it('writes the files of every game in lists that the page names and that the worker keeps, with their size, the same for the same build', async () => {
    const site = await publish(one, template, games('aaaaaaa1'));
    const { packs } = readSite(site);
    const [list] = /<meta name="packs" content="\.\/(assets\/packs-[\w-]{8}\.json)">/.exec(site['index.html'])!.slice(1);
    expect(/const FILES = (\[.*?\n\]);/s.exec(site['sw.js'])![1]).toContain(list);
    expect(packs.map(({ id, large }) => [id, large])).toEqual([['big', true], ['huge', true], ['small', undefined]]);
    expect(packs[2].files[0]).toEqual(['./assets/small-aaaaaaa1.js', expect.stringMatching(/^sha256-.{44}$/), 7]);
    expect(await publish(one, template, games('aaaaaaa1'))).toEqual(site);
  });

  it('updates a kept game with the version, asks only for the changed files, and leaves the other games', async () => {
    const first = await playing();
    const next = await deploy(first);
    await next.run('install');
    const lists = listsOf(await publish(two, template, games('bbbbbbb2')));
    expect(next.fetch.mock.calls.map(([url]) => (url as string).slice(base.length)).sort()).toEqual([
      '', 'assets/big-bbbbbbb2.js', 'assets/index-bbbbbbb2.js', ...lists, 'assets/small-bbbbbbb2.js',
    ]);
    next.fetch.mockClear();
    for (const path of games('bbbbbbb2').big.files) expect(await next.request(base + path)).toBe(two[path]);
    expect(next.fetch).not.toHaveBeenCalled();
    expect(next.caches.paths(base)).not.toContain('assets/huge-aaaaaaa1.js');
  });

  it('keeps the previous version when a file of a kept game is missing, then asks for that file only', async () => {
    const first = await playing();
    const { 'assets/big-bbbbbbb2.js': late, ...partial } = await publish(two, template, games('bbbbbbb2'));
    await expect(start(partial, base, first.caches).run('install')).rejects.toThrow('404');
    expect(await first.request(`${base}assets/big-aaaaaaa1.js`)).toBe('big 1');
    const next = start({ ...partial, 'assets/big-bbbbbbb2.js': late }, base, first.caches);
    await next.run('install');
    expect(next.fetch.mock.calls.map(([url]) => url)).toEqual([`${base}assets/big-bbbbbbb2.js`]);
  });

  it('downloads again a stored file that is damaged, instead of copying it', async () => {
    const first = await playing();
    for (const [name, store] of first.caches.stores) if (!name.endsWith('games')) store.set(`${base}assets/shared-aaaaaaaa.js`, new Response('damaged'));
    const next = await deploy(first);
    await next.run('install');
    expect(await next.request(`${base}assets/shared-aaaaaaaa.js`)).toBe('shared');
  });

  it('is not ready when a file was removed during the install', async () => {
    const first = await playing();
    const next = await deploy(first);
    const { open } = first.caches;
    first.caches.open = async (name) => {
      const cache = await open(name);
      return { ...cache, put: async (url, response) => {
        await cache.put(url, response);
        if (url.endsWith('big-bbbbbbb2.js')) await cache.delete(url);
      } };
    };
    await expect(next.run('install')).rejects.toThrow('Lost during the install');
  });

  it('gives every file of its version to an old page, without the network, for as long as it is open', async () => {
    const old = { id: 'old', url: `${base}#/jeu/big` };
    const fresh = { id: 'new', url: base };
    const windows = [old];
    const first = await playing(windows);
    const next = await deploy(first, windows);
    await next.run('install');
    await next.run('activate');
    windows.push(fresh);
    await next.run('message', { ...script('assets/index-bbbbbbb2.js'), source: fresh });
    // From now on, the new worker answers the old page too.
    next.fetch.mockClear();
    for (const { files } of [games('aaaaaaa1').small, games('aaaaaaa1').big]) {
      for (const path of files) expect(await next.request(base + path)).toBe(one[path]);
    }
    expect(next.fetch).not.toHaveBeenCalled();
    // A file that no cache has is never replaced with one of another version.
    expect((await next.respond(`${base}assets/other-aaaaaaa1.js`))!.status).toBe(404);

    // The new page is alone: the older files go, the kept game and its unchanged files stay.
    windows.shift();
    await next.run('message', { ...script('assets/index-bbbbbbb2.js'), source: fresh });
    expect(next.caches.paths(base, 'games')).toEqual(['assets/big-bbbbbbb2.js', 'assets/model-aaaaaaaa.bin', 'kept/big']);
    expect((await next.caches.keys()).filter((name) => name.includes(base))).toHaveLength(2);
  });

  it('never cleans for an old page, beside another window, or while a newer version is on its way', async () => {
    const windows: FakeWindow[] = [{ id: 'only', url: base }];
    const first = await playing(windows);
    const next = await deploy(first, windows);
    await next.run('install');
    await next.run('activate');
    const before = next.caches.paths(base);
    const answer = vi.fn();
    const ports = [{ postMessage: answer }];
    const nothing = async (message: object) => {
      await next.run('message', { ...message, ports });
      expect(next.caches.paths(base)).toEqual(before);
      expect(answer).toHaveBeenLastCalledWith(false); // the page asks again later
    };
    await nothing({ ...script('assets/index-aaaaaaa1.js'), source: windows[0] });
    windows.push({ id: 'other', url: `${base}#/jeu/small` });
    await nothing({ ...script('assets/index-bbbbbbb2.js'), source: windows[0] });
    windows.pop();
    for (const state of ['installing', 'waiting'] as const) {
      next.self.registration[state] = {};
      await nothing({ ...script('assets/index-bbbbbbb2.js'), source: windows[0] });
      next.self.registration[state] = null;
    }
    // A page of another site of the same origin does not count.
    windows.push({ id: 'elsewhere', url: 'https://family.example/other/' });
    await next.run('message', { ...script('assets/index-bbbbbbb2.js'), source: windows[0], ports });
    expect(next.caches.paths(base)).not.toContain('assets/small-aaaaaaa1.js');
    expect(answer).toHaveBeenLastCalledWith(true);
    expect(answer).toHaveBeenCalledTimes(5);
  });

  it('keeps an interrupted download for later', async () => {
    const windows = [{ id: 'only', url: base }];
    const first = await playing(windows);
    await (await first.caches.open(`stp-games ${base} games`)).delete(kept('big'));
    await first.run('message', { ...script('assets/index-aaaaaaa1.js'), source: windows[0] });
    expect(first.caches.paths(base, 'games')).toEqual(['assets/big-aaaaaaa1.js', 'assets/model-aaaaaaaa.bin']);
  });

  it('deletes the large games too when it is retired', async () => {
    const first = await playing();
    const retired = start(await publish(one, template.replace('const RETIRED = false;', 'const RETIRED = true;'), games('aaaaaaa1')), base, first.caches);
    await retired.run('install');
    await retired.run('activate');
    expect(await retired.caches.keys()).toEqual([]);
    expect(retired.self.clients.claim).not.toHaveBeenCalled();
  });
});
