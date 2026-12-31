import { expect, it } from 'vitest';
import { createViewStore, parseViews, STORAGE_KEY } from './viewStore';
import { createViewStore as oldViewStore } from './testing/viewStore.v195';

function createStorage() {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  } as Storage;
  return { entries, storage };
}

it('preserves the racing assist preference when 0.2.195 reads and rewrites the views', () => {
  const { entries, storage } = createStorage();
  const game = 'quai-sillage';
  const current = createViewStore(() => storage);
  current.choose(game, 'sans', 'aide');
  current.choose(game, '3d');
  current.choose('another-display', '2d');

  const previous = oldViewStore(() => storage);
  expect(previous.of(game)).toEqual({ vue: '3d' });
  expect(previous.of('another-display')).toEqual({ vue: '2d' });
  previous.choose(game, '2d');
  previous.choose('another-display', '3d');

  expect(JSON.parse(entries.get(STORAGE_KEY)!).views).toEqual({
    'quai-sillage/aide': 'sans', 'quai-sillage': '2d', 'another-display': '3d',
  });
  const reopened = createViewStore(() => storage);
  expect(reopened.of(game, ['aide'])).toEqual({ vue: '2d', aide: 'sans' });
  expect(reopened.of('another-display')).toEqual({ vue: '3d' });
});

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
