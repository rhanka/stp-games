import { expect, it } from 'vitest';
import { createViewStore, parseViews, STORAGE_KEY } from './viewStore';

function createStorage() {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  } as Storage;
  return { entries, storage };
}

it('keeps the view of each game from one visit to the next, and gives none to a game never changed', () => {
  const { entries, storage } = createStorage();
  const first = createViewStore(() => storage);
  expect(first.of('echecs')).toEqual({});
  first.choose('echecs', '2d');
  createViewStore(() => storage).choose('dames', '3d'); // another tab
  first.choose('echecs', '3d');
  first.choose('echecs', '2d');
  const next = createViewStore(() => storage);
  expect([next.of('echecs'), next.of('dames'), next.of('serpent')]).toEqual([{ vue: '2d' }, { vue: '3d' }, {}]);
  expect([...entries.keys()]).toEqual([STORAGE_KEY]);
});

it('lasts for the visit when the storage cannot be reached, or refuses to write', () => {
  const full = { ...createStorage().storage, setItem: () => { throw new Error('full'); } } as Storage;
  for (const storage of [() => { throw new Error('denied'); }, () => full]) {
    const views = createViewStore(storage);
    views.choose('echecs', '2d');
    expect(views.of('echecs')).toEqual({ vue: '2d' });
  }
});

it('ignores a damaged entry', () => {
  for (const text of [null, '', '{', '[]', '3', '{"version":2,"views":{"a":"2d"}}', '{"version":1}', '{"version":1,"views":null}']) {
    expect(parseViews(text)).toEqual({});
  }
  expect(parseViews('{"version":1,"views":{"a":"2d","b":4}}')).toEqual({ a: '2d' });
});

it('keeps opted-in options beside existing view preferences', () => {
  const { entries, storage } = createStorage();
  entries.set(STORAGE_KEY, '{"version":1,"views":{"display":"2d"}}');
  createViewStore(() => storage).choose('display', 'off', 'assist');
  const next = createViewStore(() => storage);
  expect(next.of('display', ['assist'])).toEqual({ vue: '2d', assist: 'off' });
  expect(next.of('display')).toEqual({ vue: '2d' });
  expect(next.of('another-display', ['assist'])).toEqual({});
  expect([...entries.keys()]).toEqual([STORAGE_KEY]);
});
