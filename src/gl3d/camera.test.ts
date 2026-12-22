import { describe, expect, it } from 'vitest';
import { approach, createIsometricCamera, createPerspectiveCamera } from './camera';
import { pickCell, pickGround, project } from './picking';
import type { Camera, MutableVec3 } from './types';

const VIEW = { width: 360, height: 540 };
const AREA = { x: 20, y: 40, width: 320, height: 400 };

const cameras = {
  isometric: createIsometricCamera(VIEW, { area: AREA, show: { width: 8, height: 1, depth: 8 }, target: [1, 0, -2] }),
  perspective: createPerspectiveCamera(VIEW, { area: AREA, distance: 14, yaw: 0.4, pitch: 0.9, target: [1, 0, -2] }),
};

const onScreen = (camera: Camera, x: number, y: number, z: number) => {
  const out: MutableVec3 = [0, 0, 0];
  const visible = project(camera, x, y, z, out);
  return { x: out[0], y: out[1], visible };
};

describe.each(Object.entries(cameras))('%s camera', (_, camera) => {
  it('shows its target in the middle of its area', () => {
    const { x, y, visible } = onScreen(camera, 1, 0, -2);
    expect(visible).toBe(true);
    expect(x).toBeCloseTo(180, 3);
    expect(y).toBeCloseTo(240, 3);
  });

  it('shows higher things higher', () => {
    expect(onScreen(camera, 1, 1, -2).y).toBeLessThan(240);
  });

  it('finds back the ground point drawn at a position, at any height', () => {
    const out: MutableVec3 = [0, 0, 0];
    for (const height of [0, 0.4]) {
      for (const [x, z] of [[1, -2], [-1.5, -3], [3.2, 0.1]]) {
        const shown = onScreen(camera, x, height, z);
        expect(shown.visible).toBe(true);
        expect(pickGround(camera, shown.x, shown.y, out, height)).toBe(true);
        expect(out[0]).toBeCloseTo(x, 4);
        expect(out[1]).toBe(height);
        expect(out[2]).toBeCloseTo(z, 4);
      }
    }
  });

  it('picks every visible cell of a board, and nothing beside it', () => {
    const grid = { columns: 4, rows: 3, cell: 0.8, x: -0.5, z: -3.2, y: 0.2 };
    for (let index = 0; index < 12; index++) {
      const column = index % 4;
      const row = Math.floor(index / 4);
      for (const [dx, dz] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.95]]) {
        const { x, y } = onScreen(camera, grid.x + (column + dx) * 0.8, 0.2, grid.z + (row + dz) * 0.8);
        expect(pickCell(camera, x, y, grid)).toBe(index);
      }
    }
    for (const [x, z] of [[-0.6, -2], [2.8, -2], [1, -3.3], [1, -0.7]]) {
      const shown = onScreen(camera, x, 0.2, z);
      expect(pickCell(camera, shown.x, shown.y, grid)).toBe(-1);
    }
  });

  it('picks nothing outside its area', () => {
    const out: MutableVec3 = [7, 7, 7];
    expect(pickGround(camera, 10, 240, out)).toBe(false);
    expect(pickGround(camera, 180, 500, out)).toBe(false);
    expect(out).toEqual([7, 7, 7]);
  });
});

it('centres a grid on the origin by default', () => {
  const camera = createIsometricCamera(VIEW, { show: { width: 4, height: 0, depth: 4 }, yaw: 0 });
  const { x, y } = onScreen(camera, -0.5, 0, 1.5);
  expect(pickCell(camera, x, y, { columns: 4, rows: 4 })).toBe(3 * 4 + 1);
});

it('picks nothing above the horizon', () => {
  const camera = createPerspectiveCamera(VIEW, { distance: 5, pitch: 0.1, fov: 1 });
  const out: MutableVec3 = [0, 0, 0];
  expect(pickGround(camera, 180, 10, out)).toBe(false);
  expect(pickGround(camera, 180, 530, out)).toBe(true);
});

it('does not see a point behind the eye', () => {
  expect(onScreen(createPerspectiveCamera(VIEW, { distance: 5, pitch: 0 }), 0, 0, 8).visible).toBe(false);
});

it.each([0, Math.PI / 4, 1.2, Math.PI])('keeps the whole box in the isometric view, turned by %f', (yaw) => {
  const show = { width: 8, height: 1.5, depth: 6 };
  const camera = createIsometricCamera(VIEW, { show });
  camera.turnTo(yaw, 0.8);
  let reach = 0;
  for (const x of [-4, 4]) {
    for (const y of [-0.75, 0.75]) {
      for (const z of [-3, 3]) {
        const shown = onScreen(camera, x * 0.999, y * 0.999, z * 0.999);
        expect(shown.visible).toBe(true);
        reach = Math.max(reach, Math.abs(shown.x - 180) / 180, Math.abs(shown.y - 270) / 270);
      }
    }
  }
  expect(reach).toBeGreaterThan(0.99); // and no larger than needed
});

it('follows a target at the same speed for any step, and never passes it', () => {
  const fine = createPerspectiveCamera(VIEW, { distance: 5 });
  const coarse = createPerspectiveCamera(VIEW, { distance: 5 });
  for (let i = 0; i < 60; i++) fine.follow(3, 1, -9, 1 / 120);
  for (let i = 0; i < 15; i++) coarse.follow(3, 1, -9, 1 / 30);
  fine.target.forEach((value, i) => expect(value).toBeCloseTo(coarse.target[i], 9));
  expect(fine.target[2]).toBeGreaterThan(-9);
  expect(fine.target[2]).toBeLessThan(-8.5);
  expect(approach(2, 5, 6, 0)).toBe(2);
});
