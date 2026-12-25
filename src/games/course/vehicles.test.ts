import { expect, it } from 'vitest';
import { darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { createRecordingRenderer3D, meshOf } from '../../gl3d/testing';
import { finish, PAINTS } from './paint';
import { drawCar, SHAPES } from './vehicles';

it('keeps the six marks readable in both lights', () => {
  for (const theme of [testTheme, darkTestTheme])
    for (const paint of PAINTS) {
      const { body, trim } = finish(theme, paint);
      expect(contrast(body, trim)).toBeGreaterThanOrEqual(3);
    }
});

it('fits the five silhouettes on the stand, sharing the wheel meshes across the grid', () => {
  const scene = createRecordingRenderer3D();
  const camera = createPerspectiveCamera(scene, { distance: 8 });
  for (const id of SHAPES) {
    scene.record({
      render3d(r) {
        r.begin(camera);
        drawCar(r, id, finish(r.theme, 'vert'));
      },
    });
    expect(scene.stats().triangles).toBeGreaterThan(1800);
    expect(scene.stats().triangles).toBeLessThanOrEqual(3000);
    for (const piece of scene.shapes()) {
      const mesh = meshOf(piece)!;
      expect(mesh.vertices.every(Number.isFinite)).toBe(true);
      expect(Math.max(...mesh.indices) * 6 + 6).toBe(mesh.vertices.length);
    }
  }
  scene.record({
    render3d(r) {
      r.begin(camera);
      SHAPES.forEach((id, i) => drawCar(r, id, finish(r.theme, PAINTS[i])));
    },
  });
  expect(scene.stats().drawCalls).toBeLessThanOrEqual(31);
});
