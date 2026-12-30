import { describe, expect, it } from 'vitest';
import { Mason } from '../mason';
import { cellsOf, joinModels } from './model';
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

it('does not emit vertical curbs when a neighbouring road misses the tile', () => {
  const ring = rectangle([2, -10], [2, -5], 1);
  const curbs: Point[][] = [];
  surface([[[ring]]], [0, 0, 10, 10], ([road]) => road ? 1 : 0, () => {}, (a, b) => curbs.push([a, b]));
  expect(curbs).toEqual([]);
});

it('copies just the visible view of packed model vertices', () => {
  const mason = new Mason();
  mason.face([1, 1, 1], [0, 1, 0], [10, 0, 20], [11, 0, 21], [11, 0, 20]);
  const model = mason.model();
  const bytes = new Uint8Array(model.vertices.byteLength + 16);
  bytes.set(new Uint8Array(model.vertices.buffer), 8);
  const view = { vertices: new Float32Array(bytes.buffer, 8, model.vertices.length), indices: model.indices };
  const copied = joinModels([view]);
  expect(new Uint8Array(copied.vertices.buffer)).toEqual(new Uint8Array(model.vertices.buffer));
  expect(cellsOf(view)[0].model.vertices[0]).toBe(10);
});
