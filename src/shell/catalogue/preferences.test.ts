import { expect, it } from 'vitest';
import { createPreferences, DEFAULTS, parsePreferences, STORAGE_KEY } from './preferences';

function createStorage(initial?: string) {
  const entries = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  } as Storage;
  return { entries, storage };
}

it('keeps pins, order, sort and last rounds from one visit to the next, in one entry', () => {
  const { entries, storage } = createStorage();
  const first = createPreferences(() => storage);
  expect(entries.size).toBe(0);
  for (const id of ['a', 'b', 'c', 'd']) first.togglePin(id);
  first.togglePin('b');
  first.swapPins('a', 'd');
  first.setSort('recent');
  first.markPlayed('a', 5);
  const expected = { pinned: ['d', 'c', 'a'], sort: 'recent', played: { a: 5 } };
  expect(first.state.value).toEqual(expected);
  expect([...entries.keys()]).toEqual([STORAGE_KEY]);
  expect(createPreferences(() => storage).state.value).toEqual(expected);
});

it('erases everything', () => {
  const { entries, storage } = createStorage();
  const preferences = createPreferences(() => storage);
  preferences.togglePin('a');
  preferences.erase();
  expect(preferences.state.value).toEqual(DEFAULTS);
  expect(entries.size).toBe(0);
});

it('ignores a swap with a game that is not pinned', () => {
  const preferences = createPreferences(() => createStorage().storage);
  preferences.togglePin('a');
  preferences.swapPins('a', 'b');
  expect(preferences.state.value.pinned).toEqual(['a']);
});

it('works for the visit when the storage cannot be reached, or refuses to write', () => {
  const full = { ...createStorage().storage, setItem: () => { throw new Error('full'); } } as Storage;
  for (const storage of [() => { throw new Error('denied'); }, () => full]) {
    const preferences = createPreferences(storage);
    preferences.togglePin('a');
    preferences.setSort('category');
    expect(preferences.state.value).toEqual({ pinned: ['a'], sort: 'category', played: {} });
    preferences.erase();
    expect(preferences.state.value).toEqual(DEFAULTS);
  }
});

it('takes the choices made in another tab', () => {
  const preferences = createPreferences(() => createStorage().storage);
  preferences.receive('{"version":1,"pinned":["z"]}');
  expect(preferences.state.value.pinned).toEqual(['z']);
  preferences.receive(null);
  expect(preferences.state.value).toEqual(DEFAULTS);
});

it.each([null, '', '{', 'null', '3', '[]', '"text"', '{}', '{"version":2,"pinned":["a"]}'])('falls back to the defaults for %j', (text) => {
  expect(parsePreferences(text)).toEqual(DEFAULTS);
});

it('keeps the sound fields of a damaged entry', () => {
  const text = JSON.stringify({ version: 1, pinned: ['a', 3, 'a', null, 'b'], sort: 'size', played: { a: 1, b: 'x', c: null } });
  expect(parsePreferences(text)).toEqual({ pinned: ['a', 'b'], sort: 'name', played: { a: 1 } });
  expect(parsePreferences('{"version":1,"pinned":"a","sort":"recent","played":4}')).toEqual({ pinned: [], sort: 'recent', played: {} });
});
