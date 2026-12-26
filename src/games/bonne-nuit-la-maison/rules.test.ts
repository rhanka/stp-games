import { expect, it } from 'vitest';
import { readBoard } from '../../tiles/rules';
import { awake, rulesOf } from './rules';

const house = rulesOf(readBoard('.../.../...'));

it('changes exactly a cross, even at a sleeping window', () => {
  expect(house.change(4)).toBe(0b010111010);
  expect(house.change(2)).toBe(0b000100110);
  expect(house.change(3)).toBe(0b001011001);
  expect(house.press(0, 0)).toBe(0b000001011);
});

it('stops at masonry and only neighbours can settle a nursery', () => {
  const h = rulesOf(readBoard('*#./Oo./...'));
  expect(h.start).toBe(9);
  for (const i of [-1, 1, 3, 4, 9, 0.5]) expect(h.press(9, i)).toBe(9);
  expect(awake(h.start, 3)).toBe(true);
  expect(h.isDone(h.start)).toBe(false);
  expect(h.isDone(h.press(h.start, 0))).toBe(true);
  expect(h.change(5)).toBe(0b100110100);
});

it('commutes and takes back any touch', () => {
  for (const a of house.switches) for (const b of house.switches) {
    const both = house.press(house.press(37, a), b);
    expect(both).toBe(house.press(house.press(37, b), a));
    expect(house.press(both, a)).toBe(house.press(37, b));
  }
});

it('rejects unknown tiles and addresses beyond the mask', () => {
  for (const text of ['x', '.'.repeat(26)]) expect(() => rulesOf(readBoard(text))).toThrow();
});
