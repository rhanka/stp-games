import { expect, it } from 'vitest';
import { rotate } from '../../lines/flow';
import { read, turn, won } from './rules';

it('turns clay only, leaving the old state intact', () => {
  const g = read('3x2:Oio/...:103:0,0');
  for (const at of [-1, 0, 3, 6]) expect(turn(g, g.initial, at)).toBeNull();
  expect(won(g, g.initial)).toBe(false);
  const next = turn(g, g.initial, 1)!;
  expect(won(g, next)).toBe(true);
  expect(won(g, [2, rotate(10, 2), 8, 0, 0, 0])).toBe(true);
  expect(turn(g, next, 1, -1)).toEqual(g.initial);
  expect(g.initial[1]).toBe(5);
  expect(turn(g, g.initial, 2, -1)?.[2]).toBe(4);
});

it('requires water everywhere and no leaks, including at the edge', () => {
  const g = read('3x2:Oio/...:103:0,0');
  expect(won(g, [3, 10, 8, 0, 0, 0])).toBe(false);
  expect(won(g, [2, 8, 0, 2, 8, 0])).toBe(false);
  const square = read('2x2:OL/ol:1203:0,0');
  expect(won(square, [6, 12, 3, 9])).toBe(false);
  expect(won(square, [2, 8, 2, 8])).toBe(false);
  for (const leak of [1, 4, 8]) expect(won(g, [2 | leak, 10, 8, 0, 0, 0])).toBe(false);
  expect(won(g, [2, 10, 10, 0, 0, 0])).toBe(false);
  const hole = read('3x3:Lio/i.i/lio:10000213:0,0');
  expect(won(hole, [6, 14, 12, 5, 0, 5, 3, 10, 9])).toBe(false);
});

it('refuses gaps between islands, loops, missing turns and movable springs', () => {
  for (const text of ['2x2:oL/ol:2000:0,0.5', '3x1:O.o:13:0,0', '2x2:Tl/ll:1213:0,0', '2x1:Oo:1:0,0', '2x1:oo:13:0,0']) expect(() => read(text)).toThrow();
});

it('keeps a cross and a stone away from the spring still', () => {
  const g = read('3x3:.O./oxo/.o.:21030:1,0');
  expect(turn(g, g.initial, 4)).toBeNull();
  const stones = read('3x1:OIo:113:0,0');
  expect(turn(stones, stones.initial, 1)).toBeNull();
});
