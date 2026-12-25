// Two tabs, two versions. The worker, the library and the opening are the real ones; the browser and the server are in memory.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameModule } from '../../core/contract';
import { createLibrary, SILENCE } from '../../pwa/library';
import { readShare } from '../../pwa/pack';
import { FakeCaches, publish, readSite, sharesOf, serve, start, template, type FakeWindow, type Files, type Games } from '../../pwa/testSite';
import type { GameCard } from '../catalogue/card';

vi.mock('../games', () => ({ loadGame: () => { throw new Error('Given by each tab'); }, loadPart: vi.fn(), hasPart: vi.fn() }));
const { createOpenings } = await import('./opening');

const base = 'https://family.example/stp-games/';
const card = (id: string): GameCard => ({ meta: { id, title: id, summary: '', learning: '', players: 1 } });

/** Every file says its version. The model and the shared code of the large game are the same in both. */
const filesOf = (version: 1 | 2): Files => ({
  'index.html': `<head></head>page ${version}`,
  [`assets/index-0000000${version}.js`]: `page ${version}`,
  [`assets/small-0000000${version}.js`]: `small ${version}`,
  [`assets/rules-0000000${version}.js`]: `rules ${version}`,
  [`assets/tale-0000000${version}.js`]: `tale ${version}`,
  [`assets/large-0000000${version}.js`]: `large ${version}`,
  [`assets/track-0000000${version}.js`]: `track ${version}`,
  'assets/model-00000000.bin': 'model',
});
const gamesOf = (version: 1 | 2): Games => ({
  small: { files: [`assets/small-0000000${version}.js`, `assets/rules-0000000${version}.js`] },
  'small/tale': { files: [`assets/tale-0000000${version}.js`] },
  large: { weight: 'large', files: [`assets/large-0000000${version}.js`, `assets/track-0000000${version}.js`, 'assets/model-00000000.bin'] },
});
const site = { 1: await publish(filesOf(1), template, gamesOf(1)), 2: await publish(filesOf(2), template, gamesOf(2)) };
const expected = (id: 'small' | 'large', version: 1 | 2) => gamesOf(version)[id].files.map((path) => filesOf(version)[path]).sort();

class Browser {
  caches = new FakeCaches();
  windows: FakeWindow[] = [];
  /** What the server has now. */
  server: Files = { ...site[1] };
  worker: ReturnType<typeof start> | null = null;
  /** Files that a page asked to the server, past the worker. */
  asked: string[] = [];
  /** Called before each file that a tab reads. */
  onRead: () => Promise<void> = async () => {};

  async install(version: 1 | 2) {
    const next = start(site[version], base, this.caches, this.windows, this.server);
    await next.run('install');
    return next;
  }
  async activate(next: ReturnType<typeof start>) {
    await next.run('activate');
    this.worker = next; // it answers every tab from now on, the older ones too
  }
  /** Replaces the files of the server, as a host may do. */
  deploy(version: 1 | 2, keep = false) {
    if (!keep) for (const path of Object.keys(this.server)) delete this.server[path];
    Object.assign(this.server, site[version]);
  }
  /** What a page of the browser receives: the answer of the worker, or else of the server. */
  async read(url: string): Promise<Response> {
    await this.onRead();
    const before = this.worker?.fetch.mock.calls.length ?? 0;
    const response = (await this.worker?.respond(url)) ?? (await serve(this.server, base)(url));
    if (!this.worker || this.worker.fetch.mock.calls.length > before) this.asked.push(url.slice(base.length));
    return response;
  }

  /** Opens the page of this version in a new tab. `late`: its lists of files have not come yet. */
  async open(version: 1 | 2, { late = false } = {}) {
    const window: FakeWindow = { id: `tab ${this.windows.length} of ${version}`, url: base };
    this.windows.push(window);
    const packs = readSite(site[version]).packs;
    const library = createLibrary();
    library.openShares({ files: sharesOf(site[version]), read: readShare }, { base, fetch: (url) => this.read(url), caches: this.caches as unknown as CacheStorage });
    if (!late) await library.look();
    /** Imports the files of the game one after the other. The module holds what each one says. */
    const load = vi.fn(async ({ meta }: GameCard) => {
      const code: string[] = [];
      for (const [path] of packs.find(({ id }) => id === meta.id)!.files) {
        const response = await this.read(new URL(path, base).href);
        if (!response.ok) throw new TypeError(`Failed to fetch dynamically imported module: ${path}`);
        code.push(await response.text());
      }
      return { code: code.sort() } as unknown as GameModule;
    });
    const parts = new Map<string, string>();
    const openings = createOpenings(library, load, {
      has: (id, value) => parts.has(`${id}/${value}`),
      load: async (id, value) => {
        const response = await this.read(new URL(packs.find((pack) => pack.id === `${id}/${value}`)!.files[0][0], base).href);
        if (!response.ok) throw new TypeError('Failed to fetch dynamically imported module');
        parts.set(`${id}/${value}`, await response.text());
      },
    });
    return {
      library, openings, load, parts,
      codeOf: (id: string) => {
        const opening = openings.state(id).peek();
        return opening.phase === 'open' ? (opening.module as unknown as { code: string[] }).code : opening.phase;
      },
      clean: () => this.worker!.run('message', { data: { clean: `${base}assets/index-0000000${version}.js` }, source: window }),
      close: () => void this.windows.splice(this.windows.indexOf(window), 1),
    };
  }
  /** Another tab takes the new version, starts again and asks for the older files to go. */
  async applyElsewhere() {
    await this.activate(await this.install(2));
    const other = await this.open(2);
    await other.clean();
    return other;
  }
}

let browser: Browser;
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  browser = new Browser();
  await browser.activate(await browser.install(1));
});

describe.each(['small', 'large'] as const)('a %s game on this device', (id) => {
  // The version is applied before the first file is read, then before the second one, and so on, then after the last one.
  it.each([0, 1, 2, 3])('gets all its files, of its own version, when another version is applied after %i of them', async (moment) => {
    const tab = await browser.open(1);
    if (id === 'large') {
      await tab.library.ensure('large');
      browser.asked = [];
    }
    let read = 0;
    let applied = false;
    const apply = async () => {
      if (applied) return;
      applied = true;
      browser.deploy(2);
      await browser.applyElsewhere();
    };
    browser.onRead = async () => {
      if (read++ === moment) await apply();
    };
    await tab.openings.enter(card(id));
    await apply();
    expect(tab.codeOf(id)).toEqual(expected(id, 1));
    expect(browser.asked).toEqual([]);
    expect(tab.load).toHaveBeenCalledOnce();
  });

  it('can still be opened by an old tab long after another version is applied, even without a connection', async () => {
    const tab = await browser.open(1);
    if (id === 'large') await tab.library.ensure('large');
    browser.deploy(2);
    const other = await browser.applyElsewhere();
    await other.clean();
    for (const path of Object.keys(browser.server)) delete browser.server[path];
    browser.asked = [];
    await tab.openings.enter(card(id));
    await other.openings.enter(card(id));
    expect(tab.codeOf(id)).toEqual(expected(id, 1));
    expect(other.codeOf(id)).toEqual(expected(id, 2));
    expect(browser.asked).toEqual([]);
  });
});

it('finds the lists of files of its version, even when another one is applied before they are asked for, without a connection', async () => {
  const tab = await browser.open(1, { late: true });
  browser.deploy(2);
  const other = await browser.applyElsewhere();
  await other.clean();
  for (const path of Object.keys(browser.server)) delete browser.server[path];
  browser.asked = [];
  await tab.openings.enter(card('small'));
  expect(tab.codeOf('small')).toEqual(expected('small', 1));
  expect(browser.asked).toEqual([]);
});

it('goes on with the download of a large game of the old version while the server has it', async () => {
  const tab = await browser.open(1);
  let read = 0;
  browser.onRead = async () => {
    if (read++ !== 1) return;
    browser.deploy(2, true); // a host that keeps the previous files
    await browser.applyElsewhere();
  };
  await tab.openings.ask(card('large'));
  expect(tab.codeOf('large')).toEqual(expected('large', 1));
});

it('never mixes two versions when the server no longer has a file, and keeps what the new version can use', async () => {
  const tab = await browser.open(1);
  browser.deploy(2);
  const other = await browser.applyElsewhere();
  await tab.openings.ask(card('large'));
  expect(tab.codeOf('large')).toBe('waiting');
  expect(tab.library.state('large').peek()).toMatchObject({ phase: 'failed', reason: 'replaced' });
  expect(tab.load).not.toHaveBeenCalled();
  browser.asked = [];
  await other.openings.ask(card('large'));
  expect(other.codeOf('large')).toEqual(expected('large', 2));
  expect(browser.asked).not.toContain('assets/small-00000002.js');
});

it('opens a game that is already in memory without any file, and only once', async () => {
  const tab = await browser.open(1);
  await tab.openings.enter(card('small'));
  browser.deploy(2);
  await browser.applyElsewhere();
  browser.caches.stores.clear();
  for (const path of Object.keys(browser.server)) delete browser.server[path];
  await tab.openings.enter(card('small'));
  await tab.openings.ask(card('small'));
  expect(tab.codeOf('small')).toEqual(expected('small', 1));
  expect(tab.load).toHaveBeenCalledOnce();
});

it('asks for a part only when it is chosen, then keeps it without a connection, in the next version too', async () => {
  const tab = await browser.open(1);
  await tab.openings.enter(card('small'));
  expect(browser.caches.paths(base)).not.toContain('assets/tale-00000001.js');
  expect(tab.openings.part('small', 'tale').value).toBe('loading');
  expect(browser.asked).toEqual([]);
  await Promise.all([tab.openings.askPart('small', 'tale'), tab.openings.askPart('small', 'tale')]);
  expect([tab.openings.part('small', 'tale').value, tab.parts.get('small/tale')]).toEqual(['open', 'tale 1']);
  expect(browser.asked).toEqual(['assets/tale-00000001.js']);

  // The new version brings the part with it: nothing is asked any more, even once the server is gone.
  browser.deploy(2);
  const next = await browser.applyElsewhere();
  tab.close();
  await next.clean();
  expect(browser.caches.paths(base).filter((path) => path.includes('tale'))).toEqual(['assets/tale-00000002.js', 'kept/small/tale']);
  for (const path of Object.keys(browser.server)) delete browser.server[path];
  browser.asked = [];
  await next.openings.askPart('small', 'tale');
  expect([next.openings.part('small', 'tale').value, next.parts.get('small/tale')]).toEqual(['open', 'tale 2']);
  expect(browser.asked).toEqual([]);
});

it('says that a part has not come, and opens it at the next attempt', async () => {
  const tab = await browser.open(1);
  const part = tab.openings.part('small', 'tale');
  browser.onRead = () => Promise.reject(new TypeError('Failed to fetch'));
  await tab.openings.askPart('small', 'tale');
  expect([part.value, tab.library.state('small/tale').value]).toMatchObject(['waiting', { phase: 'failed', reason: 'offline' }]);
  browser.onRead = async () => {};
  await tab.openings.askPart('small', 'tale');
  expect(part.value).toBe('open');
});

it('deletes the older files once the old tab is closed, and only then', async () => {
  const tab = await browser.open(1);
  await tab.library.ensure('large');
  browser.deploy(2);
  const other = await browser.applyElsewhere();
  const olds = () => browser.caches.paths(base).filter((path) => path.endsWith('-00000001.js'));
  expect(olds()).toHaveLength(5);
  await tab.clean(); // an old page never cleans
  expect(olds()).toHaveLength(5);
  tab.close();
  await other.clean();
  expect(olds()).toEqual([]);
  await other.openings.enter(card('large'));
  expect(other.codeOf('large')).toEqual(expected('large', 2));
});

it('opens the small games of a first visit from the server, then without a connection once the worker is there', async () => {
  browser = new Browser();
  const tab = await browser.open(1);
  await tab.openings.enter(card('small'));
  expect(tab.codeOf('small')).toEqual(expected('small', 1));
  await browser.activate(await browser.install(1));
  const next = await browser.open(1);
  for (const path of Object.keys(browser.server)) delete browser.server[path];
  await next.openings.enter(card('small'));
  expect(next.codeOf('small')).toEqual(expected('small', 1));
  await next.openings.enter(card('large'));
  expect(next.codeOf('large')).toBe('waiting');
  expect(next.library.state('large').peek().phase).toBe('absent');
});

it('says that a game does not start when its files are there and its code fails, then tries again', async () => {
  const openings = createOpenings({ ensure: async () => true, isLarge: () => false, isReady: async () => true }, vi.fn()
    .mockRejectedValueOnce(new Error('faulty')).mockResolvedValue({}), { has: () => false, load: async () => {} });
  await openings.enter(card('small'));
  expect(openings.state('small').value.phase).toBe('broken');
  await openings.enter(card('small'));
  expect(openings.state('small').value.phase).toBe('open');
});

it.each([
  ['quick', 1000, 2],
  ['silent', 2 * SILENCE, 1],
])('when the connection comes back during an attempt whose failure is %s, asks again only if it was not a silence', async (_, lasts, attempts) => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(5000);
  const answers: ((came: boolean) => void)[] = [];
  const openings = createOpenings({ ensure: () => new Promise((resolve) => answers.push(resolve)), isLarge: () => false, isReady: async () => true }, vi.fn(), { has: () => false, load: async () => {} });
  const entered = openings.enter(card('small'));
  await vi.waitFor(() => expect(answers).toHaveLength(1));
  void openings.enterAgain(card('small'));
  void openings.enterAgain(card('small'));
  now.mockReturnValue(5000 + lasts);
  answers[0](false);
  await entered;
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(answers).toHaveLength(attempts);
  expect(openings.state('small').value.phase).toBe(attempts > 1 ? 'loading' : 'waiting');
  // Another return asks again, whatever the attempt before was.
  answers[1]?.(false);
  await vi.waitFor(() => expect(openings.state('small').value.phase).toBe('waiting'));
  void openings.enterAgain(card('small'));
  await vi.waitFor(() => expect(answers).toHaveLength(attempts + 1));
  now.mockRestore();
});
