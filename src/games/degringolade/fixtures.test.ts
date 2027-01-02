import { expect, it } from 'vitest';
import type { Sight } from '../../cities/city';
import type { Renderer3D } from '../../gl3d/types';
import { fixtures } from './detail/fixtures';
import type { Point } from './parts/streets/layout';

function row(points: Point[], kind: number) {
  const draw = fixtures()(points.map(at => ({ at, kind, angle: 0, height: 0 })), () => [0, 0]);
  return (x: number, z: number) => {
    const seen: string[] = [];
    let at: number, triangles = 0;
    const renderer = {
      level: 'low', push() {}, rotateY() {}, pop() {},
      translate(x: number) { at = x; },
      still(name, bake) {
        seen.push(at + '/' + name);
        triangles += bake([]).indices.length / 3;
      },
    } satisfies Partial<Renderer3D>;
    const eye: Sight = { x, z, lookX: 0, lookZ: 1, wide: 1 };
    draw(renderer as Renderer3D, eye);
    expect(triangles).toBeLessThanOrEqual(730);
    return seen.sort();
  };
}

it.each([19, 24, 25, 26, 34, 35])('keeps fixture %i in its current detail near 32 metres in both directions', kind => {
  const draw = row([[0, 32]], kind);
  const close = draw(0, 5);
  expect(close).toHaveLength(1);
  expect(draw(0, -.2)).toEqual(close);
  const far = draw(0, -5);
  expect(far).toHaveLength(1);
  expect(far).not.toEqual(close);
  expect(draw(0, .2)).toEqual(far);
  expect(draw(0, 5)).toEqual(close);
});

it('favours the same parked cars across the last triangle slot until another row is clearly closer', () => {
  const draw = row(Array.from({ length: 14 }, (_, i) => [i % 2 ? 6 + i / 100 : -6 - i / 100, 18]), 25);
  const left = draw(-2, 0);
  expect(left.length).toBeGreaterThan(0);
  expect(left.length).toBeLessThan(7);
  expect(draw(.02, 0)).toEqual(left);
  expect(draw(-.02, 0)).toEqual(left);
  expect(draw(6, 0)).not.toEqual(left);
});
