import { expect, it } from 'vitest';
import { cleanOpinionText, createDraftStore, MAX_OPINION_TEXT, OPINIONS_STORAGE_KEY } from './draft';

function createStorage(initial?: string) {
  const entries = new Map<string, string>(initial === undefined ? [] : [[OPINIONS_STORAGE_KEY, initial]]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  } as Storage;
  return { entries, storage };
}

it('stores drafts and boolean adult flag under one version 1 key', () => {
  const { entries, storage } = createStorage();
  const store = createDraftStore(() => storage);
  store.setAdult(true);
  store.setDraft('serpent', { stars: 4, text: 'Ligne 1\nLigne 2' });
  store.setReturning('serpent');

  expect([...entries.keys()]).toEqual([OPINIONS_STORAGE_KEY]);
  const parsed = JSON.parse(entries.get(OPINIONS_STORAGE_KEY)!);
  expect(parsed).toEqual({
    version: 1,
    adult: true,
    returning: 'serpent',
    drafts: { serpent: { stars: 4, text: 'Ligne 1\nLigne 2' } },
  });
  expect(JSON.stringify(parsed)).not.toContain('birth');

  const reloaded = createDraftStore(() => storage);
  expect(reloaded.isAdult()).toBe(true);
  expect(reloaded.getDraft('serpent')).toEqual({ stars: 4, text: 'Ligne 1\nLigne 2' });
  expect(reloaded.getReturning()).toBe('serpent');

  reloaded.resetAfterErase();
  expect(reloaded.isAdult()).toBe(false);
  expect(reloaded.getDraft('serpent')).toBeUndefined();
  expect(reloaded.getReturning()).toBeNull();
});

it.each(['', '{', 'null', '3', '[]', '{}', '{"version":1,"adult":"yes","drafts":123}'])(
  'treats damaged entry %j as empty and recovers on next write',
  (raw) => {
    const { storage } = createStorage(raw);
    const store = createDraftStore(() => storage);
    expect(store.isAdult()).toBe(false);
    expect(store.getDraft('a')).toBeUndefined();
    store.setDraft('a', { stars: 3, text: 'ok' });
    expect(createDraftStore(() => storage).getDraft('a')).toEqual({ stars: 3, text: 'ok' });
  },
);

it('drops unknown fields such as a stray birthYear and keeps sound drafts', () => {
  const raw = JSON.stringify({
    version: 1,
    adult: true,
    birthYear: 1990,
    drafts: {
      good: { stars: 5, text: 'Bien', birthYear: 1990 },
      bad: { stars: 9, text: 'Non' },
      'bad id!': { stars: 2, text: 'Non' },
    },
  });
  const { entries, storage } = createStorage(raw);
  const store = createDraftStore(() => storage);
  expect(store.getDraft('good')).toEqual({ stars: 5, text: 'Bien' });
  expect(store.getDraft('bad')).toBeUndefined();
  store.setAdult(true);
  expect(entries.get(OPINIONS_STORAGE_KEY)).not.toContain('birthYear');
  expect(entries.get(OPINIONS_STORAGE_KEY)).not.toContain('1990');
});

it('never overwrites an entry written by a later version', () => {
  const later = '{"version":2,"future":["precious"]}';
  const { entries, storage } = createStorage(later);
  const store = createDraftStore(() => storage);
  store.setAdult(true);
  store.setDraft('a', { stars: 4, text: 'En mémoire' });
  expect(store.isAdult()).toBe(true);
  expect(store.getDraft('a')).toEqual({ stars: 4, text: 'En mémoire' });
  expect(store.kept.value).toBe(false);
  expect(entries.get(OPINIONS_STORAGE_KEY)).toBe(later);
});

it('lasts for the visit when storage is refused, full, or forgets', () => {
  const { storage } = createStorage();
  const broken: (() => Storage)[] = [
    () => { throw new Error('denied'); },
    () => ({ ...storage, setItem: () => { throw new Error('full'); } }),
    () => ({ ...storage, setItem: () => {} }),
  ];
  for (const access of broken) {
    const store = createDraftStore(access);
    store.setAdult(true);
    store.setDraft('a', { stars: 2, text: 'Brouillon' });
    expect(store.kept.value).toBe(false);
    expect(store.isAdult()).toBe(true);
    expect(store.getDraft('a')).toEqual({ stars: 2, text: 'Brouillon' });
  }
});

it('caps text at 500 code units without splitting an emoji surrogate pair', () => {
  expect(cleanOpinionText('x'.repeat(MAX_OPINION_TEXT + 5))).toHaveLength(500);
  expect(cleanOpinionText(`${'x'.repeat(499)}😀`)).toBe('x'.repeat(499));
  expect(cleanOpinionText(`${'x'.repeat(498)}😀`)).toHaveLength(500);
  expect(cleanOpinionText(' \r\n un\r\ndeux \n')).toBe('un\ndeux');
});
