// The page of a game while it loads, and the list of what is kept, run in a minimal page. The library is the real one.
import { readFileSync } from 'node:fs';
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameContext, GameMeta, GameModule, Outcome } from '../../core/contract';
import { createTutorial } from '../../core/tutorial';
import type { Session } from '../../core/session';
import type { Pack } from '../../pwa/pack';
import { FakeCaches } from '../../pwa/testSite';
import type { GameCard } from '../catalogue/card';
import { all, choose, click, installPage, one, page, submit } from '../testPage';
import { LATE } from './connection';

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
/** Of the page: it knows the rounds that lack their look. */
let withParts: typeof import('../../core/parts').withParts;
let openings: typeof import('./opening').openings;
/** Of the only part of the small game. */
const openedAs = () => openings.part('petit', 'b').value;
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
  ({ openings } = await import('./opening'));
  ({ withParts } = await import('../../core/parts'));
  Object.assign((await import('./connection')).AGAIN, { least: 0, most: 0, apart: 0 }); // connection.test.ts holds the waits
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
  await until(() => expect(one('p', fr.noAnswer).getAttribute('role')).toBe('alert'));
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

it('asks again for a page whose attempt began without the connection and fails once it is back', async () => {
  const { Awaited } = await import('./Awaited');
  const fails: (() => void)[] = [];
  let coming: Promise<void> | undefined;
  // As loadRest does: two callers share one request.
  const load = () => coming ??= new Promise<void>((_, reject) => fails.push(() => {
    coming = undefined;
    reject(new TypeError('Failed to fetch'));
  }));
  await show(h(Awaited, { load }));
  await act(() => { window.dispatchEvent(new Event('online')); });
  await act(async () => fails[0]());
  await until(() => expect(fails).toHaveLength(2));
  await act(async () => fails[1]());
  await until(() => expect(one('p', fr.brokenPage).getAttribute('role')).toBe('alert'));
  expect(fails).toHaveLength(2);
});

it('asks nothing more for a page that has come, or that the player has left, and asks again when the worker takes the page', async () => {
  const { Awaited } = await import('./Awaited');
  const answers: { come(): void; fail(): void }[] = [];
  const load = vi.fn(() => new Promise<void>((resolve, reject) => answers.push({ come: resolve, fail: () => reject(new TypeError('Failed to fetch')) })));
  const back = () => act(async () => {
    window.dispatchEvent(new Event('online'));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const workers = new EventTarget();
  Object.assign(connection, { serviceWorker: workers });
  await show(h(Awaited, { load }));
  await back();
  await act(async () => answers[0].come());
  expect(load).toHaveBeenCalledOnce();
  await show(null);

  await show(h(Awaited, { load }));
  await act(async () => answers[1].fail());
  await until(() => expect(one('p', fr.brokenPage)).toBeDefined());
  await act(async () => { workers.dispatchEvent(new Event('controllerchange')); });
  expect(load).toHaveBeenCalledTimes(3);
  await back();
  await show(null);
  await act(async () => answers[2].fail());
  await act(async () => { workers.dispatchEvent(new Event('controllerchange')); });
  expect(load).toHaveBeenCalledTimes(3);
  delete (connection as { serviceWorker?: object }).serviceWorker;
});

it('opens a game whose files are kept, but whose scripts failed because the worker did not have the page yet, once it takes it', async () => {
  const workers = new EventTarget();
  Object.assign(connection, { onLine: false, serviceWorker: workers });
  loadGame.mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'));
  await open('petit');
  await until(() => expect(one('p', fr.broken).getAttribute('role')).toBe('alert'));
  await act(async () => { workers.dispatchEvent(new Event('controllerchange')); });
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
  await act(async () => { workers.dispatchEvent(new Event('controllerchange')); });
  expect(loadGame).toHaveBeenCalledTimes(2);
  // A large game that is not here still waits for the player.
  await open('grand');
  await until(() => expect(all('button').length).toBeGreaterThan(0));
  fetch.mockClear();
  await act(async () => { workers.dispatchEvent(new Event('controllerchange')); });
  expect(fetch).not.toHaveBeenCalled();
  delete (connection as { serviceWorker?: object }).serviceWorker;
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

it('does not offer the same reload again when the file is still absent after it: it says so, asks again in place, and takes a new version that is ready', async () => {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' } as unknown as PerformanceEntry]);
  fetch.mockImplementation(async () => new Response('', { status: 404 }));
  await open('petit');
  await until(() => expect(one('p', fr.stillAbsent).getAttribute('role')).toBe('alert'));
  const buttons = () => all('button').map((button) => button.textContent);
  expect(buttons()).toContain(fr.retry);
  expect(buttons()).not.toContain(fr.reload);
  await act(() => { screens.update.updateReady.value = true; });
  expect(text()).toContain(plain(fr.replaced));
  expect(buttons()).toContain(fr.update);
  await act(() => { screens.update.updateReady.value = false; });
  fetch.mockImplementation(async (url) => served(url));
  await press(fr.retry);
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
  expect(location.reload).not.toHaveBeenCalled();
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
  await until(() => expect(text()).toContain(fr.partNoAnswer));
  expect(canPlay()).toBe(false);
  shown = undefined as unknown as Session;
  await act(() => { submit(); });
  expect(shown).toBeUndefined();
  await pick('Une'); // the first one is always there
  await until(() => expect(canPlay()).toBe(true));
  expect(text()).not.toContain(fr.partNoAnswer);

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

/** A round left in the second story. What each game was created with is in the list. */
async function leaveRound() {
  const played: [story: string, prepared: string | undefined][] = [];
  const { saved } = await import('../saved');
  saved.keepRound('petit', { position: 'au milieu', options: { conte: 'b' }, at: 1 });
  loadGame.mockResolvedValue(withParts({ ...withStories, create: (ctx) => {
    played.push([ctx.options.conte, ctx.prepared]);
    return { ...module.create(ctx), saves: signal('au milieu') };
  } }, (value) => (loaded.has(`petit/${value}`) ? {} : undefined)));
  shown = undefined as unknown as Session;
  return played;
}
const isOff = (label: string) => one('button', label).getAttribute('disabled') !== null;

/** The small game with a second look, a file to load. Tells the look of each round and lesson. */
const withLooks = (looks: unknown[]) => withParts({
  ...module,
  meta: {
    ...module.meta, skins: { option: 'decor', only: ['b'] },
    options: [{ id: 'decor', label: 'Décor', default: 'a', choices: [{ value: 'a', label: 'Premier' }, { value: 'b', label: 'Salon' }] }],
  },
  create(ctx) {
    looks.push(ctx.options.decor + (ctx.skin ? ', dressed' : ''));
    return module.create(ctx);
  },
}, (value) => (loaded.has(`petit/${value}`) ? 'the look' : undefined));
const NO_LOOK = 'Ce décor n’est pas encore là : voici le premier.';
/** The picture of the round, which writes the news, is not in this page. */
const news = async () => (await import('../openView')).viewNews;
const finish = () => act(() => { shown.input({ type: 'action', action: 'up', phase: 'down' }); });

it('never waits for a look: each round without it says so and asks for it again, and the next one has it', async () => {
  const looks: unknown[] = [];
  loadGame.mockResolvedValue(withLooks(looks));
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  expect(fetch).toHaveBeenCalledOnce(); // nobody pays for a look that they did not choose
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await pick('Salon');
  expect(canPlay()).toBe(true);
  await until(() => expect(openedAs()).toBe('waiting'));
  await act(() => { submit(); });
  expect(shown.state.value.phase).toBe('playing');
  expect((await news()).value).toBe(NO_LOOK);

  // Played again, still without it: asked again without any sign of a connection, and said again after another news.
  await until(() => expect(openedAs()).toBe('waiting'));
  await finish();
  (await news()).value = 'Autre nouvelle';
  fetch.mockClear().mockImplementation(async (url) => served(url));
  await press('Rejouer');
  expect((await news()).value).toBe('Autre nouvelle');
  await act(async () => { (await news()).value = null; });
  expect((await news()).value).toBe(NO_LOOK);
  await until(() => expect(loaded.has('petit/b')).toBe(true));
  // The word does not go on into a round that has its look.
  await finish();
  await press('Rejouer');
  expect((await news()).value).toBeNull();
  expect(looks).toEqual(['a', 'a', 'b, dressed']);
  expect(caches.paths(base)).toEqual(expect.arrayContaining(['kept/petit/b']));
});

it('says it again after the help, and never over the end of a round', async () => {
  loadGame.mockResolvedValue(withLooks([]));
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await pick('Salon');
  await until(() => expect(openedAs()).toBe('waiting'));
  await act(() => { submit(); });
  expect((await news()).value).toBe(NO_LOOK);
  await press('Comment jouer');
  expect((await news()).value).toBeNull();
  await press('Fermer');
  expect((await news()).value).toBe(NO_LOOK);
  await press('Reprendre');
  // Behind another news, which leaves after the end.
  await finish();
  expect((await news()).value).toBeNull();
  (await news()).value = 'Autre nouvelle';
  await act(async () => { (await news()).value = null; });
  expect((await news()).value).toBeNull();
});

it('asks again for a look whose code did not start', async () => {
  const looks: unknown[] = [];
  loadGame.mockResolvedValue(withLooks(looks));
  loadPart.mockRejectedValueOnce(new Error('broken'));
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  await pick('Salon');
  await until(() => expect(openedAs()).toBe('broken'));
  await act(() => { submit(); });
  await until(() => expect(loaded.has('petit/b')).toBe(true));
  await finish();
  await press('Rejouer');
  expect(looks).toEqual(['a', 'b, dressed']);
});

it('says nothing of a look when no round has begun', async () => {
  const looks: unknown[] = [];
  const game = withLooks(looks);
  loadGame.mockResolvedValue({ ...game, create: () => { throw new Error('bad position'); } });
  fetch.mockImplementation(async (url) => { if (url.includes('conte')) throw new TypeError('Failed to fetch'); return served(url); });
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  await pick('Salon');
  await act(() => { submit(); });
  expect(all('button').some((button) => button.textContent === 'Jouer')).toBe(true);
  expect((await news()).value).toBeNull();
});

it('gives the lesson in the chosen look, and in the first one while that look is not there', async () => {
  const looks: unknown[] = [];
  loadGame.mockResolvedValue(withLooks(looks));
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await pick('Salon');
  await until(() => expect(openedAs()).toBe('waiting'));
  await press('Comment jouer');
  await press('Fermer');
  fetch.mockImplementation(async (url) => served(url));
  await act(() => { window.dispatchEvent(new Event('online')); });
  await until(() => expect(openedAs()).toBe('open'));
  await press('Comment jouer');
  expect(looks).toEqual(['a', 'b, dressed']);
});

it('waits for the part of a saved round, not for the one of the form, then resumes', async () => {
  const played = await leaveRound();
  let fail = () => {};
  fetch.mockImplementation(async (url) => (url.endsWith('conte.js') ? new Promise((_, reject) => { fail = () => reject(new TypeError('Failed to fetch')); }) : served(url)));
  await open('petit');
  // Asked for as soon as the page is there: nobody has touched the form.
  await until(() => expect(fetch.mock.calls.map(([url]) => url)).toContain(`${base}assets/conte.js`));
  expect(isOff('Reprendre')).toBe(true);
  expect(isOff('Recommencer')).toBe(false);
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, LATE)));
  await until(() => expect(text()).toContain(fr.loadingPart));
  await act(() => { submit(); });
  expect(shown).toBeUndefined();

  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await act(async () => fail());
  await until(() => expect(text()).toContain(fr.partNoAnswer));
  expect(isOff('Reprendre')).toBe(true);
  // The end of the help has the same button: it comes back to the page, which says why.
  await press('Comment jouer');
  await press('Terminer');
  played.length = 0;
  await press('Reprendre');
  expect(played).toEqual([]);
  await until(() => expect(text()).toContain(fr.partNoAnswer));

  fetch.mockImplementation(async (url) => served(url));
  await press(fr.retry);
  await until(() => expect(isOff('Reprendre')).toBe(false));
  expect(text()).not.toContain(fr.partNoAnswer);
  // The help explains the story of the round that waits.
  await press('Comment jouer');
  expect(played.length).toBeGreaterThan(0);
  expect(new Set(played.map(([story]) => story))).toEqual(new Set(['b']));
  await press('Fermer');
  played.length = 0;
  await act(() => { submit(); });
  expect(shown.state.value.phase).toBe('playing');
  expect(played).toEqual([['b', 'au milieu']]);
});

it('offers one level under that of the resumed round, whatever the form shows', async () => {
  const { saved } = await import('../saved');
  const { fr: words } = await import('../roundTexts');
  const played: unknown[] = [];
  const choices = [['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']].map(([value, label]) => ({ value, label }));
  loadGame.mockResolvedValue({
    meta: { ...withStories.meta, options: [...withStories.meta.options!, { id: 'niveau', label: 'Niveau', default: 'facile', choices }] },
    create(ctx) {
      played.push({ ...ctx.options });
      const outcome = signal<Outcome | null>(null);
      return { ...module.create(ctx), outcome, input: (event) => { if (event.type === 'action') outcome.value = { result: 'lost', message: 'Fin' }; } };
    },
  } satisfies GameModule);
  saved.keepRound('petit', { position: 'au milieu', options: { conte: 'b', niveau: 'difficile' }, at: 1 });
  await open('petit');
  await until(() => expect(isOff('Reprendre')).toBe(false));
  await act(() => { submit(); });
  await act(() => { shown.input({ type: 'action', action: 'up', phase: 'down' }); });
  const box = all('input').find((input) => input.getAttribute('type') === 'checkbox')!;
  expect(one('label', words.easier('Moyen'))).toBeDefined();
  await act(() => { box.dispatchEvent(new Event('change')); });
  await press(words.replayEasier('Moyen'));
  expect(shown.state.value.phase).toBe('playing');
  expect(played).toEqual([{ conte: 'b', niveau: 'difficile' }, { conte: 'b', niveau: 'moyen' }]);
});

it('starts again with the part of the form while that of the saved round is missing', async () => {
  const played = await leaveRound();
  fetch.mockImplementation(async (url) => {
    if (url.endsWith('conte.js')) throw new TypeError('Failed to fetch');
    return served(url);
  });
  await open('petit');
  await until(() => expect(text()).toContain(fr.partNoAnswer));
  await press('Recommencer');
  expect(shown.state.value.phase).toBe('playing');
  expect(played).toEqual([['a', undefined]]);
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
  await until(() => expect(text()).toContain(fr.partNoAnswer));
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
  await until(() => expect(text()).toContain(fr.partNoAnswer));
  expect(one('button', fr.retry)).toBeDefined();
  connection.onLine = false;
  await act(() => { window.dispatchEvent(new Event('offline')); });
  expect(text()).toContain(fr.partNotHere);
  expect(text()).not.toContain(fr.partNoAnswer);
  connection.onLine = true;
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
  expect(JSON.parse(kept['stp-games.results'])).toEqual({ version: 2, results: { petit: { 'a/moyen': { best: 120, won: true } } } });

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
  await until(() => expect(cardOf('Deux')).toContain(start.untold));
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
  loadGame.mockResolvedValue(module);
  await press(fr.retry);
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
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

it('offers to try a page again, then to load the site again first once that try is refused', async () => {
  const { Awaited } = await import('./Awaited');
  let isThere = false;
  const load = vi.fn(async () => {
    if (!isThere) throw new TypeError('Failed to fetch dynamically imported module');
  });
  await show(h(Awaited, { load }));
  await act(async () => {});
  const labels = () => all('button').map(({ textContent }) => textContent);
  expect(labels()).toEqual([fr.retry, fr.reload]);
  expect(page.root.textContent).toContain(fr.brokenPage);
  await act(async () => { click(one('button', fr.retry)); });
  expect(load).toHaveBeenCalledTimes(2);
  await until(() => expect(labels()).toEqual([fr.reload, fr.retry]));
  expect(page.root.textContent).toContain(fr.stillBroken);
  // The other try stays: the connection may only have been slow to come back.
  isThere = true;
  await act(async () => { click(one('button', fr.retry)); });
  expect(labels()).toEqual([]);
});

it('offers the reload alone when the site has another version than this page, whose file is gone', async () => {
  const { Awaited } = await import('./Awaited');
  screens.update.updateReady.value = true;
  const load = vi.fn(async () => { throw new TypeError('Failed to fetch dynamically imported module'); });
  await show(h(Awaited, { load }));
  await until(() => expect(one('p', fr.oldPage).getAttribute('role')).toBe('alert'));
  expect(all('button').map(({ textContent }) => textContent)).toEqual([fr.update]);
  // The connection comes back: asked again behind the words, which do not promise that it helps.
  await act(async () => { window.dispatchEvent(new Event('online')); });
  await until(() => expect(load).toHaveBeenCalledTimes(2));
  await act(async () => {});
  expect(page.root.textContent).not.toContain(fr.trying);
  expect(all('button')).toHaveLength(1);
});

describe('« Réessayer », when the page is about to ask by itself', () => {
  const back = () => act(async () => { window.dispatchEvent(new Event('online')); });
  const pause = (time: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, time)));
  const refused = () => Promise.reject(new TypeError('Failed to fetch'));
  const wait = async (time: number) => Object.assign((await import('./connection')).AGAIN, { least: time, most: time, apart: 0 });
  /** Each screen, once its button is there; `tries` counts what it asks for. */
  const places = {
    async page() {
      const load = vi.fn(refused);
      await show(h((await import('./Awaited')).Awaited, { load }));
      return { tries: () => load.mock.calls.length, hold: () => load.mockImplementation(() => new Promise(() => {})), answer: (how: () => Promise<never>) => load.mockImplementation(how), said: fr.loadingPage };
    },
    async game() {
      fetch.mockImplementation(refused);
      await open('petit');
      return { tries: () => fetch.mock.calls.length, hold: () => fetch.mockImplementation(() => new Promise(() => {})), answer: (how: () => Promise<never>) => fetch.mockImplementation(how), said: fr.loading };
    },
    async part() {
      loadGame.mockResolvedValue(withStories);
      await open('petit');
      await until(() => expect(canPlay()).toBe(true));
      fetch.mockClear().mockImplementation(refused);
      await pick('Deux');
      await pause(LATE + 20);
      return { tries: () => fetch.mock.calls.length, hold: () => fetch.mockImplementation(() => new Promise(() => {})), answer: (how: () => Promise<never>) => fetch.mockImplementation(how), said: fr.loadingPart };
    },
  };

  it.each(['page', 'game', 'part'] as const)('asks once for a %s when the player is first', async (place) => {
    await wait(60);
    const { tries } = await places[place]();
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    expect(tries()).toBe(1);
    await back();
    await press(fr.retry);
    await pause(120);
    expect(tries()).toBe(2);
  });

  it.each(['page', 'game', 'part'] as const)('keeps the words of a failure, the button and its focus while a %s is asked for by itself', async (place) => {
    const { answer, said, tries } = await places[place]();
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    const words = one('p', all('p').find((line) => line.getAttribute('role') === 'alert')!.textContent!);
    const told = words.textContent;
    const button = one('button', fr.retry);
    button.focus();
    await back(); // refused
    await until(() => expect(tries()).toBe(2));
    await pause(20);
    // Refused at once: the line is there all the same, without its points.
    const line = one('p', fr.trying);
    expect([words.textContent, line.getAttribute('class')]).toEqual([told, null]);
    let fail = () => {};
    answer(() => new Promise((_, reject) => { fail = () => reject(new TypeError('Failed to fetch')); }));
    await back();
    await until(() => expect(line.getAttribute('class')).toBe('waiting'));
    await act(async () => fail());
    await until(() => expect(line.getAttribute('class')).toBeNull()); // no points between two tries
    await back();
    await until(() => expect(line.getAttribute('class')).toBe('waiting'));
    expect(all('p').filter((other) => other.textContent === fr.trying)).toEqual([line]);
    expect([words.parentNode !== null, words.textContent]).toEqual([true, told]); // the very same line: no screen reader says it again
    expect(page.focused).toBe(button);
    expect(text()).not.toContain(plain(said));
    // Whoever presses is answered at once, and the focus goes on from the words.
    await press(fr.retry);
    expect(text()).toContain(plain(said));
    expect(text()).not.toContain(fr.trying);
    expect(page.focused?.textContent).toContain(said);
  });

  it.each(['page', 'game', 'part'] as const)('says its line once in a minute of tries that fail, for a %s', async (place) => {
    const { tries, answer } = await places[place]();
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    answer(() => new Promise((_, reject) => { setTimeout(() => reject(new TypeError('Failed to fetch')), 1500); }));
    Object.assign((await import('./connection')).AGAIN, { least: 300, most: 300, apart: 5000 });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    try {
      const lines = new Set<unknown>();
      const before = tries();
      for (let time = 0; time < 60_000; time += 1000) {
        if (time % 6000 === 0) await back();
        await act(async () => {
          vi.advanceTimersByTime(1000);
          for (let turn = 0; turn < 20; turn++) await new Promise((resolve) => setImmediate(resolve));
        });
        for (const line of all('p')) if (line.getAttribute('role') === 'status' && line.textContent !== '') lines.add(line);
      }
      expect(tries() - before).toBeGreaterThan(8);
      expect([...lines].map((line) => (line as { textContent: string }).textContent)).toEqual([fr.trying]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not say that it tries again for a large game, which waits for the player', async () => {
    await wait(0);
    await open('grand');
    await until(() => expect(all('button').length).toBeGreaterThan(1));
    const asked = fetch.mock.calls.length;
    await back();
    await pause(40);
    expect(fetch.mock.calls.length).toBe(asked);
    expect(text()).toContain(plain(fr.largeGame));
    expect(text()).not.toContain(fr.trying);
  });

  it('draws the points of a wait in the colours that a system forces', () => {
    const css = readFileSync(new URL('./loading.css', import.meta.url), 'utf8');
    expect(css).toMatch(/@media \(forced-colors: active\) \{\s*\.waiting:not\(:empty\)::after \{[^}]*border-bottom: [^;]+ dotted CanvasText;/);
  });

  it('says nothing of the part before when another one is chosen during an automatic try', async () => {
    const { hold } = await places.part();
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    hold();
    await back();
    await until(() => expect(text()).toContain(fr.trying));
    await pick('Une');
    expect(text()).not.toContain(fr.trying);
    expect(text()).not.toContain(fr.partNoAnswer);
    expect(canPlay()).toBe(true);
  });

  it.each([['by itself', false], ['after the button', true]])('gives the focus of the notice of a part to the round when the part comes %s', async (_, pressed) => {
    await places.part();
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    fetch.mockImplementation(async (url) => served(url));
    if (pressed) await press(fr.retry);
    else {
      one('button', fr.retry).focus();
      await back();
    }
    await until(() => expect(canPlay()).toBe(true));
    await until(() => expect(page.focused).toBe(one('button', 'Jouer')));
  });

  it('leaves the focus on the choice when a part comes and the notice did not have it', async () => {
    await places.part();
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    fetch.mockImplementation(async (url) => served(url));
    await back();
    await until(() => expect(canPlay()).toBe(true));
    await pause(20);
    expect(page.focused).toBeNull();
  });

  it.each(['page', 'game'] as const)('asks no more for a %s when the worker takes the page during the try of the player', async (place) => {
    const workers = new EventTarget();
    Object.assign(connection, { serviceWorker: workers });
    const fails: (() => void)[] = [];
    const slow = () => new Promise<never>((_, reject) => fails.push(() => reject(new TypeError('Failed to fetch'))));
    const load = vi.fn(refused);
    fetch.mockImplementation(refused);
    if (place === 'page') await show(h((await import('./Awaited')).Awaited, { load }));
    else await open('petit');
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    load.mockImplementation(slow);
    fetch.mockImplementation(slow);
    await press(fr.retry);
    await until(() => expect(fails).toHaveLength(1));
    await act(async () => { workers.dispatchEvent(new Event('controllerchange')); });
    await act(async () => fails[0]());
    await until(() => expect(one('button', fr.retry)).toBeDefined());
    await pause(20);
    expect(fails).toHaveLength(1);
    await act(async () => { workers.dispatchEvent(new Event('controllerchange')); }); // nothing is under way any more
    await until(() => expect(fails).toHaveLength(2));
    delete (connection as { serviceWorker?: object }).serviceWorker;
  });

  it('leaves the focus elsewhere alone, and on the button of a large game, which still waits', async () => {
    await places.page();
    await back();
    expect(page.focused).toBeNull();
    await open('grand');
    await until(() => expect(all('button').length).toBeGreaterThan(0));
    const button = all('button').at(-1)!;
    button.focus();
    await back();
    await pause(20);
    expect(page.focused).toBe(button);
  });
});

it('says after some seconds without news that it takes long, once, however slowly the files come', async () => {
  const { LONG, Waiting } = await import('./Waiting');
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const pass = (time: number) => act(async () => { vi.advanceTimersByTime(time); });
    await show(h(Waiting, { message: fr.loading, news: 0 }));
    const line = all('p')[0];
    expect(line.getAttribute('role')).toBe('status');
    await pass(LONG - 1);
    await show(h(Waiting, { message: fr.loading, news: 1000 })); // the first seconds again
    await pass(LONG - 1);
    expect(text()).toBe(plain(fr.loading));
    const said = [text()];
    const listen = () => { if (text() !== said.at(-1)) said.push(text()); };
    for (let file = 2; file < 6; file++) {
      await pass(LONG + 1000);
      listen();
      await show(h(Waiting, { message: fr.loading, news: file * 1000 }));
      listen();
    }
    expect(said).toEqual([plain(fr.loading), plain(`${fr.loading} ${fr.stillWaiting}`)]);
    expect(all('p')).toEqual([line]);
  } finally {
    vi.useRealTimers();
  }
});

it('says after 20 s without an answer that a page takes long, with the ways out, and still takes an answer that comes', async () => {
  const { Awaited } = await import('./Awaited');
  const { SILENCE } = await import('../../pwa/library');
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  try {
    const here = signal(false);
    const answers: { come(): void; fail(): void }[] = [];
    const load = vi.fn(() => new Promise<void>((resolve, reject) => answers.push({
      come: () => {
        here.value = true; // as loadRest does
        resolve();
      },
      fail: () => reject(new TypeError('Failed to fetch')),
    })));
    const Page = () => (here.value ? h('p', {}, 'La page est là.') : h(Awaited, { load }));
    const pass = (time: number) => act(async () => { vi.advanceTimersByTime(time); });
    const settle = (index: number, how: 'come' | 'fail') => act(async () => {
      answers[index][how]();
      await new Promise((resolve) => setImmediate(resolve));
    });
    const labels = () => all('button').map(({ textContent }) => textContent);
    const waits = plain(`${fr.loadingPage} ${fr.stillWaiting}`);
    await show(h(Page, {}));
    await pass(SILENCE - 1);
    expect(text()).toBe(waits);
    await pass(1);
    expect(one('p', fr.slowPage).getAttribute('role')).toBe('alert');
    expect(labels()).toEqual([fr.reload, fr.retry]); // only a new page asks again for a script that the browser still waits for
    await press(fr.retry);
    expect(load).toHaveBeenCalledTimes(2);
    expect(text()).toBe(plain(fr.loadingPage));
    await settle(0, 'fail'); // the attempt before: the player is told of the one under way
    expect(text()).toBe(plain(fr.loadingPage));
    await pass(SILENCE);
    expect(text()).toContain(plain(fr.slowPage));
    // The connection blinks while the last request still hangs, which then fails: another one follows it. The player already knows that it takes long.
    await act(async () => { window.dispatchEvent(new Event('online')); });
    await pass(1500);
    expect(load).toHaveBeenCalledTimes(2);
    await settle(1, 'fail');
    expect(load).toHaveBeenCalledTimes(3);
    expect(text()).toContain(plain(fr.slowPage));
    // The player asks, and the connection blinks after 8 s: the 20 s go on.
    await settle(2, 'fail');
    await press(fr.retry);
    expect(load).toHaveBeenCalledTimes(4);
    await pass(8000);
    await act(async () => { window.dispatchEvent(new Event('online')); });
    await pass(1500);
    await settle(3, 'fail');
    expect(load).toHaveBeenCalledTimes(5);
    expect(text()).toContain(plain(fr.stillBroken)); // that failure is said, and stays during the try that follows
    expect(text()).toContain(fr.trying);
    await pass(SILENCE - 9501);
    expect(text()).toContain(plain(fr.stillBroken));
    await pass(1);
    expect(text()).toContain(plain(fr.slowPage));
    await settle(4, 'come');
    expect(text()).toBe('La page est là.');
    await pass(SILENCE);
    expect(load).toHaveBeenCalledTimes(5);
  } finally {
    vi.useRealTimers();
  }
});

it('keeps a saved classic round and results apart from the descent across age changes', async () => {
  const { chosenAge } = await import('../catalogue/age');
  const { saved } = await import('../saved');
  const { results } = await import('../results/store');
  const { failed3D } = await import('../openView');
  const { sound } = await import('../sound/sound');
  const openSound = vi.spyOn(sound, 'open');
  const closeSound = vi.spyOn(sound, 'close');
  const vue = { id: 'vue', label: 'Vue', default: '3d', choices: [{ value: '3d', label: '3D' }, { value: '2d', label: '2D' }] };
  const classic: GameMeta = {
    ...withStories.meta, look: { since: '1', on: '2026-01-01', place: 'garden', band: '#17457f', music: 'fanfare' },
    options: [{ id: 'conte', label: 'Piste', default: 'a', choices: [{ value: 'a', label: 'La piste' }] }, vue],
  };
  const descent: GameMeta = {
    ...classic, transientRound: true, look: { ...classic.look, music: undefined, effects: true },
    parts: { option: 'conte', first: 'b', levels: false },
    options: [{ id: 'conte', label: 'Piste', default: 'b', choices: [{ value: 'b', label: 'La combe' }] }, vue],
  };
  const prepared: (string | undefined)[] = [];
  const progress: (string | undefined)[] = [];
  let classicPage: GameModule | undefined, alpinePage: GameModule | undefined;
  loadGame.mockResolvedValue({
    meta: classic,
    forAge: (age, loaded) => age === '3-6'
      ? (classicPage ??= { ...loaded, meta: classic })
      : (alpinePage ??= { ...loaded, meta: descent }),
    kept: value => value,
    create(ctx) {
      const alpine = ctx.options.conte === 'b';
      prepared.push(ctx.prepared);
      progress.push(ctx.progress);
      const saves = signal(alpine ? 'snowboard abandoned' : 'classic position');
      const outcome = signal<Outcome | null>(null);
      return {
        ...module.create(ctx), saves, outcome, stars: signal(alpine ? 2 : 0),
        score: signal(alpine ? 9876 : 5432),
        input: () => { outcome.value = { result: 'won', score: 9876, message: 'Fin' }; },
      };
    },
  } satisfies GameModule);
  const age = (value: '3-6' | '7-10' | '11-14') => act(() => { chosenAge.value = value; });
  results.put('petit', 'a', '', { best: 5432, stars: 3, won: true });
  saved.keepProgress('petit', 'Classic progress');
  await age('3-6');
  await open('petit');
  await until(() => expect(canPlay()).toBe(true));
  await act(() => { submit(); });
  const left = saved.of('petit');
  expect(left.round?.position).toBe('classic position');
  expect(openSound).toHaveBeenLastCalledWith('fanfare', expect.any(Function), undefined);

  await age('7-10');
  expect(closeSound).toHaveBeenCalled();
  await until(() => expect(canPlay()).toBe(true));
  expect(text()).not.toMatch(/Reprendre|Classic progress|5[\s ]?432/);
  await act(() => { submit(); });
  expect(openSound).toHaveBeenLastCalledWith(undefined, expect.any(Function), undefined);
  const alpineSession = shown;
  await age('11-14');
  expect(shown).toBe(alpineSession);
  expect(alpineSession.state.value.phase).toBe('playing');
  await act(() => { failed3D.value = true; });
  expect(saved.of('petit')).toEqual(left);
  await act(() => { failed3D.value = false; });
  await act(() => { shown.pause(); });
  const { texts: controls } = await import('../roundTexts');
  await press(controls.restart);
  expect(saved.of('petit')).toEqual(left);
  await age('3-6'); // Leave the descent unfinished.
  await until(() => expect(isOff('Reprendre')).toBe(false));
  expect(text()).toContain('Classic progress');
  expect(saved.of('petit')).toEqual(left);

  await age('7-10');
  await until(() => expect(canPlay()).toBe(true));
  await act(() => { submit(); });
  expect(prepared.at(-1)).toBeUndefined();
  expect(progress.at(-1)).toBe('');
  await act(() => { shown.input({ type: 'action', action: 'up', phase: 'down' }); });
  expect(results.of('petit', 'b', '')).toEqual({ best: 9876, stars: 2, won: true });
  expect(saved.of('petit')).toEqual(left);

  await age('3-6');
  await until(() => expect(isOff('Reprendre')).toBe(false));
  expect(text()).not.toMatch(/9[\s ]?876/);
  expect(results.of('petit', 'a', '')).toEqual({ best: 5432, stars: 3, won: true });
  await act(() => { submit(); });
  expect(prepared.at(-1)).toBe('classic position');
  expect(progress.at(-1)).toBe('Classic progress');
});

it('loads the win bar chunk for a ladder game with levelPaths even without wonRungs', async () => {
  const { winBar } = await import('../loadRest');
  const { texts: roundTexts } = await import('../roundTexts');
  const ladder: GameModule = {
    meta: {
      ...module.meta,
      levelPaths: { mode: 'mode', fixed: { nord: 2, sud: 2 } },
      options: [
        { id: 'mode', label: 'Mode', default: 'nord', choices: [{ value: 'nord', label: 'Nord' }, { value: 'sud', label: 'Sud' }] },
        { id: 'niveau', label: 'Niveau', default: '1', rungs: true, choices: [{ value: '1', label: '1' }, { value: '2', label: '2' }] },
      ],
    },
    create: module.create,
  };
  loadGame.mockResolvedValue(ladder);
  await open('petit');
  await until(() => expect(one('button', 'Jouer')).toBeDefined());
  expect(winBar.peek()).not.toBeNull();
  expect(page.root.querySelector('.g-level-map')).not.toBeNull();
  await act(() => { submit(); });
  await act(() => { shown.input({ type: 'action', action: 'primary', phase: 'down' }); });
  await until(() => expect(one('button', roundTexts.nextLevel)).toBeDefined());
});
