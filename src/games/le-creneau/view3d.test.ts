import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, darkTestTheme, freshObjects, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import game from './index';
import { DT } from './rules';

describe('le-creneau 3D camera', () => {
  it('starts settled and follows the car only during game updates', () => {
    const instance = game.create(createTestContext({ meta: game.meta, options: { vue: '3d', niveau: 'facile' } }));
    const renderer = createRecordingRenderer3D(game.meta.view);
    const camera = () => renderer.record(instance).camera!.views[0].view.slice();

    const atStart = camera();
    instance.update(DT);
    expect(camera()).toEqual(atStart);

    instance.input({ type: 'action', action: 'up', phase: 'down' });
    for (let step = 0; step < 20; step++) instance.update(DT);
    const whileDriving = camera();
    expect(whileDriving).not.toEqual(atStart);
    expect(camera()).toEqual(whileDriving);
    instance.dispose();
  });
});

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
