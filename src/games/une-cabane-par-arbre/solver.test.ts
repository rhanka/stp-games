import { expect, it } from 'vitest';
import { LEVELS } from '../../grids/logic';
import { solutions } from './count';
import { PATH } from './levels';
import { read } from './rules';
import { proof } from './solver';

it('proves every clearing by deduction and independently counts hut sets', () => {
  for (const [level, name] of LEVELS.entries()) {
    let last = 0;
    expect(PATH[name]).toHaveLength(24);
    for (const text of PATH[name]) {
      const p = read(text);
      const result = proof(p);
      expect(result, text).toMatchObject({ done: true, level });
      expect(result.steps).toBeGreaterThanOrEqual(last);
      last = result.steps;
      expect(solutions(p), text).toBe(1);
    }
  }
});

it('refuses a guess between opposite corners', () => {
  const p = read('h../t.t/..h:101:101');
  expect(solutions(p)).toBe(2);
  expect(proof(p).done).toBe(false);
});
