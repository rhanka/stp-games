import { expect, it } from 'vitest';
import { turn } from './rules';
import { quarter, span, Water } from './water';

it('fills successive tiles and blooms at arrival, or at once with less motion', () => {
  const w = new Water('4x1:Oiio:1013:0,0');
  w.connect(turn(w.puzzle, [...w.values], 1)!, 1);
  expect(w.pose(3, true).open).toBe(1);
  w.advance(span, false, () => {});
  expect(w.pose(1, false).fill).toBeCloseTo(1);
  expect(w.pose(3, false).open).toBe(0);
  w.connect(turn(w.puzzle, [...w.values], 2)!, 2);
  w.advance(1, false, () => {});
  expect(w.pose(3, false).open).toBe(0);
});

it('accumulates all three turns even before a frame is drawn', () => {
  const w = new Water('2x1:Oo:10:0,0');
  for (let i = 0; i < 3; i++) w.connect(turn(w.puzzle, [...w.values], 1)!, 1);
  expect(w.values[1]).toBe(8);
  expect(w.angle[1]).toBeCloseTo(-3 * quarter);
  while (w.angle[1]) {
    const last = w.angle[1];
    w.advance(1 / 60, false, () => {});
    expect(w.angle[1]).toBeGreaterThan(last);
  }
});
