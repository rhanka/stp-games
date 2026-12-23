import { expect, it } from 'vitest';
import type { Outcome } from '../../core/contract';
import { createResults, parseResults, rememberResults, STORAGE_KEY } from './store';

function createStorage(text?: string) {
  const entries = new Map<string, string>(text === undefined ? [] : [[STORAGE_KEY, text]]);
  const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => void entries.set(key, value) } as Storage;
  return { entries, storage };
}

it('keeps the best score of each part at each level, and that a round was won there', () => {
  const { entries, storage } = createStorage();
  const first = createResults(() => storage);
  expect(first.of('flipper', 'a', 'calme')).toBeUndefined();
  first.put('flipper', 'a', 'calme', { best: 300, won: true });
  first.put('flipper', 'a', 'calme', { best: 500, won: false });
  first.put('flipper', 'a', 'calme', { best: 100, won: false });
  first.put('flipper', 'a', 'vif', { best: 40, won: false });
  first.put('flipper', 'b', 'calme', { best: 7, won: false });
  const next = createResults(() => storage);
  expect(next.of('flipper', 'a', 'calme')).toEqual({ best: 500, won: true });
  expect(next.of('flipper', 'a', 'vif')).toEqual({ best: 40, won: false });
  expect(next.of('flipper', 'b', 'calme')).toEqual({ best: 7, won: false });
  expect([...entries.keys()]).toEqual([STORAGE_KEY]);
});

it('adds to what another tab has written, and follows it', () => {
  const { entries, storage } = createStorage();
  const [one, two] = [createResults(() => storage), createResults(() => storage)];
  one.put('flipper', 'a', 'calme', { best: 300, won: true });
  two.put('flipper', 'b', 'vif', { best: 9, won: false });
  expect(createResults(() => storage).of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  one.receive(entries.get(STORAGE_KEY)!);
  expect(one.of('flipper', 'b', 'vif')).toEqual({ best: 9, won: false });
});

it('never loses what it knows to another tab: not to one that knows less, that cleared the storage, or that is of a later release', () => {
  const store = createResults(() => ({ ...createStorage().storage, setItem: () => { throw new Error('full'); } }) as Storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  for (const text of ['{"version":1,"results":{"flipper":{"a/calme":{"best":200,"won":false},"b/vif":{"best":9,"won":false}}}}', null, '{"version":2,"results":"something else"}', '{']) {
    store.receive(text);
    expect(store.of('flipper', 'a', 'calme'), String(text)).toEqual({ best: 300, won: true });
    expect(store.of('flipper', 'b', 'vif'), String(text)).toEqual({ best: 9, won: false });
  }
});

it('writes a result that could not be written with the next one, whatever that one is', () => {
  const { entries, storage } = createStorage();
  let full = true;
  const store = createResults(() => ({ ...storage, setItem: (key: string, value: string) => { if (full) throw new Error('full'); storage.setItem(key, value); } }) as Storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  store.receive('{"version":1,"results":{"flipper":{"c/calme":{"best":5,"won":false}}}}');
  store.put('flipper', 'a', 'vif', { best: 40, won: false });
  expect(entries.size).toBe(0);
  full = false;
  store.put('flipper', 'b', 'calme', { best: 1, won: false });
  const next = createResults(() => storage);
  expect(next.of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  expect(next.of('flipper', 'a', 'vif')).toEqual({ best: 40, won: false });
  expect(next.of('flipper', 'b', 'calme')).toEqual({ best: 1, won: false });
  expect(next.of('flipper', 'c', 'calme')).toEqual({ best: 5, won: false });
});

it('writes all it knows once the entry of a later release is gone', () => {
  const { entries, storage } = createStorage('{"version":2,"results":"something else"}');
  const store = createResults(() => storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  entries.clear();
  store.put('flipper', 'b', 'calme', { best: 1, won: false });
  expect(createResults(() => storage).of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
});

it('leaves out what is damaged, one result at a time', () => {
  for (const text of [null, '', '{', '[]', '3', '{"version":1}', '{"version":1,"results":[]}', '{"version":9,"results":{"a":{"b/c":{"best":1}}}}']) expect(parseResults(text)).toEqual({});
  expect(parseResults('{"version":1,"results":{"a":{"b/c":{"best":1,"won":"yes"},"b/d":{"best":"2"},"b/e":4},"f":null}}')).toEqual({ a: { 'b/c': { best: 1, won: false } }, f: {} });
});

it('never writes over the entry of a later release', () => {
  const text = '{"version":2,"results":"something else"}';
  const { entries, storage } = createStorage(text);
  const store = createResults(() => storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  expect(entries.get(STORAGE_KEY)).toBe(text);
});

it('lasts for the visit when the storage cannot be reached, or refuses to write', () => {
  const full = { ...createStorage().storage, setItem: () => { throw new Error('full'); } } as Storage;
  for (const storage of [() => { throw new Error('denied'); }, () => full]) {
    const store = createResults(storage);
    store.put('flipper', 'a', 'calme', { best: 300, won: true });
    expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  }
});

it('remembers the rounds played to their end, and only for a game made of parts', () => {
  const store = createResults(() => createStorage().storage);
  let place: { part: string; level: string } | null = { part: 'a', level: 'calme' };
  const policy = rememberResults(() => place, store);
  const end = (outcome?: Outcome) => policy.record({ type: 'round-end', gameId: 'flipper', outcome } as never);
  policy.record({ type: 'round-start', gameId: 'flipper' } as never);
  end();
  end({ result: 'won', message: '' });
  expect(store.of('flipper', 'a', 'calme')).toBeUndefined();
  end({ result: 'lost', message: '', score: 50 });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 50, won: false });
  end({ result: 'won', message: '', score: 40 });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 50, won: true });
  place = null;
  end({ result: 'won', message: '', score: 900 });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 50, won: true });
});
