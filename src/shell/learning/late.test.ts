// The page of the settings has a script of its own: it can be late, or never come. What guards a child does not wait for it.
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CardMeta } from '../catalogue/card';
import { all, click, installPage, one, page, submit, type } from '../testPage';

vi.mock('../games', () => ({ loadGame: vi.fn(), loadPart: vi.fn(), hasPart: vi.fn() })); // the real one needs the cards of all the games
// These routes use an empty catalogue. Importing the real first page would build the cards for both languages.
vi.mock('virtual:first-cards', () => ({ default: { cards: [], rows: null } }));
/** The answers to the requests for that script, in the order of the requests. Every other script comes at once. */
let answers: { come(): Promise<void>; fail(): void }[] = [];
vi.mock('../../pwa/update', async (original) => ({
  ...await original<typeof import('../../pwa/update')>(),
  insist: (ask: () => Promise<unknown>) => (!String(ask).includes('ParentsPage') ? ask() : new Promise((resolve, reject) => answers.push({
    come: () => ask().then(resolve),
    fail: () => reject(new TypeError('Failed to fetch')),
  }))),
}));

type Screens = { App: typeof import('../App').App; route: typeof import('../router').route; TimeUp: typeof import('./TimeUp').TimeUp; openSettings(): void; learning: typeof import('./store').learning };
let screens: Screens;
let fr: typeof import('./texts').texts.fr;
let waiting: typeof import('../loading/texts').fr;

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const text = () => page.root.textContent;
const openPage = () => show(h(screens.App, { games: [] }));
const settle = (index: number, how: 'come' | 'fail') => act(async () => {
  await answers[index][how]();
  await new Promise((resolve) => setImmediate(resolve));
});

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  installPage();
  answers = [];
  screens = {
    App: (await import('../App')).App, route: (await import('../router')).route, TimeUp: (await import('./TimeUp')).TimeUp,
    openSettings: (await import('./openSettings')).openSettings, learning: (await import('./store')).learning,
  };
  screens.learning.erase();
  ({ fr } = (await import('./texts')).texts);
  ({ fr: waiting } = await import('../loading/texts'));
  screens.route.value = { page: 'parents' };
});
afterEach(async () => {
  await show(null);
  vi.restoreAllMocks();
});

it('says that the page of the settings has not come, and lets one try again', async () => {
  await openPage();
  expect(answers).toHaveLength(1);
  expect(all('h1')).toEqual([]);
  await settle(0, 'fail');
  expect(one('p', waiting.brokenPage).getAttribute('role')).toBe('alert');
  await act(async () => { click(one('button', waiting.retry)); });
  expect(answers).toHaveLength(2);
  await settle(1, 'come');
  expect(one('h1').textContent).toBe(fr.settings.title);
  expect(page.focused).toBe(one('h1'));
  // Once here, it stays: the next opening waits for nothing.
  await show(null);
  await openPage();
  expect(one('h1').textContent).toBe(fr.settings.title);
  expect(answers).toHaveLength(2);
});

it('opens the settings for the adult who has just answered, once their page has come late', async () => {
  screens.openSettings();
  await openPage();
  await settle(0, 'come');
  expect(text()).toContain(fr.settings.on);
  await show(null);
  await openPage();
  expect(text()).not.toContain(fr.settings.on);
});

it('asks its question again when that adult has left before the page came', async () => {
  screens.openSettings();
  await openPage();
  await show(null);
  await settle(0, 'come');
  await openPage();
  expect(one('h1').textContent).toBe(fr.settings.title);
  expect(text()).not.toContain(fr.settings.on);
  expect(text()).toContain(fr.adult.answer);
});

it('stops a child, and lets an adult answer and give minutes, without that script', async () => {
  const meta = { id: 'jeu', title: 'Jeu', summary: '', learning: '', players: 1 } as CardMeta;
  const onGiven = vi.fn();
  await show(h(screens.TimeUp, { meta, games: [], closure: { reason: 'stock', at: null, needsMinutes: false }, stopped: null, asked: false, onGiven, onLeave: () => {} }));
  const [first, second, third] = one('p', 'Multipliez').textContent.match(/\d+/g)!.map(Number);
  await act(() => { type(fr.adult.answer, String(first * second + (text().includes('puis ajoutez') ? third : -third))); });
  await act(() => { submit(); });
  await act(() => { click(all('button').find(({ textContent }) => /\d/.test(textContent))!); });
  expect(onGiven).toHaveBeenCalledOnce();
  expect(screens.learning.state.value.gift).toBeGreaterThan(0);
  expect(answers).toEqual([]);
});

it('offers no back link to the game itself on the time-up screen of an app', async () => {
  const { solo } = await import('../solo');
  const meta = { id: 'jeu', title: 'Jeu', summary: '', learning: '', players: 1 } as CardMeta;
  const timeUp = () => h(screens.TimeUp, { meta, games: [], closure: { reason: 'stock', at: null, needsMinutes: false }, stopped: null, asked: false, onGiven: () => {}, onLeave: () => {} });
  // On the ordinary site, the link leads back to the catalogue.
  await show(timeUp());
  expect(page.root.querySelector('.back')?.getAttribute('href')).toBe('#/');
  // In an app of one game it would point at the game itself: there is no link, the system back leaves the app.
  solo.value = 'jeu';
  await show(timeUp());
  expect(page.root.querySelector('.back')).toBeNull();
  solo.value = null;
});
