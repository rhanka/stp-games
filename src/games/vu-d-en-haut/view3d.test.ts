import { expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, freshObjects } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import gameModule from './index';
import { makeLayout, VIEW } from './layout';
import { createProjections, STAGES, vBit, writeProjections } from './rules';
import { createSceneView3D, projectWorldPoint } from './view3d';

it('picks every face of a placed block and plinth squares across four orbit yaws', () => {
  const view = createSceneView3D();
  view.fit(makeLayout());
  const mask = vBit(1, 0, 1); // center bottom cube: x in [-0.5, 0.5], y in [0, 1], z in [-0.5, 0.5]
  const out: [number, number, number] = [0, 0, 0];

  const yaws = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  for (const yaw of yaws) {
    view.camera.turnTo(yaw, 0.62);
    // Top face of center block is always visible from pitch 0.62.
    expect(projectWorldPoint(view.camera, 0, 1.0, 0, out)).toBe(true);
    const hitTop = view.pick(mask, out[0], out[1]);
    expect(hitTop).toEqual({ kind: 'block', x: 1, y: 0, z: 1, nx: 0, ny: 1, nz: 0 });

    // Front-most visible side face according to yaw.
    const fx = Math.sin(yaw) * 0.5;
    const fz = Math.cos(yaw) * 0.5;
    expect(projectWorldPoint(view.camera, fx, 0.5, fz, out)).toBe(true);
    const hitSide = view.pick(mask, out[0], out[1]);
    expect(hitSide?.kind).toBe('block');
    if (hitSide?.kind === 'block') {
      expect(hitSide.x).toBe(1);
      expect(hitSide.y).toBe(0);
      expect(hitSide.z).toBe(1);
      expect(Math.abs(hitSide.nx) + Math.abs(hitSide.ny) + Math.abs(hitSide.nz)).toBe(1);
    }

    // Empty corner plinth cell (0, 0) world center is (-1, 0, -1).
    expect(projectWorldPoint(view.camera, -1, 0, -1, out)).toBe(true);
    const hitPlinth = view.pick(mask, out[0], out[1]);
    expect(hitPlinth).toEqual({ kind: 'plinth', x: 0, z: 0 });
  }
});

it('stays within draw-call and triangle budgets on high, low, and plain quality', () => {
  const stage = STAGES[24];
  const proj = writeProjections(stage.witnessMask, createProjections());
  const view = createSceneView3D();
  view.fit(makeLayout());
  for (const level of ['high', 'low', 'plain'] as const) {
    const rec = createRecordingRenderer3D({ ...VIEW, level });
    rec.record({
      render3d: (r) => view.draw(r, stage, stage.witnessMask, proj, { top: true, front: true, side: true }, null, null, 0, 0, 0, 1 / 60),
    });
    const stats = rec.stats();
    expect(stats.drawCalls).toBeLessThanOrEqual(40);
    expect(stats.triangles).toBeLessThanOrEqual(52_000);
  }
});

it('applies reduced motion immediately without lingering sweep or drop tilt', () => {
  const stage = STAGES[0];
  const proj = writeProjections(stage.witnessMask, createProjections());
  const view = createSceneView3D();
  view.fit(makeLayout());
  const recA = createRecordingRenderer3D({ ...VIEW, reducedMotion: true });
  recA.record({
    render3d: (r) => view.draw(r, stage, stage.witnessMask, proj, { top: true, front: true, side: true }, null, null, vBit(0, 0, 0), 0.08, 0.5, 1 / 60),
  });
  const recB = createRecordingRenderer3D({ ...VIEW, reducedMotion: true });
  recB.record({
    render3d: (r) => view.draw(r, stage, stage.witnessMask, proj, { top: true, front: true, side: true }, null, null, 0, 0, 0, 1 / 60),
  });
  expect(recA.shapes('box')).toEqual(recB.shapes('box'));
});

it('allocates no fresh objects during repeated 2D overlay renders', () => {
  const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' } }));
  advance(game, 0.2);
  const r = createRecordingRenderer(VIEW);
  expect(freshObjects(r, (renderer) => game.render(renderer))).toEqual([]);
  game.dispose();
});
