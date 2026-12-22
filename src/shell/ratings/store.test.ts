import { expect, it } from 'vitest';
import { createRatings, MAX_COMMENT, STORAGE_KEY, type Rating } from './store';

function createStorage(initial?: string) {
  const entries = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  } as Storage;
  return { entries, storage };
}

const good: Rating = { stars: 4, comment: 'Très bien' };

it('keeps ratings from one visit to the next, in one versioned entry', () => {
  const { entries, storage } = createStorage();
  const first = createRatings(() => storage);
  expect(entries.size).toBe(0);
  first.put('a', { stars: 1, comment: '' });
  first.put('b', good);
  first.put('a', { stars: 5, comment: 'Ligne 1\n\nLigne 3 <b>&' });
  expect(first.list()).toEqual([{ gameId: 'a', stars: 5, comment: 'Ligne 1\n\nLigne 3 <b>&' }, { gameId: 'b', ...good }]);
  expect([...entries.keys()]).toEqual([STORAGE_KEY]);
  expect(JSON.parse(entries.get(STORAGE_KEY)!).version).toBe(1);

  const second = createRatings(() => storage);
  expect(second.list()).toEqual(first.list());
  second.remove('a');
  expect(second.get('a')).toBeUndefined();
  expect(entries.get(STORAGE_KEY)).not.toContain('Ligne');
  expect(createRatings(() => storage).list()).toEqual([{ gameId: 'b', ...good }]);
});

it('remembers a dismissal for its game only, and does not invite again after a deletion', () => {
  const { storage } = createStorage();
  const first = createRatings(() => storage);
  first.dismiss('a');
  first.put('b', good);
  expect(['a', 'b', 'c'].map(first.dismissed)).toEqual([true, false, false]);
  first.remove('b');
  first.put('a', good);
  expect(['a', 'b', 'c'].map(createRatings(() => storage).dismissed)).toEqual([true, true, false]);
});

it('limits the comment, trims it and keeps no half of an emoji', () => {
  const store = createRatings(() => createStorage().storage);
  const kept = (comment: string) => {
    store.put('a', { stars: 3, comment });
    return store.get('a')!.comment;
  };
  expect(kept('x'.repeat(MAX_COMMENT))).toHaveLength(500);
  expect(kept('x'.repeat(MAX_COMMENT + 1))).toHaveLength(500);
  expect(kept(`${'x'.repeat(499)}😀`)).toBe('x'.repeat(499));
  expect(kept(`${'x'.repeat(498)}😀`)).toHaveLength(500);
  expect(kept(`${'x'.repeat(497)}👨‍👩‍👧`)).toBe(`${'x'.repeat(497)}👨`);
  expect(kept(' \n un\r\ndeux \n')).toBe('un\ndeux');
  expect(kept(' \n ')).toBe('');
});

it.each([0, 6, 2.5, '3', null, NaN])('refuses %j stars', (stars) => {
  const store = createRatings(() => createStorage().storage);
  store.put('a', { stars, comment: 'x' } as unknown as Rating);
  expect(store.list()).toEqual([]);
});

it('works for the visit, and says so, when the storage is denied, full, or forgets', () => {
  const { storage } = createStorage();
  const broken: (() => Storage)[] = [
    () => { throw new Error('denied'); },
    () => undefined as unknown as Storage,
    () => ({ ...storage, setItem: () => { throw new Error('full'); } }),
    () => ({ ...storage, setItem: () => {} }),
  ];
  for (const access of broken) {
    const store = createRatings(access);
    expect(store.kept.value).toBe(true);
    store.put('a', good);
    store.put('b', good);
    store.dismiss('c');
    expect(store.kept.value).toBe(false);
    expect(store.list().map(({ gameId }) => gameId)).toEqual(['a', 'b']);
    store.remove('a');
    expect(store.get('a')).toBeUndefined();
    expect(store.dismissed('c')).toBe(true);
  }
});

it('writes everything once the storage has room again', () => {
  const { storage } = createStorage();
  let full = true;
  const store = createRatings(() => ({
    ...storage,
    setItem(key: string, value: string) {
      if (full) throw new Error('full');
      storage.setItem(key, value);
    },
  }));
  store.put('a', good);
  full = false;
  store.put('b', good);
  expect(store.kept.value).toBe(true);
  expect(createRatings(() => storage).list()).toHaveLength(2);
});

it('keeps a change that could not be written when another tab writes, unless it is about the same game', () => {
  const { entries, storage } = createStorage();
  let full = true;
  const other = createRatings(() => storage);
  const store = createRatings(() => ({
    ...storage,
    setItem(key: string, value: string) {
      if (full) throw new Error('full');
      storage.setItem(key, value);
    },
  }));
  const hear = () => store.receive(entries.get(STORAGE_KEY)!);
  store.put('a', good);
  store.put('b', good);
  store.dismiss('c');
  other.put('d', good);
  hear();
  expect(store.list().map(({ gameId }) => gameId).sort()).toEqual(['a', 'b', 'd']);
  expect(store.dismissed('c')).toBe(true);
  expect(store.kept.value).toBe(false);

  other.put('a', { stars: 1, comment: 'later' });
  hear();
  expect(store.get('a')).toEqual({ stars: 1, comment: 'later' });
  expect(store.get('b')).toEqual(good);
  expect(store.kept.value).toBe(false);

  full = false;
  store.put('e', good);
  expect(store.kept.value).toBe(true);
  const device = createRatings(() => storage);
  expect(device.list().map(({ gameId, stars }) => gameId + stars).sort()).toEqual(['a1', 'b4', 'd4', 'e4']);
  expect(device.dismissed('c')).toBe(true);
});

it('forgets a change that could not be written when the storage is cleared', () => {
  const store = createRatings(() => { throw new Error('denied'); });
  store.put('a', good);
  store.receive(null);
  expect(store.list()).toEqual([]);
  expect(store.kept.value).toBe(true);
});

it('keeps the last write of two tabs, and the ratings of both', () => {
  const { entries, storage } = createStorage();
  const [one, two] = [createRatings(() => storage), createRatings(() => storage)];
  one.put('a', { stars: 1, comment: 'one' });
  two.put('b', good); // has not heard from the first tab yet
  two.put('a', { stars: 2, comment: 'two' });
  expect(createRatings(() => storage).list()).toEqual([{ gameId: 'a', stars: 2, comment: 'two' }, { gameId: 'b', ...good }]);
  one.receive(entries.get(STORAGE_KEY)!);
  expect(one.list()).toEqual(two.list());
  one.receive(null);
  expect(one.list()).toEqual([]);
});

it.each(['', '{', 'null', '3', '[]', '"text"', '{}', '{"version":1}', '{"version":1,"ratings":3,"dismissed":{}}'])('starts empty from %j, and can write again', (text) => {
  const { storage } = createStorage(text);
  const store = createRatings(() => storage);
  expect(store.list()).toEqual([]);
  store.put('a', good);
  expect(createRatings(() => storage).get('a')).toEqual(good);
});

it('keeps the sound ratings of a damaged entry', () => {
  const damaged = { a: good, b: null, c: { stars: 9 }, d: { stars: 2, comment: 7 }, e: { stars: 3, comment: 'x'.repeat(900) } };
  const store = createRatings(() => createStorage(JSON.stringify({ version: 1, ratings: damaged, dismissed: ['z', 4] })).storage);
  expect(store.list().map(({ gameId, stars, comment }) => [gameId, stars, comment.length])).toEqual([['a', 4, 9], ['d', 2, 0], ['e', 3, 500]]);
  expect(store.dismissed('z')).toBe(true);
  expect(store.get('constructor')).toBeUndefined();
});

it('leaves the entry of a later version untouched', () => {
  const later = '{"version":2,"notes":["precious"]}';
  const { entries, storage } = createStorage(later);
  const store = createRatings(() => storage);
  store.put('a', good);
  expect(store.get('a')).toEqual(good);
  expect(store.kept.value).toBe(false);
  expect(entries.get(STORAGE_KEY)).toBe(later);
});
