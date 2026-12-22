import { expect, it } from 'vitest';
import type { RoundEnd } from '../../core/session';
import { DEFAULTS, dayOf } from './minutes';
import { createLearningStore, STORAGE_KEY } from './store';
import { createStorage } from './testStorage';

const NOON = new Date(2026, 11, 22, 12).getTime();
const round: RoundEnd = {
  type: 'round-end', gameId: 'echecs', startedAt: 0, endedAt: 1, activeSeconds: 60, actedSeconds: 10,
  outcome: { result: 'won', message: '' },
};

it('writes nothing until it is used, then one entry that comes back at the next visit', () => {
  const { entries, storage } = createStorage();
  const store = createLearningStore(() => storage);
  expect(entries.size).toBe(0);
  store.set({ on: true, perRound: 10 });
  store.earn(round);
  store.give(2);
  expect(store.use(150, NOON)).toBe(0);
  expect([...entries.keys()]).toEqual([STORAGE_KEY]);
  const next = createLearningStore(() => storage).state.value;
  expect(next).toEqual(store.state.value);
  expect(next).toMatchObject({ settings: { on: true, perRound: 10 }, balance: 570, gift: 0, used: 30, day: dayOf(NOON) });
  store.erase();
  expect(entries.size).toBe(0);
  expect(store.state.value).toEqual(DEFAULTS);
});

it('adds up what two tabs do, even before they hear from each other', () => {
  const { storage } = createStorage();
  const [a, b] = [createLearningStore(() => storage), createLearningStore(() => storage)];
  a.set({ on: true });
  b.earn(round);
  a.use(100, NOON);
  b.use(50, NOON);
  a.give(1);
  expect(a.state.value).toMatchObject({ settings: { on: true }, balance: 150, used: 150, gift: 60 });
  b.receive(storage.getItem(STORAGE_KEY));
  expect(b.state.value).toEqual(a.state.value);
});

it('goes back to the start when the data is cleared in another tab', () => {
  const { entries, storage } = createStorage();
  const store = createLearningStore(() => storage);
  store.set({ on: true });
  entries.clear();
  store.receive(null);
  expect(store.state.value).toEqual(DEFAULTS);
  store.set({ on: true });
  entries.clear();
  store.use(5, NOON); // not told yet
  expect(store.state.value.settings.on).toBe(false);
});

it('lasts for the visit when the storage cannot be reached, is full, or forgets', () => {
  const { storage } = createStorage();
  const storages: (() => Storage)[] = [
    () => { throw new Error('denied'); },
    () => ({ ...storage, setItem: () => { throw new Error('full'); } }),
    () => ({ ...storage, setItem: () => {} }),
  ];
  for (const open of storages) {
    const store = createLearningStore(open);
    expect(store.kept.value).toBe(true);
    store.set({ on: true });
    expect(store.kept.value).toBe(false);
    store.earn(round);
    store.use(60, NOON);
    store.use(60, NOON);
    expect(store.state.value).toMatchObject({ settings: { on: true }, balance: 180, used: 120 });
  }
});

it('keeps counting from memory when the storage fills up, and writes again when it can', () => {
  const { entries, storage } = createStorage();
  let full = false;
  const store = createLearningStore(() => ({
    ...storage,
    setItem: (key: string, value: string) => {
      if (full) throw new Error('full');
      entries.set(key, value);
    },
  }));
  store.set({ on: true });
  store.earn(round);
  full = true;
  store.use(100, NOON);
  store.use(100, NOON);
  expect(store.state.value.balance).toBe(100);
  full = false;
  store.use(10, NOON);
  expect(store.kept.value).toBe(true);
  expect(createLearningStore(() => storage).state.value.balance).toBe(90);
});

it('makes an adult wait after each error, across tabs and visits, and forgets after a right answer', () => {
  const { storage } = createStorage();
  const store = createLearningStore(() => storage);
  expect(store.answer(false, NOON)).toBe('wrong');
  const other = createLearningStore(() => storage);
  expect(other.answer(true, NOON + 4999)).toBe('wait');
  expect(other.answer(false, NOON + 5000)).toBe('wrong');
  expect(store.answer(true, NOON + 19_000)).toBe('wait');
  expect(store.answer(true, NOON + 20_000)).toBe('open');
  expect(store.state.value).toMatchObject({ errors: 0, failedAt: 0 });
});

it('ends the wait even when the clock was moved back', () => {
  const store = createLearningStore(() => createStorage().storage);
  store.answer(false, NOON);
  const earlier = NOON - 1e10;
  expect(store.answer(true, earlier)).toBe('wait');
  store.followClock(earlier);
  expect(store.answer(true, earlier + 5000)).toBe('open');
});

it('ends the wait after an error even when the clock goes back', () => {
  const store = createLearningStore(() => createStorage().storage);
  const hourAgo = NOON - 3_600_000;
  expect(store.answer(false, NOON)).toBe('wrong');
  expect(store.answer(true, hourAgo)).toBe('wait');
  expect(store.answer(true, hourAgo + 4_000)).toBe('wait');
  expect(store.answer(true, hourAgo + 5_000)).toBe('open');
});
