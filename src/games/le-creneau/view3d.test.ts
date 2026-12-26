import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, darkTestTheme, freshObjects, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import game from './index';

describe('le-creneau 3D and 2D rendering budgets', () => {
  it('stays well under draw call and triangle budgets day and evening', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      for (const niveau of ['facile', 'moyen', 'difficile'] as const) {
        const instance = game.create(createTestContext({ meta: game.meta, options: { vue: '3d', niveau } }));
        const r3 = createRecordingRenderer3D({ ...game.meta.view, theme }).record(instance);
        const { drawCalls, triangles } = r3.stats();
        expect(drawCalls).toBeLessThanOrEqual(40);
        expect(triangles).toBeLessThanOrEqual(52_000);
        instance.dispose();
      }
    }
  });

  it('allocates no fresh objects across repeated 2D frames', () => {
    const instance = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'facile' } }));
    const r = createRecordingRenderer(game.meta.view);
    const fresh = freshObjects(r, (renderer) => instance.render(renderer));
    expect(fresh).toEqual([]);
    instance.dispose();
  });
});
