import { expect, it } from 'vitest';
import { isDone, pairs, problem, read } from './rules';

const p = read('ht../..../..../..th:1001:1001');
const blank = () => Array<number>(16).fill(-1);
it('accepts bare ground without notes and ignores the reference answer', () => {
  const values = blank();
  values[0] = values[15] = 1;
  expect(isDone({ ...p, solution: [] }, values)).toBe(true);
  values[0] = -1;
  expect(isDone(p, values)).toBe(false);
  values[2] = 1;
  expect(problem(p, values)?.kind).toBe('full');
  expect(isDone(p, values)).toBe(false);
});

it('distinguishes the four sides from every corner and never wraps a row', () => {
  expect(p.sides[5]).toEqual([1, 4, 6, 9]);
  expect(p.near[3]).not.toContain(4);
  for (const other of [0, 1, 2, 4, 6, 8, 9, 10]) {
    const values = blank();
    values[5] = values[other] = 1;
    expect(problem(p, values)?.kind).toBe('touch');
  }
  for (const at of [4, 6, 9, 11, 1]) {
    const values = blank();
    values[at] = 1;
    expect(problem(p, values)?.kind).toBe('isolated');
  }
});

it('detects too many notes and a tree with no space', () => {
  const values = blank();
  values[0] = values[2] = values[3] = 0;
  expect(problem(p, values)?.kind).toBe('short');
  values[3] = -1;
  values[5] = 0;
  expect(problem(p, values)?.kind).toBe('blocked');
});

it('rejects two huts sharing one tree even when all totals and local neighbours fit', () => {
  const crowded = read('hth../...../...../....t/...th:20001:10101');
  expect(problem(crowded, crowded.solution)?.kind).toBe('pairs');
  expect(isDone(crowded, crowded.solution)).toBe(false);
});

it('can reassign the first hut to let a second one fit', () => {
  const chain = read('hth/t../...:200:101');
  expect(pairs(chain, chain.solution)?.get(1)).toBe(2);
  expect(isDone(chain, chain.solution)).toBe(true);
});

it('checks the original clues before turning the clearing', () => {
  expect(read('ht/..:10:10', 1).clues).toEqual([1, 0, 0, 1]);
  for (let way = 0; way < 8; way++)
    expect(() => read('ht/..:10:01', way)).toThrow();
});
