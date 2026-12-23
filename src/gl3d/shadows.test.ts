import { expect, it } from 'vitest';
import { testTheme } from '../core/testing';
import { createIsometricCamera, createPerspectiveCamera } from './camera';
import { Scene } from './scene';
import { createFit, emptyBox, findStage, fitMaps, SHADOW_SIZE } from './shadows';
import type { Camera, Renderer3D, Vec3 } from './types';

const VIEW = { width: 360, height: 480 };
const LIGHT: Vec3 = [-0.5, 0.78, -0.38];
const board = createIsometricCamera(VIEW, { show: { width: 8, height: 1, depth: 8 } });

function stageOf(camera: Camera, draw: (r3: Renderer3D) => void) {
  const scene = new Scene({ view: VIEW, theme: testTheme, reducedMotion: false });
  scene.begin(camera);
  draw(scene);
  const stage = emptyBox();
  const found = findStage(stage, scene.batches.filter(({ shape, translucent }) => !translucent && shape !== 'shadow'), camera);
  return { found, stage };
}
/** Place of a point in the shadow map: x, y and depth, from 0 to 1. */
const inMap = ({ axes, shadowFrom, shadowScale }: ReturnType<typeof createFit>, [x, y, z]: Vec3) => {
  const at = [0, 1, 2].map((row) => axes[row] * x + axes[row + 3] * y + axes[row + 6] * z);
  return [(at[0] - shadowFrom[0]) * shadowScale[0], (at[1] - shadowFrom[1]) * shadowScale[1], (shadowFrom[2] - at[2]) * shadowScale[2]];
};

it('covers what is drawn, turned shapes included, but neither glass nor discs', () => {
  const { found, stage } = stageOf(board, (r3) => {
    r3.box(0, -0.5, 0, 6, 1, 6, testTheme.surface);
    r3.push();
    r3.translate(0, 1, 0);
    r3.rotateY(Math.PI / 2);
    r3.box(0, 0, 0, 1, 2, 8, testTheme.accent);
    r3.pop();
    r3.box(0, 9, 0, 1, 1, 1, [1, 1, 1, 0.5]);
    r3.shadow(0, 0, 0, 20, 20);
  });
  expect(found).toBe(true);
  [-4, -1, -3].forEach((value, i) => expect(stage.min[i]).toBeCloseTo(value, 4));
  [4, 2, 3].forEach((value, i) => expect(stage.max[i]).toBeCloseTo(value, 4));
  expect(stageOf(board, () => {}).found).toBe(false);
});

it('stays near the eye in a long landscape', () => {
  const camera = createPerspectiveCamera(VIEW, { distance: 8, pitch: 0.4, far: 300 });
  const { stage } = stageOf(camera, (r3) => r3.box(0, -0.5, 0, 1000, 1, 1000, testTheme.surface));
  expect(Math.hypot(stage.max[0] - stage.min[0], stage.max[2] - stage.min[2])).toBeLessThanOrEqual(48);
  expect(stage.min[2]).toBeLessThan(-10);
  expect(stage.max[2]).toBeGreaterThan(0);
});

it.each([['low', [0.9, 0.2, 0.1]], ['high', LIGHT], ['straight above', [0, 1, 0]]] as [string, Vec3][])('puts the whole stage in the maps: %s light', (_, light) => {
  const fit = createFit();
  const stage = { min: [-3, -1, -7] as const, max: [5, 2, 2] as const };
  fitMaps(fit, stage, light);
  for (let i = 0; i < 8; i++) {
    const corner: Vec3 = [stage[i & 1 ? 'min' : 'max'][0], stage[i & 2 ? 'min' : 'max'][1], stage[i & 4 ? 'min' : 'max'][2]];
    // The border of one point stays empty.
    inMap(fit, corner).forEach((value, axis) => expect(value > (axis < 2 ? 1 / SHADOW_SIZE : -1e-6) && value < 1 - (axis < 2 ? 1 / SHADOW_SIZE : 0)).toBe(true));
    const [x, z] = [(corner[0] - fit.heightFrom[0]) / fit.heightSide, (corner[2] - fit.heightFrom[1]) / fit.heightSide];
    expect(Math.min(x, z)).toBeGreaterThan(0);
    expect(Math.max(x, z)).toBeLessThan(1);
    expect(corner[1]).toBeGreaterThanOrEqual(fit.low);
    expect(corner[1]).toBeLessThanOrEqual(fit.low + fit.range);
  }
  // A thing nearer to the light has a smaller depth, and the axes keep the lengths.
  expect(inMap(fit, light)[2]).toBeLessThan(inMap(fit, [0, 0, 0])[2]);
  for (let row = 0; row < 3; row++) expect(Math.hypot(fit.axes[row], fit.axes[row + 3], fit.axes[row + 6])).toBeCloseTo(1, 5);
});

it('moves by whole points and keeps its size when the camera moves', () => {
  const fit = createFit();
  const at = (x: number) => fitMaps(fit, { min: [x, 0, 0], max: [x + 10, 1, 10] }, LIGHT);
  at(0);
  const { side } = fit;
  const [fromX] = fit.shadowFrom;
  for (const x of [0.013, 0.5, 3.21]) {
    at(x);
    expect(fit.side).toBe(side);
    const points = ((fit.shadowFrom[0] - fromX) / side) * SHADOW_SIZE;
    expect(Math.abs(points - Math.round(points))).toBeLessThan(1e-6);
  }
});
