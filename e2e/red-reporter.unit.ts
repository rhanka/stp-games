import { expect, test } from 'vitest';
import { ids } from './catalogue';
import { gameIn } from './red-reporter';

test('a failed test names its game, whatever its view', () => {
  for (const id of ids) {
    expect(gameIn(['phone', id])).toBe(id);
    expect(gameIn(['ergonomics report', `${id} in 3D`])).toBe(id);
  }
  expect(gameIn(['the catalogue lists every game'])).toBeNull();
  expect(gameIn(['a round of paires is kept'])).toBeNull();
});
