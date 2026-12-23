import { expect, it } from 'vitest';
import { createImageStore, en, fr, STORAGE_KEY } from './image';

const storageOf = (text: string | null) => {
  const kept = new Map(text === null ? [] : [[STORAGE_KEY, text]]);
  return { kept, storage: () => ({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) }) as unknown as Storage };
};

it('keeps the pictures that the player has chosen', () => {
  const { kept, storage } = storageOf(null);
  const store = createImageStore(storage);
  expect(store.choice.value).toBe('auto');
  store.choose('fluide');
  expect(store.choice.value).toBe('fluide');
  expect(kept.get(STORAGE_KEY)).toBe('fluide');
  expect(createImageStore(storage).choice.value).toBe('fluide');
});

it('lets the device decide when nothing can be read or stored', () => {
  expect(createImageStore(storageOf('something else').storage).choice.value).toBe('auto');
  const store = createImageStore(() => {
    throw new Error('refused');
  });
  store.choose('belle');
  expect(store.choice.value).toBe('belle');
});

it('has the same texts in both languages', () => {
  expect(Object.keys(en)).toEqual(Object.keys(fr));
});
