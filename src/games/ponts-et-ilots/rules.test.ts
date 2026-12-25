import { expect, it } from 'vitest';
import { cycle, empty, isolated, read, valid, won } from './rules';

it('cycles from either shore, including excess, without changing the old position', () => {
  const sea = read('1.1');
  const initial = empty(sea);
  expect(cycle(sea, initial, 1, 0)).toEqual([1]);
  expect(initial).toEqual([0]);
  expect(won(sea, [1])).toBe(true);
  expect(cycle(sea, [1], 0, 1)).toEqual([2]);
  expect(won(sea, [2])).toBe(false);
  expect(cycle(sea, [2], 0, 1)).toEqual(initial);
  expect(won(read('33'), [3])).toBe(false);
  expect(won(read('22'), [2])).toBe(true);
});

it('cannot jump an island, go diagonally or return to itself', () => {
  const sea = read('1.1.2/....1');
  for (const b of [0, 2, 3]) expect(cycle(sea, empty(sea), 0, b)).toBe('blocked');
});

it('blocks crossings both ways but allows a shared end', () => {
  const sea = read('.1./2.2/.1.');
  expect(cycle(sea, [2, 0], 0, 3)).toBe('crossing');
  expect(cycle(sea, [0, 1], 1, 2)).toBe('crossing');
  expect(valid(sea, [2, 1])).toBe(false);
  expect(won(read('12/.1'), [1, 1])).toBe(true);
});

it('rejects two closed groups even when every number is right', () => {
  const sea = read('1111');
  expect(isolated(sea, [1, 0, 0])).toEqual([0, 1]);
  expect(won(sea, [1, 0, 1])).toBe(false);
});

it('rejects malformed charts and under-counted positions', () => {
  for (const text of ['', '1', '12/1', '10', '1x', '..']) expect(() => read(text)).toThrow();
  expect(won(read('22'), [1])).toBe(false);
  expect(won(read('131/.../.1.'), [1, 1, 0])).toBe(false);
});
