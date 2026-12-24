// Our order of an age and the sort that is kept, as the shelf and the search show them together.
import { type ComponentChild, h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { all, choose, field, installPage, page } from '../testPage';
import type { GameCard } from './card';
import type { Sort } from './preferences';

installPage();
const { SearchView } = await import('./SearchView');
const { Shelf } = await import('./Shelf');
const { chosenAge } = await import('./age');
const { preferences, SORTS, STORAGE_KEY } = await import('./preferences');
const { onlyAge, ourOrder, query, resetSearch } = await import('./query');
const { texts } = await import('./texts');

const card = (id: string, title: string, place?: number): GameCard => ({
  meta: { id, title, summary: 'Un résumé.', learning: 'Un savoir.', players: 1, categories: ['reflexion'], look: { ages: ['11-14'], ...(place !== undefined && { places: { '11-14': place } }) } },
});
const games = [card('a', 'Abeille', 1), card('b', 'Bambou'), card('c', 'Cigale', 0)];
const [OURS, BY_NAME] = [['Cigale', 'Abeille', 'Bambou'], ['Abeille', 'Bambou', 'Cigale']];

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const titles = () => all('h3').map((title) => title.textContent);
const names = [texts.ourOrder, ...SORTS.map((sort) => texts.sorts[sort as keyof typeof texts.sorts])].filter(Boolean);
const ticked = () => names.filter((name) => all('label').some((label) => label.textContent === name) && field(name).checked);
const shelf = async () => {
  await show(h(Shelf, { games }));
  return titles().slice(0, games.length);
};
const search = async () => {
  onlyAge.value = '11-14';
  await show(h(SearchView, { games }));
  return [titles(), ticked()];
};

let entries: Map<string, string>;
beforeEach(() => {
  entries = new Map();
  page.storage = () => ({ getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => void entries.set(key, value), removeItem: (key: string) => void entries.delete(key) }) as Storage;
  preferences.erase();
  ourOrder.value = null;
  chosenAge.value = '11-14';
});
afterEach(async () => {
  await show(null);
  resetSearch();
  chosenAge.value = undefined;
  vi.restoreAllMocks();
});
const keep = (sort: Sort) => preferences.setSort(sort);
const kept = () => (JSON.parse(entries.get(STORAGE_KEY)!) as { sort: Sort }).sort;

it('begins the visit in our order, on the shelf and in the search, over a sort by name', async () => {
  expect(await shelf()).toEqual(OURS);
  expect(await search()).toEqual([OURS, [texts.ourOrder]]);
  expect(entries.size).toBe(0);
});

it('leaves another kept sort alone, in both places', async () => {
  keep('category');
  expect(await shelf()).toEqual(BY_NAME);
  expect(await search()).toEqual([BY_NAME, [texts.sorts.category]]);
});

it('takes our order for the visit without a word on the device, and keeps any other sort as before', async () => {
  keep('recent');
  const before = entries.get(STORAGE_KEY);
  await search();
  await act(() => { choose(texts.ourOrder); });
  expect([titles(), ticked()]).toEqual([OURS, [texts.ourOrder]]);
  expect(entries.get(STORAGE_KEY)).toBe(before);
  expect(await shelf()).toEqual(OURS);

  await search();
  await act(() => { choose(texts.sorts.name); });
  expect([titles(), ticked(), kept()]).toEqual([BY_NAME, [texts.sorts.name], 'name']);
  expect(await shelf()).toEqual(BY_NAME);
});

it('says our order only over games that have a place in it, with one sort ticked always', async () => {
  await search();
  await act(() => { query.value = 'Bambou'; });
  expect([titles(), ticked()]).toEqual([['Bambou'], [texts.sorts.name]]);
  expect(all('label').map((label) => label.textContent)).not.toContain(texts.ourOrder);
});
