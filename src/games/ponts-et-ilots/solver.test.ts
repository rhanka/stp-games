import { expect, it } from 'vitest';
import first from './levels';
import doubles from './parts/doubles';
import straits from './parts/straits';
import bay from './parts/bay';
import { cycle, empty, read, won } from './rules';
import { solutions, solve } from './solver';

const levels = [...first, ...doubles, ...straits, ...bay];
it('distinguishes impossible, unique and ambiguous charts', () => {
  expect(solutions(read('12'))).toBe(0);
  expect(solutions(read('1111'))).toBe(0);
  expect(solutions(read('33/33'))).toBe(2);
  expect(solve(read('33/33')).done).toBe(false);
  for (const text of ['131/.../.1.', '4.62/..../3.3.', '..1../2...1/..4.2/3.3..']) {
    expect(solutions(read(text))).toBe(1);
    expect(solve(read(text)).done).toBe(true);
  }
});

it('proves the ladder in order and can follow one positive deduction at a time', () => {
  expect(new Set(levels).size).toBeGreaterThanOrEqual(60);
  let previous = 0;
  for (const text of levels) {
    const map = read(text);
    const proof = solve(map);
    expect(proof.done, text).toBe(true);
    expect(solutions(map), text).toBe(1);
    const order = proof.rank * 10000 + proof.steps.length * 100 + map.islands.length;
    expect(order).toBeGreaterThanOrEqual(previous);
    previous = order;
    let values = empty(map);
    for (let k = 0; k < 2 * map.edges.length && !won(map, values); k++) {
      const step = solve(map, values).steps.find(s => s.low > values[s.edge])!;
      expect(step.why.length).toBeGreaterThan(0);
      const { a, b } = map.edges[step.edge];
      const next = cycle(map, values, a, b);
      if (typeof next === 'string') throw Error(next);
      values = next;
    }
    expect(won(map, values)).toBe(true);
  }
});
