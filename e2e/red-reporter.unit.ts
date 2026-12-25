import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ids, LONG_ROUNDS } from './catalogue';
import { gameIn, plannedFor } from './red-reporter';

test('a failed test names its game, whatever its view', () => {
  for (const id of ids) {
    expect(gameIn(['phone', id])).toBe(id);
    expect(gameIn(['ergonomics report', `${id} in 3D`])).toBe(id);
  }
  expect(gameIn(['the catalogue lists every game'])).toBeNull();
  expect(gameIn(['a round of paires is kept'])).toBeNull();
});

test('a round has the time that its game says, and the other tests have none', () => {
  expect(plannedFor(['', 'games', 'games.spec.ts', 'full round', 'moulin'])).toBe(LONG_ROUNDS.moulin);
  expect(plannedFor(['', 'games', 'games.spec.ts', 'full round', 'cube'])).toBe(20);
  expect(plannedFor(['', 'games', 'games.spec.ts', 'phone', 'moulin'])).toBeNull();
  // The names of the tests of games.spec.ts: one that changes would never be compared again.
  const spec = readFileSync(join(import.meta.dirname, 'games.spec.ts'), 'utf8');
  for (const name of ['full round', 'a still picture reaches the screen', 'every step shows as much as the most beautiful one']) expect(spec).toContain(`describe('${name}'`);
  expect(plannedFor(['', 'games', 'games.spec.ts', 'every step shows as much as the most beautiful one', 'labyrinthe'])).toBeGreaterThan(20);
});
