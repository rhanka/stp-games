// The page of a game while it loads, and the list of what is kept, run in a minimal page. The library is the real one.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameContext, GameModule, Outcome } from '../../core/contract';
import { createTutorial } from '../../core/tutorial';
import type { Session } from '../../core/session';
import type { Pack } from '../../pwa/pack';
import { FakeCaches } from '../../pwa/testSite';
import type { GameCard } from '../catalogue/card';
import { all, choose, click, installPage, one, page, submit } from '../testPage';

let shown: Session;
vi.mock('../GameCanvas', () => ({ GameCanvas: ({ session }: { session: Session }) => { shown = session; return h('canvas', {}); } }));
const loadGame = vi.fn();
const loadPart = vi.fn();
const loaded = new Set<string>();
vi.mock('../games', () => ({ loadGame, loadPart, hasPart: (id: string, value: string) => loaded.has(`${id}/${value}`) }));

const base = 'https://games.example/';
const card = (id: string): GameCard => ({ meta: { id, title: `Jeu ${id}`, summary: 'Un résumé.', learning: 'Un savoir.', players: 1 } });
const cards = ['petit', 'grand', 'autre'].map(card);
const module: GameModule = {
  meta: { ...card('petit').meta, rules: ['Une règle.'], view: { width: 1, height: 1 }, tutorial: [{ text: 'Un.' }] },
  create() {
    const outcome = signal<Outcome | null>(null);
    return {
      status: signal('En jeu'), score: signal(null), outcome, update: () => {}, render: () => {}, dispose: () => {},
      input: (event) => { if (event.type === 'action') outcome.value = { result: 'won', message: 'Fin' }; },
    };
  },
};

const digest = async (content: string) => `sha256-${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content)))))}`;
const content = 'x'.repeat(2_000_000);
const packs: Pack[] = [
  { id: 'petit', files: [['./assets/petit.js', await digest('petit'), 5]] },
  { id: 'petit/b', part: true, files: [['./assets/conte.js', await digest('conte'), 5]] },
  { id: 'grand', large: true, files: [['./assets/grand.js', await digest('grand'), 5], ['./assets/grand.bin', await digest(content), content.length]] },
  { id: 'autre', large: true, files: [['./assets/autre.js', await digest('autre'), 5]] },
];
const served = (url: string) => new Response(url.endsWith('.bin') ? content : /(\w+)\.js$/.exec(url)![1]);

let caches: FakeCaches;
let fetch: ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;
let screens: { GameEntry: typeof import('./GameEntry').GameEntry; KeptGames: typeof import('./KeptGames').KeptGames; library: typeof import('../library').library; update: typeof import('../../pwa/update') };
let fr: typeof import('./texts').fr;
const connection = { onLine: true };

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  installPage();
  connection.onLine = true;
  vi.stubGlobal('navigator', connection);
  vi.stubGlobal('location', { hash: '#/jeu/petit', reload: vi.fn() });
  loadGame.mockReset().mockResolvedValue(module);
  loaded.clear();
  loaded.add('petit/a');
  loadPart.mockReset().mockImplementation(async (id: string, value: string) => void loaded.add(`${id}/${value}`));
  caches = new FakeCaches();
  fetch = vi.fn(async (url: string) => served(url));
  const { library } = await import('../library');
  const aborted = (signal: AbortSignal) => new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))));
  await library.open(packs, { base, fetch: (url, { signal }) => Promise.race([fetch(url), aborted(signal!)]), caches: caches as unknown as CacheStorage });
  await (await import('../loadRest')).loadRest(); // the page has asked for it early
  screens = { library, GameEntry: (await import('./GameEntry')).GameEntry, KeptGames: (await import('./KeptGames')).KeptGames, update: await import('../../pwa/update') };
  ({ fr } = await import('./texts'));
});
afterEach(async () => {
  await show(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const open = (id: string) => show(h(screens.GameEntry, { card: cards.find(({ meta }) => meta.id === id)!, games: cards }));
const text = () => page.root.textContent.replace(/\s/g, ' ');
const plain = (value: string) => value.replace(/\s/g, ' ');
const press = (label: string) => act(async () => { click(one('button', label)); });
/** Lets the downloads and the page go on until this holds. The page is drawn again at the end of each `act`. */
async function until(check: () => void) {
  for (let turn = 0; ; turn++) {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 2)));
    try {
      return check();
    } catch (error) {
      if (turn > 200) throw error;
    }
  }
}

it('loads a small game at once, then the round and the tutorial need no file', async () => {
  let answer = () => {};
  fetch.mockImplementation((url) => new Promise((resolve) => { answer = () => resolve(served(url)); }));
  await open('petit');
  expect(one('h1').textContent).toBe('Jeu petit');
  expect(one('p', fr.loading).getAttribute('role')).toBe('status');
  expect(all('progress')).toHaveLength(1);
  expect(text()).toContain('Un savoir.');
  expect(all('button').map((button) => button.textContent)).toEqual(['Épingler']);
  await until(() => expect(fetch).toHaveBeenCalledOnce());
  await act(async () => answer());
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
  expect(page.focused).toBeNull(); // the player asked for nothing yet

  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  caches.stores.clear();
  await press('Comment jouer');
  expect(text()).toContain('Un.');
  await press('Fermer');
  await act(() => { submit(); });
  await act(() => { shown.input({ type: 'action', action: 'up', phase: 'down' }); });
  await press('Rejouer');
  expect(shown.state.value.phase).toBe('playing');
  expect(fetch).toHaveBeenCalledOnce();
  expect(loadGame).toHaveBeenCalledOnce();
  expect(createTutorial(module)).not.toBeNull();
});

it('says that a small game needs a connection, and opens it when the connection is back', async () => {
  connection.onLine = false;
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await open('petit');
  await until(() => expect(one('p', fr.notHere).getAttribute('role')).toBe('alert'));
  expect(one('button', fr.retry)).toBeDefined();
  expect(one('a', 'Tous les jeux').getAttribute('href')).toBe('#/');
  expect(loadGame).not.toHaveBeenCalled();
  connection.onLine = true;
  fetch.mockImplementation(async (url) => served(url));
  await act(() => { window.dispatchEvent(new Event('online')); });
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
});

it('asks again for a small game whose attempt began without the connection, once for each return, and not for one that has come', async () => {
  const fails: (() => void)[] = [];
  fetch.mockImplementation(() => new Promise((_, reject) => fails.push(() => reject(new TypeError('Failed to fetch')))));
  const back = () => act(() => { window.dispatchEvent(new Event('online')); });
  await open('petit');
  await until(() => expect(fails).toHaveLength(1));
  await back();
  await back(); // the connection comes and goes
  await act(async () => fails[0]());
  await until(() => expect(fails).toHaveLength(2));
  await act(async () => fails[1]());
  await until(() => expect(one('p', fr.notHere).getAttribute('role')).toBe('alert'));
  expect(fails).toHaveLength(2); // no loop on a server that is away
  let answer = () => {};
  fetch.mockClear().mockImplementation((url) => new Promise((resolve) => { answer = () => resolve(served(url)); }));
  await press(fr.retry);
  await until(() => expect(fetch).toHaveBeenCalledOnce());
  await back();
  await act(async () => answer());
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
  expect(fetch).toHaveBeenCalledOnce();
  expect(loadGame).toHaveBeenCalledOnce();
});

it('shows the size of a large game before anything is downloaded, then its progress, a stop and the rest', async () => {
  await open('grand');
  const button = plain(fr.download(2_000_005));
  await until(() => expect(all('button').map((button) => plain(button.textContent))).toContain(button));
  expect(button).toBe('Télécharger (2 Mo)');
  expect(text()).toContain(fr.largeGame);
  expect(fetch).not.toHaveBeenCalled();

  let answer = () => {};
  fetch.mockImplementation((url) => (url.endsWith('.bin') ? new Promise((resolve) => { answer = () => resolve(served(url)); }) : Promise.resolve(served(url))));
  await act(async () => { click(all('button').at(-1)!); });
  await until(() => expect(text()).toContain(plain(fr.progress(5, 2_000_005))));
  await press(fr.stop);
  await until(() => expect(all('button').map((button) => plain(button.textContent))).toContain(plain(fr.resume(2_000_000))));
  answer();
  fetch.mockClear().mockImplementation(async (url) => served(url));
  await act(async () => { click(all('button').at(-1)!); });
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${base}assets/grand.bin`]);
  expect(page.focused).toBe(one('button', 'Jouer'));
});

it.each([
  ['offline', () => Promise.reject(new TypeError('Failed to fetch')), 'resume'],
  ['replaced', async () => new Response('', { status: 404 }), 'reload'],
] as const)('has a text and a way out for a download that is %s', async (reason, answer, way) => {
  await open('autre');
  await until(() => expect(all('button').length).toBeGreaterThan(1));
  fetch.mockImplementation(answer);
  await act(async () => { click(all('button').at(-1)!); });
  await until(() => expect(text()).toContain(plain(fr[reason])));
  if (way === 'reload') {
    await press(fr.reload);
    expect(location.reload).toHaveBeenCalledOnce();
    await act(() => { screens.update.updateReady.value = true; });
    expect(one('button', fr.update)).toBeDefined();
  } else {
    fetch.mockImplementation(async (url) => served(url));
    await act(async () => { click(all('button').at(-1)!); });
    await until(() => expect(one('button', 'Jouer')).toBeDefined());
  }
});

/** A small game whose file is no longer on the server, and a new version that takes over only when the test says so. */
async function askForReload() {
  const worker = Object.assign(new EventTarget(), { state: 'installed', postMessage: vi.fn() });
  const registration = Object.assign(new EventTarget(), { installing: null, waiting: worker as object | null, active: new EventTarget(), update: async () => {} });
  Object.assign(connection, { serviceWorker: { register: async () => registration } });
  Object.assign(window, { stop: vi.fn() });
  await screens.update.followUpdates();
  delete (connection as { serviceWorker?: object }).serviceWorker;
  fetch.mockImplementation(async () => new Response('', { status: 404 }));
  await open('petit');
  await until(() => expect(text()).toContain(plain(fr.replaced)));
  await press(fr.update);
  expect(worker.postMessage).toHaveBeenCalledWith('apply-update');
  return () => {
    registration.waiting = null;
    registration.active = worker;
    worker.state = 'activated';
    worker.dispatchEvent(new Event('statechange'));
  };
}

it('loads the page again when the version that was asked for takes over, and no longer once the player is elsewhere', async () => {
  const takeOver = await askForReload();
  expect(location.reload).not.toHaveBeenCalled();
  await show(null); // another game, perhaps in a round
  takeOver();
  expect(location.reload).not.toHaveBeenCalled();
});

it('gives the reload up when the game opens before the page goes', async () => {
  const takeOver = await askForReload();
  takeOver();
  expect(location.reload).toHaveBeenCalledOnce();
  expect(window.stop).not.toHaveBeenCalled();
  fetch.mockImplementation(async (url) => served(url));
  await act(() => { window.dispatchEvent(new Event('online')); });
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
  expect(window.stop).toHaveBeenCalledOnce();
});

/** The small game with two stories: the second one is a part to load. */
const withStories: GameModule = {
  ...module,
  meta: {
    ...module.meta, parts: { option: 'conte', first: 'a' },
    options: [{ id: 'conte', label: 'Histoire', default: 'a', choices: [{ value: 'a', label: 'Une' }, { value: 'b', label: 'Deux' }] }],
  },
};
const pick = (label: string) => act(() => choose(label));
const canPlay = () => one('button', 'Jouer').getAttribute('disabled') === null;

it('loads a part when the player chooses it, and starts the round once it is there', async () => {
  loadGame.mockResolvedValue(withStories);
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([`${base}assets/petit.js`]);

  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await pick('Deux');
  await until(() => expect(text()).toContain(fr.partNotHere));
  expect(canPlay()).toBe(false);
  shown = undefined as unknown as Session;
  await act(() => { submit(); });
  expect(shown).toBeUndefined();
  await pick('Une'); // the first one is always there
  await until(() => expect(canPlay()).toBe(true));
  expect(text()).not.toContain(fr.partNotHere);

  fetch.mockImplementation(async (url) => served(url));
  await pick('Deux');
  await until(() => expect(canPlay()).toBe(true));
  expect(loadPart.mock.calls).toEqual([['petit', 'b']]);
  expect(caches.paths(base)).toEqual(expect.arrayContaining(['assets/conte.js', 'kept/petit/b']));
  await act(() => { submit(); });
  expect(shown.state.value.phase).toBe('playing');
  fetch.mockClear();
  await act(() => { shown.input({ type: 'action', action: 'up', phase: 'down' }); });
  await press('Rejouer');
  expect(fetch).not.toHaveBeenCalled();
});

it('explains the part that is chosen, and the first one while that part is not there', async () => {
  const played: unknown[] = [];
  loadGame.mockResolvedValue({ ...withStories, create: (ctx: GameContext) => {
    if (ctx.prepared !== undefined || ctx.did) played.push(ctx.options.conte);
    return module.create(ctx);
  }, meta: { ...withStories.meta, tutorial: [{ text: 'Joue.', start: { prepared: 'un' }, action: 'up' }] } });
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  await press('Comment jouer');
  await press('Fermer');
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await pick('Deux');
  await until(() => expect(text()).toContain(fr.partNotHere));
  await press('Comment jouer');
  await press('Fermer');
  fetch.mockImplementation(async (url) => served(url));
  await act(() => { window.dispatchEvent(new Event('online')); });
  await until(() => expect(canPlay()).toBe(true));
  await press('Comment jouer');
  expect(played).toEqual(['a', 'a', 'b']);
  await press('Fermer');
});

it('tries a part again when the connection is back', async () => {
  loadGame.mockResolvedValue(withStories);
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await pick('Deux');
  await until(() => expect(text()).toContain(fr.partNotHere));
  expect(one('button', fr.retry)).toBeDefined();
  fetch.mockImplementation(async (url) => served(url));
  await act(() => { window.dispatchEvent(new Event('online')); });
  await until(() => expect(canPlay()).toBe(true));
});

it('asks again for a part whose attempt began without the connection and fails once it is back', async () => {
  loadGame.mockResolvedValue(withStories);
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  let fail = () => {};
  fetch.mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new TypeError('Failed to fetch')); }));
  fetch.mockClear();
  await pick('Deux');
  await until(() => expect(fetch).toHaveBeenCalledOnce());
  await act(() => { window.dispatchEvent(new Event('online')); });
  await act(async () => fail());
  await until(() => expect(canPlay()).toBe(true));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('shows what the player has done with each part, level by level, and which one needs a connection', async () => {
  const { results } = await import('../results/store');
  const { fr: start } = await import('../startTexts');
  const kept: Record<string, string> = {};
  page.storage = () => ({ getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => { kept[key] = value; } }) as Storage;
  const level = { id: 'niveau', label: 'Niveau', default: 'facile', choices: [{ value: 'facile', label: 'Facile' }, { value: 'moyen', label: 'Moyen' }, { value: 'difficile', label: 'Difficile' }] };
  loadGame.mockResolvedValue({
    meta: { ...withStories.meta, options: [...withStories.meta.options!, level] },
    create() {
      const round = module.create({} as never);
      return { ...round, input: (event) => {
        if (event.type === 'action') (round.outcome as unknown as { value: Outcome }).value = { result: 'won', message: 'Fin', score: 120 };
      } };
    },
  } satisfies GameModule);
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  const cardOf = (label: string) => plain(one('label', label).textContent);
  expect(cardOf('Une')).toContain(start.untold);
  // The name of a level is also in the words of a part won there.
  const pickLevel = (value: string) => act(() => { all('input').find((input) => input.value === value)!.dispatchEvent(new Event('change')); });
  await pickLevel('moyen');
  await act(() => { submit(); });
  await act(() => { shown.input({ type: 'action', action: 'up', phase: 'down' }); });
  expect(results.of('petit', 'a', 'moyen')).toEqual({ best: 120, won: true });
  expect(JSON.parse(kept['stp-games.results'])).toEqual({ version: 1, results: { petit: { 'a/moyen': { best: 120, won: true } } } });

  await show(null);
  connection.onLine = false;
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  // The part that is not on this device says so in words, and can still be looked at.
  expect(cardOf('Deux')).toContain(start.needsConnection);
  expect(cardOf('Une')).toContain(plain(start.wonAt('Moyen')));
  await pickLevel('moyen');
  expect(cardOf('Une')).toContain(plain(start.best(120)));
  await pickLevel('difficile');
  expect(cardOf('Une')).not.toContain('120');
  expect(cardOf('Une')).toContain(plain(start.wonAt('Moyen')));
  connection.onLine = true;
  await act(() => { window.dispatchEvent(new Event('online')); });
  expect(cardOf('Deux')).toContain(start.untold);
  page.storage = () => { throw new Error('No storage'); };
});

it('says when the device is full, and when a game does not start', async () => {
  await open('autre');
  await until(() => expect(all('button').length).toBeGreaterThan(1));
  caches.refuse = Object.assign(new Error(), { name: 'QuotaExceededError' });
  await act(async () => { click(all('button').at(-1)!); });
  await until(() => expect(text()).toContain(plain(fr.full(5))));
  caches.refuse = null;
  loadGame.mockRejectedValue(new Error('faulty'));
  await act(async () => { click(all('button').at(-1)!); });
  await until(() => expect(text()).toContain(fr.broken));
  expect(one('button', fr.reload)).toBeDefined();
});

it('lists what is on this device, and removes a large game', async () => {
  const { library, KeptGames } = screens;
  await show(h(KeptGames, { games: cards }));
  expect(text()).toContain(plain(fr.smallMissing(0, 1)));
  expect(text()).toContain(fr.noLarge);
  await act(async () => { await Promise.all(['petit', 'grand'].map(library.ensure)); });
  expect(text()).toContain(plain(fr.small(1, 5)));
  expect(all('li').map((item) => plain(item.textContent))).toEqual(['Jeu grand2 MoRetirer']);
  await act(async () => { click(all('button')[0]); });
  await until(() => expect(text()).toContain(fr.removed('Jeu grand')));
  expect(all('li')).toHaveLength(0);
  expect(caches.paths(base)).toEqual(['assets/petit.js']);
  expect(page.focused).toBe(one('summary'));
});

it('shows on the card of a large game whether it is on this device', async () => {
  const { GameTags } = await import('../catalogue/GameTags');
  await show(cards.map(({ meta }) => h(GameTags, { key: meta.id, meta })));
  expect(text()).toContain(plain(`1 joueurAutres${fr.toDownload(2_000_005)}`));
  await act(async () => { await screens.library.ensure('grand'); });
  expect(text()).toContain(fr.here);
});

it('tries a part that does not start again, without loading the page', async () => {
  loadGame.mockResolvedValue(withStories);
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  loadPart.mockRejectedValueOnce(new Error('faulty'));
  await pick('Deux');
  await until(() => expect(text()).toContain(plain(fr.brokenPart)));
  expect(canPlay()).toBe(false);
  expect(one('button', fr.reload)).toBeDefined();
  await press(fr.retry);
  await until(() => expect(canPlay()).toBe(true));
  expect(text()).not.toContain(plain(fr.brokenPart));
  expect(location.reload).not.toHaveBeenCalled();
});
