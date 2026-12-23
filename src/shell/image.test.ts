import { expect, it } from 'vitest';
import { createImageStore, en, fr, keyOf } from './image';

const storageOf = (text: string | null) => {
  const kept = new Map(text === null ? [] : [[keyOf('a'), text]]);
  return { kept, storage: () => ({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) }) as unknown as Storage };
};

it('keeps the pictures that the player has chosen, for this game and no other', () => {
  const { kept, storage } = storageOf(null);
  const store = createImageStore('a', storage);
  expect(store.choice.value).toBe('auto');
  store.choose('fluide');
  expect(store.choice.value).toBe('fluide');
  expect(kept.get('stp-games.image.a')).toBe('fluide');
  expect(createImageStore('a', storage).choice.value).toBe('fluide');
  expect(createImageStore('b', storage).choice.value).toBe('auto');
});

it('lets the device decide when nothing can be read or stored', () => {
  expect(createImageStore('a', storageOf('something else').storage).choice.value).toBe('auto');
  const store = createImageStore('a', () => {
    throw new Error('refused');
  });
  store.choose('belle');
  expect(store.choice.value).toBe('belle');
});

it('has the same texts in both languages', () => {
  expect(Object.keys(en)).toEqual(Object.keys(fr));
});
