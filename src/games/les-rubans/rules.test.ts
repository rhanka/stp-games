import { expect, it } from 'vitest';
import five from './parts/5';
import six from './parts/6';
import seven from './parts/7';
import eight from './parts/8';
import nine from './parts/9';
import { count, hint, lay, neighbours, read, start, valid, won } from './rules';
import { solve } from './solve';

it('distinguishes different edge sets on the same coloured squares and refuses orphan loops', () => {
  expect(solve(read(3, '0022')).count).toBe(2);
  expect(solve(read(3, '0001')).count).toBe(0);
  expect(solve({ side: 2, pairs: [] }).count).toBe(0);
  expect(solve(read(2, '00110110')).count).toBe(0);
});

it('keeps 90 distinct grids with one complete answer each, in order of search effort', () => {
  let naive = 0;
  [five, six, seven, eight, nine].forEach((levels, index) => {
    expect(new Set(levels).size).toBe(18);
    let previous = 0;
    for (const code of levels) {
      const grid = read(index + 5, code);
      const { answer, branches, complete, count } = solve(grid);
      expect([complete, count, won(grid, answer)], code).toEqual([true, 1, true]);
      expect(branches).toBeGreaterThanOrEqual(previous);
      previous = branches;
      const taken = new Set(grid.pairs.flat());
      let first = true;
      for (const path of answer) for (let j = 1; j < path.length; j++) {
        const next = neighbours(grid.side, path[j - 1]).find(at => !taken.has(at) || at === path.at(-1));
        if (next !== path[j]) first = false;
        taken.add(path[j]);
      }
      if (first) naive++;
      let paths = answer.map((): number[] => []);
      // Any remaining ribbon is a useful next gesture. Only the last one is forced.
      const choices = [];
      while (!won(grid, paths)) {
        choices.push(paths.filter(path => !path.length).length);
        const step = hint(paths, answer)!;
        expect(step.i).toBe(choices.length - 1);
        paths = paths.map((path, i) => step.i === i ? [...step.line] : path);
      }
      expect(choices.reduce((a, b) => a + b) / choices.length).toBeGreaterThan(2);
      expect(choices.filter(n => n === 1).length / choices.length).toBeLessThan(0.5);
    }
  });
  expect(naive).toBeLessThanOrEqual(30);
});

it('requires both coverage and joins, with no diagonals, wrap, repeated square or foreign spool', () => {
  const grid = read(3, '00022022');
  expect(won(grid, [[0, 1, 2], [6, 7, 8]])).toBe(false);
  expect(won(grid, [[0, 1, 2], [6, 3, 4, 5, 8, 7]])).toBe(false);
  for (const path of [[0, 4], [0, 3, 2], [0, 1, 0], [0, 3, 6], [1], [0, 1, 2, 5]]) {
    expect(valid(grid, [path, []])).toBe(false);
  }
  expect(valid(grid, [[0, 3, 4], [6, 7, 4]])).toBe(false);
});

it('cuts at the first intersection, restores a retracted cut and checks hints in either direction', () => {
  const grid = read(3, '00022022');
  const before = [[0, 3, 4, 5, 2], [6, 7, 8]];
  expect(hint(before, before)).toBeNull();
  expect(start(grid, before, 4)?.path).toEqual([0, 3, 4]);
  expect(start(grid, before, 2)?.path).toEqual([2]);
  const cut = lay(before, 1, [6, 7, 4]);
  expect(cut[0]).toEqual([0, 3]);
  expect(count(grid, cut)).toEqual({ done: 0, free: 2 });
  expect(lay(before, 1, [6, 7])[0]).toEqual(before[0]);
  expect(hint(cut, before)).toMatchObject({ i: 1, wrong: true });
  expect(hint([[2, 5], []], before)).toEqual({ i: 0, line: [2, 5, 4, 3, 0], wrong: false });
});

it('counts joined spools once and accepts either direction of a full valid path', () => {
  const grid = read(3, '0022');
  const line = [0, 1, 2, 5, 4, 3, 6, 7, 8];
  expect(count(grid, [line])).toEqual({ done: 1, free: 0 });
  expect(won(grid, [[...line].reverse()])).toBe(true);
  const jumped = [[0, 2, 1, 5, 4, 3, 6, 7, 8]];
  expect(count(grid, jumped)).toEqual({ done: 1, free: 0 });
  expect(won(grid, jumped)).toBe(false);
  expect(valid(grid, [])).toBe(false);
  expect(valid(grid, [[], []])).toBe(false);
  expect(valid(read(3, '00022022'), [[6, 7], []])).toBe(false);
  expect(start(grid, [[]], 4)).toBeNull();
});
