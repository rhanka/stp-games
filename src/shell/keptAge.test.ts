// The band of games kept on the device: what is written, what a damaged entry does, and who may read it.
import { type ComponentChild, h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type Age, AGES } from '../core/ages';
import type { GameCard } from './catalogue/card';
import { DRESSED, dressPage, keepAge, keptAge, parseAge, STORAGE_KEY } from './keptAge';
import { all, click, installPage, one, page } from './testPage';

installPage();
const { AgeChoice } = await import('./catalogue/AgeChoice');
const { chosenAge, takeAge } = await import('./catalogue/age');
const { Shelf } = await import('./catalogue/Shelf');
const { preferences } = await import('./catalogue/preferences');
const { ratings } = await import('./ratings/store');

const games: GameCard[] = AGES.map((age) => ({ meta: { id: `g-${age}`, title: `Jeu ${age}`, summary: '', learning: '', players: 1, look: { ages: [age] } } }));
const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const touch = (band: Age | undefined) => act(() => { all('input')[band ? AGES.indexOf(band) + 1 : 0].dispatchEvent(new Event('change')); });
/** The site opens again: the page forgets, the device does not. */
const openAgain = () => {
  chosenAge.value = undefined;
  takeAge();
  return chosenAge.value;
};

let entries: Map<string, string>;
beforeEach(() => {
  entries = new Map();
  page.storage = () => ({ getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => void entries.set(key, value), removeItem: (key: string) => void entries.delete(key) }) as Storage;
});
afterEach(async () => {
  await show(null);
  chosenAge.value = undefined;
  delete document.documentElement.dataset.age;
  vi.restoreAllMocks();
});

it('opens again with the button last touched, and "Tous" leaves nothing on the device', async () => {
  await show(h(AgeChoice, { games }));
  expect(entries.size).toBe(0);
  for (const band of AGES) {
    await touch(band);
    expect([...entries]).toEqual([['stp-games.age', JSON.stringify({ version: 1, band })]]);
    expect(openAgain()).toBe(band);
  }
  await touch(undefined);
  expect(entries.size).toBe(0);
  expect(openAgain()).toBeUndefined();
});

it('is erased with the other choices, at once', async () => {
  keepAge('11-14');
  takeAge();
  preferences.setSort('recent');
  await show(h(Shelf, { games }));
  await act(() => { click(one('button', 'Effacer mes choix')); });
  expect([entries.size, chosenAge.value, openAgain()]).toEqual([0, undefined, undefined]);
});

it('shows all the games for what it cannot read, and holds for the visit without storage', async () => {
  for (const text of [null, '', '{', 'null', '[]', '"11-14"', '{"version":2,"band":"11-14"}', '{"version":1}', '{"version":1,"band":"12"}', '{"version":1,"band":["11-14"]}']) expect(parseAge(text), `${text}`).toBeUndefined();
  page.storage = () => { throw new Error('refused'); };
  await show(h(AgeChoice, { games }));
  await touch('11-14');
  expect([chosenAge.value, keptAge()]).toEqual(['11-14', undefined]);
});

it('never writes over the entry of a later release, and "Tous" still removes it', () => {
  const later = JSON.stringify({ version: 2, bands: ['11-14'] });
  entries.set(STORAGE_KEY, later);
  keepAge('3-6');
  expect([entries.get(STORAGE_KEY), keptAge()]).toEqual([later, undefined]);
  keepAge(undefined);
  expect(entries.size).toBe(0);
  entries.set(STORAGE_KEY, '{'); // damaged: nothing to lose
  keepAge('3-6');
  expect(keptAge()).toBe('3-6');
});

it('dresses the page before anything else, for a band that has a look', () => {
  const bars = [{ content: '#2b4132', dataset: {} }, { content: '#170c07', dataset: {} }];
  Object.assign(document, { querySelectorAll: () => bars });
  const light = { matches: false };
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => (document.documentElement.dataset.colorMode === 'dark' ? ' #0c101a' : ' #161b2a') }));
  Object.assign(window, { matchMedia: () => light });
  for (const band of [undefined, ...AGES]) {
    delete document.documentElement.dataset.age;
    keepAge(band);
    dressPage();
    expect(document.documentElement.dataset.age, band).toBe(band && DRESSED.includes(band) ? band : undefined);
    expect(bars.map(({ content }) => content), band).toEqual(band && DRESSED.includes(band) ? ['#161b2a', '#161b2a'] : ['#2b4132', '#170c07']);
    bars.forEach((bar, index) => (bar.content = ['#2b4132', '#170c07'][index]));
  }
  // The bar of the browser at the same moment, in the light of the device.
  keepAge('11-14');
  for (const [matches, shade] of [[true, '#0c101a'], [false, '#161b2a']] as const) {
    light.matches = matches;
    dressPage();
    expect(bars.map(({ content }) => content)).toEqual([shade, shade]);
  }
});

it('is a filter of the games in its words, never the age of the player', async () => {
  await show(h(AgeChoice, { games }));
  expect(all('legend').map((legend) => [legend.textContent, legend.getAttribute('class')])).toEqual([['Jeux pour…', null]]);
  const spoken = all('input').map((input) => input.getAttribute('aria-label')).join();
  expect(`${page.root.textContent} ${spoken}`).not.toMatch(/\b(ton|votre|mon|quel) âge\b/i);
});

it('is not in a rating, nor in any other entry of the device', async () => {
  keepAge('11-14');
  takeAge();
  ratings.put('g', { stars: 3, comment: 'Bien' });
  preferences.setSort('recent');
  preferences.markPlayed('g', 5);
  const others = [...entries].filter(([key]) => key !== STORAGE_KEY);
  expect(others.length).toBeGreaterThan(0);
  expect(others.join()).not.toMatch(/11-14|\bage\b|band/);
});

/** Every source of the site and of the service of the accounts, once that one is here. */
const sources = Object.entries({
  ...import.meta.glob<string>(['../**/*.{ts,tsx,js}', '!../**/*.test.ts', '!./keptAge.ts'], { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>(['../../services/**/*.ts', '!../../**/node_modules/**', '!../../services/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }),
});
const naming = (word: RegExp) => sources.filter(([, code]) => word.test(code)).map(([file]) => file).sort();

it('is read by the first page, the look and the page of a game: not by the accounts, the scores, the ratings, nor by what asks a server', () => {
  expect(naming(/stp-games\.age\b/)).toEqual([]); // the key is written in keptAge.ts alone
  expect(naming(/\bkeptAge\b(?!\.ts)/)).toEqual(['../start.ts', './ageLook.ts', './catalogue/age.ts']);
  const readers = naming(/\b(chosenAge|chooseAge|takeAge)\b/);
  expect(readers).toEqual(['../main.tsx', './App.tsx', './GamePage.tsx', './ageLook.ts', './catalogue/AgeChoice.tsx', './catalogue/Hero.tsx', './catalogue/Shelf.tsx', './catalogue/age.ts', './loading/GameEntry.tsx']);
  const asks = naming(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
  expect(asks.length).toBeGreaterThan(1);
  expect(asks.filter((file) => readers.includes(file))).toEqual(['../main.tsx']);
  // It fetches the files of the site by their names. All that it knows of the band is this call, which gives nothing back.
  const main = sources.find(([file]) => file === '../main.tsx')![1];
  expect(main.split('\n').filter((line) => /\b\w+Age\b|\bband\b/.test(line))).toEqual([
    "import { takeAge } from './shell/catalogue/age';", "import { followAge } from './shell/ageLook';", 'takeAge();', 'followAge();',
  ]);
  expect(takeAge()).toBeUndefined();
});
