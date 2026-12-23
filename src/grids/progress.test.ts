import { expect, it } from 'vitest';
import { createProgress } from './progress';

const storageWith = (text: string | null) => {
  const kept = new Map(text === null ? [] : [['stp-games.x', text]]);
  return { kept, store: () => ({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }) as unknown as Storage };
};

it('keeps what is done from one opening to the next', () => {
  const { store } = storageWith(null);
  createProgress('x', store, () => 0).finish('facile', 2, true);
  expect(createProgress('x', store, () => 0).mark('facile', 2)).toBe(2);
});

it('leaves the data of a later version as they are, and still counts for the round', () => {
  const later = JSON.stringify({ version: 2, path: 'something else' });
  const { kept, store } = storageWith(later);
  const progress = createProgress('x', store, () => 0);
  progress.finish('facile', 0, true);
  expect(progress.mark('facile', 0)).toBe(2);
  expect(kept.get('stp-games.x')).toBe(later);
});

it('starts again from damaged data', () => {
  const { store } = storageWith('{');
  const progress = createProgress('x', store, () => 0);
  progress.finish('facile', 0, false);
  expect(createProgress('x', store, () => 0).mark('facile', 0)).toBe(1);
});
