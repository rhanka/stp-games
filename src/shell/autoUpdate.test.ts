import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

class FakeWorker extends EventTarget {
  state = 'installed';
  asked: string[] = [];
  constructor(readonly version: string, private readonly site: Site) {
    super();
  }
  postMessage(message: string, ports?: MessagePort[]) {
    this.asked.push(message);
    if (message === 'version') ports![0].postMessage(this.version);
    if (message === 'apply-update' && !this.site.stuck) this.site.activate(this);
  }
  become(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

/** The registration, which the tabs of a browser share. */
class Site extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = new FakeWorker('v1', this);
  /** The new version never takes over. */
  stuck = false;
  update = vi.fn(async () => {});
  download(version: string) {
    const worker = new FakeWorker(version, this);
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
    this.installing = null;
    this.waiting = worker;
    worker.become('installed');
    return worker;
  }
  activate(worker: FakeWorker) {
    this.waiting = null;
    this.active = worker;
    worker.become('activated');
  }
}

const memory = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), removeItem: (key: string) => void values.delete(key) };
};
type Store = ReturnType<typeof memory>;
const refused = { getItem() { throw new Error('refused'); }, setItem() { throw new Error('refused'); }, removeItem() {} } as unknown as Store;

/** Answers of the workers come through real message ports. */
const settle = async () => {
  for (let turn = 0; turn < 5; turn++) {
    await vi.advanceTimersByTimeAsync(0);
    await new Promise((resolve) => setImmediate(resolve));
  }
};

/** Loads the page in a tab. Each tab has its own modules, document, address and session storage. */
async function openTab(site: Site, { hash = '#/', store = memory(), alone = null as string | null } = {}) {
  vi.resetModules();
  const page = Object.assign(new EventTarget(), {
    hidden: false,
    activeElement: null as { matches(selector: string): boolean } | null,
    /** Class or role of what is open. */
    open: null as string | null,
    querySelector: (selector: string) => (page.open !== null && selector.includes(page.open) ? {} : null),
  });
  const location = { hash, reload: vi.fn() };
  const globals = { window: Object.assign(new EventTarget(), { scrollY: 0, stop: vi.fn(), navigation: new EventTarget() }), document: page, location, sessionStorage: store, navigator: { serviceWorker: { register: async () => site } } };
  /** Gives the globals to this tab, then runs. Two tabs never run in the same turn here. */
  const enter = async (run: () => void = () => {}) => {
    for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
    run();
    await settle();
  };
  await enter();
  const { route, parseRoute } = await import('./router');
  const { solo } = await import('./solo');
  const { query } = await import('./catalogue/query');
  const { keepUpToDate } = await import('./autoUpdate');
  const { applyUpdate, updateReady } = await import('../pwa/update');
  const go = (to: string) => enter(() => {
    location.hash = to;
    route.value = parseRoute(to);
  });
  await enter(() => {
    route.value = parseRoute(hash);
    solo.value = alone;
    keepUpToDate();
  });
  const show = () => enter(() => page.dispatchEvent(new Event('visibilitychange')));
  return { page, location, store, query, enter, go, show, applyUpdate, updateReady, reload: location.reload, window: globals.window };
}

it('checks for updates when a solo app returns to its start screen', async () => {
  const site = new Site();
  const tab = await openTab(site, { hash: '#/jeu/flipper', alone: 'flipper' });
  const { startScreen } = await import('./autoUpdate');
  expect(site.update).toHaveBeenCalledOnce();
  await tab.enter(() => { startScreen.value = true; });
  expect(site.update).toHaveBeenCalledOnce(); // the launch check still covers the first screen
  await tab.enter(() => { startScreen.value = false; });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(site.update).toHaveBeenCalledOnce();
  await tab.enter(() => { startScreen.value = true; });
  expect(site.update).toHaveBeenCalledTimes(2);
});

it('reloads once when the page starts with a waiting version', async () => {
  const site = new Site();
  site.waiting = new FakeWorker('v2', site);
  const tab = await openTab(site);
  expect(site.active!.version).toBe('v2');
  expect(tab.reload).toHaveBeenCalledOnce();
  const again = await openTab(site, { store: tab.store });
  expect(again.updateReady.value).toBe(false);
  expect(again.reload).not.toHaveBeenCalled();
});

it('reloads once when a version becomes ready on the catalogue, and once more for the next version', async () => {
  const site = new Site();
  const tab = await openTab(site);
  expect(tab.reload).not.toHaveBeenCalled();
  await tab.enter(() => site.download('v2'));
  await tab.show();
  expect(tab.reload).toHaveBeenCalledOnce();
  expect(tab.store.getItem('stp-games.place')).not.toBeNull();
  const next = await openTab(site, { store: tab.store });
  await next.enter(() => site.download('v3'));
  expect(next.reload).toHaveBeenCalledOnce();
});

it('never reloads on the page of a game, whatever it shows, then applies the version at the return', async () => {
  const site = new Site();
  const tab = await openTab(site, { hash: '#/jeu/dames' });
  await tab.enter(() => site.download('v2'));
  await tab.show();
  await tab.enter(() => tab.page.dispatchEvent(new Event('click')));
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(site.waiting!.asked).toEqual([]);
  expect(tab.reload).not.toHaveBeenCalled();
  expect(tab.updateReady.value).toBe(true);
  await tab.go('#/');
  expect(tab.reload).toHaveBeenCalledOnce();
});

it('does not reload when a game is opened while the version takes over, then reloads at the return', async () => {
  const site = new Site();
  site.stuck = true;
  const tab = await openTab(site);
  await tab.enter(() => site.download('v2'));
  expect(site.waiting!.asked).toEqual(['version', 'apply-update']);
  tab.location.hash = '#/jeu/dames'; // before the route knows
  await tab.enter(() => site.activate(site.waiting!));
  expect(tab.reload).not.toHaveBeenCalled();
  await tab.go('#/jeu/dames');
  await tab.go('#/');
  expect(tab.reload).toHaveBeenCalledOnce();
});

it('gives the reload up when a game is opened before the page goes, then reloads at the return', async () => {
  const site = new Site();
  const tab = await openTab(site);
  await tab.enter(() => site.download('v2'));
  expect(tab.reload).toHaveBeenCalledOnce();
  expect(tab.window.stop).not.toHaveBeenCalled();
  // The new page is slow to come: this one still answers, and a round would be lost with it.
  await tab.go('#/jeu/dames');
  await tab.enter(() => tab.window.dispatchEvent(new Event('hashchange')));
  expect(tab.window.stop).toHaveBeenCalledOnce();
  await tab.show();
  expect(tab.reload).toHaveBeenCalledOnce();
  await tab.go('#/');
  expect(tab.reload).toHaveBeenCalledTimes(2);
});

it('tries again after a reload that the browser has stopped, once the player has been elsewhere and never in a loop', async () => {
  const site = new Site();
  const tab = await openTab(site);
  await tab.enter(() => site.download('v2'));
  expect(tab.reload).toHaveBeenCalledOnce();
  await tab.enter(() => tab.window.navigation.dispatchEvent(new Event('navigateerror'))); // Escape
  await vi.advanceTimersByTimeAsync(0);
  for (let turn = 0; turn < 3; turn++) {
    await tab.enter(() => tab.page.dispatchEvent(new Event('click')));
    await vi.advanceTimersByTimeAsync(60_000);
    await tab.show();
  }
  expect(tab.reload).toHaveBeenCalledOnce();
  await tab.go('#/jeu/dames');
  await tab.enter(() => tab.window.dispatchEvent(new Event('hashchange')));
  expect(tab.window.stop).not.toHaveBeenCalled(); // nothing was on its way: the downloads of the game go on
  await tab.go('#/');
  expect(tab.reload).toHaveBeenCalledTimes(2);
});

it('still gives a reload up when the browser tells an error only because the address has changed', async () => {
  const site = new Site();
  const tab = await openTab(site);
  await tab.enter(() => site.download('v2'));
  await tab.enter(() => {
    for (const type of ['navigateerror', 'navigate']) tab.window.navigation.dispatchEvent(new Event(type));
  });
  await tab.go('#/jeu/dames');
  await tab.enter(() => tab.window.dispatchEvent(new Event('hashchange')));
  expect(tab.window.stop).toHaveBeenCalledOnce();
});

it('lets the player ask again for a reload that never came, even when the browser has told nothing', async () => {
  const site = new Site();
  const tab = await openTab(site);
  await tab.enter(() => site.download('v2'));
  await tab.enter(() => tab.applyUpdate(() => true));
  expect(tab.reload).toHaveBeenCalledTimes(2);
  // The new one is followed too, and the version can still make its own attempt later.
  await tab.go('#/jeu/dames');
  await tab.enter(() => tab.window.dispatchEvent(new Event('hashchange')));
  expect(tab.window.stop).toHaveBeenCalledOnce();
  await tab.go('#/');
  expect(tab.reload).toHaveBeenCalledTimes(3);
});

it('asks again for what giving a reload up has cut, and for nothing else', async () => {
  const tab = await openTab(new Site());
  const { insist, stayHere } = await import('../pwa/update');
  stayHere();
  expect(tab.window.stop).not.toHaveBeenCalled();
  const missing = vi.fn(async () => { throw new Error('missing'); });
  await expect(insist(missing)).rejects.toThrow('missing');
  expect(missing).toHaveBeenCalledOnce();
  await tab.enter(() => tab.applyUpdate(() => true));
  const cut = vi.fn(async () => {
    if (cut.mock.calls.length > 1) return 'there';
    stayHere();
    throw new Error('cut');
  });
  expect(await insist(cut)).toBe('there');
  expect(cut).toHaveBeenCalledTimes(2);
});

it('waits while a field, a search, a dialog or a section is in use, then a little after the last gesture', async () => {
  const site = new Site();
  const tab = await openTab(site);
  const uses: [() => void, () => void][] = [
    [() => (tab.page.activeElement = { matches: (selector) => selector.includes('select') }), () => (tab.page.activeElement = null)],
    [() => (tab.query.value = 'dames'), () => (tab.query.value = '')],
    ...['[role="dialog"]', 'dialog[open]', 'details[open]', '.pin-order'].map((open): [() => void, () => void] =>
      [() => (tab.page.open = open), () => (tab.page.open = null)]),
  ];
  uses[0][0]();
  await tab.enter(() => site.download('v2'));
  for (const [begin, end] of uses) {
    begin();
    await tab.show();
    expect(tab.reload).not.toHaveBeenCalled();
    end();
  }
  await tab.enter(() => tab.page.dispatchEvent(new Event('focusout')));
  await vi.advanceTimersByTimeAsync(1000);
  await settle();
  expect(tab.reload).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  await settle();
  expect(tab.reload).toHaveBeenCalledOnce();
});

it('waits for the end of a download, then applies the version', async () => {
  const site = new Site();
  const tab = await openTab(site);
  const { library } = await import('./library');
  let end = () => {};
  await library.open([{ id: 'a', large: true, files: [['./a.js', '', 1]] }], {
    base: 'https://games.example/', fetch: () => new Promise((_, reject) => { end = () => reject(new TypeError('Failed to fetch')); }),
  });
  let work: Promise<boolean>;
  await tab.enter(() => { work = library.ensure('a'); });
  await tab.enter(() => site.download('v2'));
  await tab.show();
  expect(tab.reload).not.toHaveBeenCalled();
  await tab.enter(() => end());
  await work!;
  await settle();
  expect(tab.reload).toHaveBeenCalledOnce();
});

it('never loops when the version still waits after the reload, and leaves the button', async () => {
  const site = new Site();
  site.stuck = true;
  const store = memory();
  const first = await openTab(site, { store });
  const worker = site.download('v2');
  await first.enter();
  // The activation never comes: no reload at all, however often the page tries.
  await first.show();
  await first.go('#/jeu/dames');
  await first.go('#/');
  expect(first.reload).not.toHaveBeenCalled();
  expect(first.updateReady.value).toBe(true);
  // It takes over, the page reloads, and the browser still offers the same version.
  await first.enter(() => worker.become('activated'));
  expect(first.reload).toHaveBeenCalledOnce();
  for (let start = 0; start < 3; start++) {
    site.stuck = false;
    site.active = new FakeWorker('v1', site);
    site.waiting = new FakeWorker('v2', site);
    const tab = await openTab(site, { store });
    await tab.show();
    expect(tab.reload).not.toHaveBeenCalled();
    expect(tab.updateReady.value).toBe(true);
    if (start === 2) {
      await tab.enter(() => tab.applyUpdate(() => true));
      expect(tab.reload).toHaveBeenCalledOnce();
    }
  }
});

it.each([
  ['cannot be read', refused],
  ['forgets', { ...memory(), getItem: () => null }],
])('never reloads by itself when the storage %s, and leaves the button', async (_, store) => {
  const site = new Site();
  site.waiting = new FakeWorker('v2', site);
  const tab = await openTab(site, { store });
  await tab.show();
  expect(tab.reload).not.toHaveBeenCalled();
  expect(tab.updateReady.value).toBe(true);
  await tab.enter(() => tab.applyUpdate(() => true));
  expect(tab.reload).toHaveBeenCalledOnce();
});

it('does not reload for a worker that does not tell its version', async () => {
  const site = new Site();
  const tab = await openTab(site);
  const silent = new FakeWorker('v2', site);
  silent.postMessage = vi.fn();
  site.waiting = silent;
  await tab.show();
  await vi.advanceTimersByTimeAsync(10_000);
  await settle();
  expect(tab.reload).not.toHaveBeenCalled();
  expect(silent.postMessage).toHaveBeenCalledOnce();
});

it('leaves the round of another tab alone, which reloads at its own return to the catalogue', async () => {
  const site = new Site();
  const playing = await openTab(site, { hash: '#/jeu/dames' });
  const idle = await openTab(site);
  await idle.enter(() => site.download('v2'));
  expect(site.active!.version).toBe('v2');
  expect(idle.reload).toHaveBeenCalledOnce();
  await playing.show();
  expect(playing.reload).not.toHaveBeenCalled();
  await playing.go('#/');
  expect(playing.reload).toHaveBeenCalledOnce();
});

it('notices a version applied by another tab while this one was frozen', async () => {
  const site = new Site();
  const tab = await openTab(site);
  site.active = new FakeWorker('v2', site);
  await tab.show();
  expect(tab.reload).toHaveBeenCalledOnce();
});

it('looks for a version at the start, when visible again and at the return, at most once a minute', async () => {
  const site = new Site();
  const tab = await openTab(site);
  expect(site.update).toHaveBeenCalledTimes(1);
  await tab.show();
  await tab.go('#/jeu/dames');
  await tab.go('#/');
  expect(site.update).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 60_000);
  tab.page.hidden = true;
  await tab.show();
  expect(site.update).toHaveBeenCalledTimes(1);
  tab.page.hidden = false;
  await tab.show();
  expect(site.update).toHaveBeenCalledTimes(2);
  await tab.go('#/jeu/dames');
  vi.setSystemTime(Date.now() + 60_000);
  site.update.mockRejectedValueOnce(new Error('offline'));
  await tab.go('#/');
  expect(site.update).toHaveBeenCalledTimes(3);
});

it('knows when the start screen of an app of one game is idle', async () => {
  const site = new Site();
  const tab = await openTab(site, { hash: '#/jeu/flipper' });
  const { solo } = await import('./solo');
  const { startScreen, soloStartIsIdle } = await import('./autoUpdate');
  expect(soloStartIsIdle()).toBe(false); // no app of one game
  await tab.enter(() => {
    solo.value = 'flipper';
  });
  expect(soloStartIsIdle()).toBe(false); // no start screen on show
  await tab.enter(() => {
    startScreen.value = true;
  });
  expect(soloStartIsIdle()).toBe(true);
  tab.page.open = 'dialog[open]';
  expect(soloStartIsIdle()).toBe(false);
  tab.page.open = null;
  tab.page.activeElement = { matches: (selector: string) => selector.includes('input') };
  expect(soloStartIsIdle()).toBe(false);
});

it('offers the update on the idle start screen of an app, and applies it when the player asks', async () => {
  const site = new Site();
  const tab = await openTab(site, { hash: '#/jeu/flipper' });
  const { solo } = await import('./solo');
  const { startScreen, soloStartIsIdle } = await import('./autoUpdate');
  await tab.enter(() => {
    solo.value = 'flipper';
    startScreen.value = true;
  });
  await tab.enter(() => site.download('v2'));
  await tab.show();
  // The catalogue never shows in an app: no automatic reload there, the update is offered.
  expect(tab.reload).not.toHaveBeenCalled();
  expect(tab.updateReady.value).toBe(true);
  await tab.enter(() => tab.applyUpdate(soloStartIsIdle));
  expect(tab.reload).toHaveBeenCalledOnce();
});
