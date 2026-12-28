import { describe, expect, it } from 'vitest';
import type { Point } from './grid';
import { area, distance, segmentDistance } from './plan';
import { clip, gutterStrip, polygonRoof, rectangle, surface } from './surface';

describe('tiled street surfaces', () => {
  it('unions overlapping arms and keeps kerbs off the crossing', () => {
    const across = rectangle([0, 5], [10, 5], 1);
    const down = rectangle([5, 0], [5, 10], 1);
    let asphalt = 0, curbs = 0;
    surface([[[across], [down]]], [0, 0, 10, 10], ([road]) => road ? 1 : 0,
      (_, ...face) => { asphalt += area(face); },
      (a, b) => { curbs += distance(a, b); });
    expect(asphalt).toBeCloseTo(36);
    expect(curbs).toBeCloseTo(32);
  });

  it('cuts diagonal crossings in two without losing painted area', () => {
    const paint = rectangle([1, 1], [9, 9], 0.5);
    const a = clip(paint, [0, 0, 5, 10]);
    const b = clip(paint, [5, 0, 10, 10]);
    expect(area(a) + area(b)).toBeCloseTo(area(paint), 8);
    expect(a.filter(([x]) => x === 5).sort()).toEqual(b.filter(([x]) => x === 5).sort());
  });

  it('leaves a courtyard open even for a concave block', () => {
    const outside: Point[] = [[0, 0], [8, 0], [8, 8], [4, 8], [4, 10], [0, 10]];
    const inside: Point[] = [[1, 1], [1, 5], [3, 5], [3, 1]];
    let roof = 0;
    polygonRoof([outside, inside], (...face) => { roof += area(face); });
    expect(roof).toBeCloseTo(64);
  });
});

it('offsets a gutter by the kerb normal and clips its ends to the asphalt', () => {
  const a: Point = [1, 1], b: Point = [1.1, 5];
  const asphalt: Point[] = [a, b, [2, 5], [3, 1]];
  const gutter = gutterStrip(a, b, -1, asphalt);
  expect(Math.max(...gutter.map((p) => segmentDistance(p, a, b)))).toBeCloseTo(0.24, 4);
  expect(Math.abs(area(gutter))).toBeLessThan(1);
});
