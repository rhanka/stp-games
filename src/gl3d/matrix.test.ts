import { describe, expect, it } from 'vitest';
import { invert, multiply, orbit, orthographic, perspective, transformPoint } from './matrix';
import type { MutableVec3 } from './types';

const point = (m: Float64Array, x: number, y: number, z: number) => {
  const out: MutableVec3 = [0, 0, 0];
  const w = transformPoint(out, m, x, y, z);
  return { out, w };
};
const expectPoint = (actual: readonly number[], expected: readonly number[]) =>
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 9));

describe('projections', () => {
  it('maps the corners of an orthographic box to the clip cube', () => {
    const m = new Float64Array(16);
    orthographic(m, 8, 4, 1, 11);
    expectPoint(point(m, 4, 2, -1).out, [1, 1, -1]);
    expectPoint(point(m, -4, -2, -11).out, [-1, -1, 1]);
  });

  it('maps the edges of a perspective to the clip cube', () => {
    const m = new Float64Array(16);
    perspective(m, Math.PI / 2, 2, 1, 100);
    expectPoint(point(m, 2, 1, -1).out, [1, 1, -1]);
    expectPoint(point(m, -200, -100, -100).out, [-1, -1, 1]);
    expect(point(m, 0, 0, 5).w).toBeLessThan(0);
  });
});

describe('orbit', () => {
  const eyeSpace = (yaw: number, pitch: number, x: number, y: number, z: number) => {
    const m = new Float64Array(16);
    orbit(m, 1, 2, 3, yaw, pitch, 10);
    return point(m, x, y, z).out;
  };

  it('puts the target straight ahead at the given distance', () => {
    for (const [yaw, pitch] of [[0, 0], [0.7, 0.4], [-2, 1.2], [Math.PI, Math.PI / 2]]) expectPoint(eyeSpace(yaw, pitch, 1, 2, 3), [0, 0, -10]);
  });

  it('is right-handed, with x to the right, y up and forward along -z', () => {
    expectPoint(eyeSpace(0, 0, 2, 2, 3), [1, 0, -10]);
    expectPoint(eyeSpace(0, 0, 1, 3, 3), [0, 1, -10]);
    expectPoint(eyeSpace(0, 0, 1, 2, 2), [0, 0, -11]);
  });

  it('turns the eye to the right with the yaw and up with the pitch', () => {
    // Seen from +x, the -z axis goes to the right.
    expectPoint(eyeSpace(Math.PI / 2, 0, 1, 2, 2), [1, 0, -10]);
    // Seen from the top, the -z axis goes up on the screen.
    expectPoint(eyeSpace(0, Math.PI / 2, 1, 2, 2), [0, 1, -10]);
  });
});

it('inverts a camera and refuses a flat matrix', () => {
  const projection = new Float64Array(16);
  const view = new Float64Array(16);
  const m = new Float64Array(16);
  const inverse = new Float64Array(16);
  const identity = new Float64Array(16);
  perspective(projection, 0.8, 0.7, 0.5, 60);
  orbit(view, 3, -1, 4, 0.6, 0.9, 12);
  multiply(m, projection, view);
  expect(invert(inverse, m)).toBe(true);
  multiply(identity, inverse, m);
  identity.forEach((value, i) => expect(value).toBeCloseTo(i % 5 === 0 ? 1 : 0, 9));
  expect(invert(inverse, new Float64Array(16))).toBe(false);
});
