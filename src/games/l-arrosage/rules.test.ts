import { expect, it } from 'vitest';
import { read, turn, won } from './rules';

it('turns clay only, leaving the old state intact', () => {
  const g = read('3x2:Oio/...:103:0,0');
  for (const at of [-1, 0, 3, 6]) expect(turn(g, g.initial, at)).toBeNull();
  expect(won(g, g.initial)).toBe(false);
  const next = turn(g, g.initial, 1)!;
  expect(won(g, next)).toBe(true);
  expect(turn(g, next, 1, -1)).toEqual(g.initial);
  expect(g.initial[1]).toBe(5);
  expect(turn(g, g.initial, 2, -1)?.[2]).toBe(4);
});

it('requires water everywhere and no leaks, including at the edge', () => {
  const g = read('3x2:Oio/...:103:0,0');
  expect(won(g, [3, 10, 8, 0, 0, 0])).toBe(false);
  expect(won(g, [2, 8, 0, 2, 8, 0])).toBe(false);
  expect(won({ ...g, columns: 2 }, [7, 12, 3, 9])).toBe(false);
});

it('refuses gaps between islands, loops, missing turns and movable springs', () => {
  for (const text of ['3x1:O.o:13:0,0', '2x2:Tl/ll:1213:0,0', '2x1:Oo:1:0,0', '2x1:oo:13:0,0']) expect(() => read(text)).toThrow();
});
