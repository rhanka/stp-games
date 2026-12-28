import { expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, freshObjects } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import gameModule from './index';
import { makeLayout, VIEW } from './layout';
import { createProjections, STAGES, vBit, writeProjections } from './rules';
import { placeUpright } from '../../shell/placeBoard';
import { BASE_PITCH, BASE_YAW, createSceneView3D, projectWorldPoint, SCULPTURE_POINTS } from './view3d';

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

it('fits the whole sculpture in the field of the upright stage, as large as the stage allows, and picks on it', () => {
  const out: [number, number, number] = [0, 0, 0];
  for (const [w, h] of [[360, 740], [412, 892], [320, 568], [768, 1024]] as const) {
    const layout = makeLayout(placeUpright({ width: w - 24, height: h - 84 }, VIEW.width, null, true).shape);
    const view = createSceneView3D();
    view.fit(layout);
    // The area is the whole box, so the scene fills the screen edge to edge; only the framing follows the field.
    expect(view.camera.views[0].area, `${w} x ${h} camera area`).toEqual({ x: 0, y: 0, width: layout.width, height: layout.height });
    view.camera.turnTo(BASE_YAW, BASE_PITCH);
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of SCULPTURE_POINTS) {
      expect(projectWorldPoint(view.camera, p[0], p[1], p[2], out), `${w} x ${h}`).toBe(true);
      expect(out[0], `${w} x ${h}`).toBeGreaterThanOrEqual(layout.stageRect.x);
      expect(out[0], `${w} x ${h}`).toBeLessThanOrEqual(layout.stageRect.x + layout.stageRect.width);
      expect(out[1], `${w} x ${h}`).toBeGreaterThanOrEqual(layout.stageRect.y);
      expect(out[1], `${w} x ${h}`).toBeLessThanOrEqual(layout.stageRect.y + layout.stageRect.height);
      minX = Math.min(minX, out[0]); maxX = Math.max(maxX, out[0]);
      minY = Math.min(minY, out[1]); maxY = Math.max(maxY, out[1]);
    }
    const [filledW, filledH] = [(maxX - minX) / layout.stageRect.width, (maxY - minY) / layout.stageRect.height];
    expect(filledW, `${w} x ${h} width filled`).toBeGreaterThanOrEqual(0.65);
    expect(filledH, `${w} x ${h} height filled`).toBeGreaterThanOrEqual(0.3);
    // As large as the field allows: one of its sides is saturated, the other follows the shape of the sculpture.
    expect(Math.max(filledW, filledH), `${w} x ${h} saturated`).toBeGreaterThanOrEqual(0.8);
    const mask = vBit(1, 0, 1);
    expect(projectWorldPoint(view.camera, 0, 1, 0, out)).toBe(true);
    expect(view.pick(mask, out[0], out[1])).toEqual({ kind: 'block', x: 1, y: 0, z: 1, nx: 0, ny: 1, nz: 0 });
  }
});

it('keeps the chosen eye between two upright stages and through a wide box, when the phone turns flat and back', () => {
  const view = createSceneView3D();
  view.fit(makeLayout(placeUpright({ width: 336, height: 656 }, VIEW.width, null, true).shape));
  view.orbitBy(0.63, 0.18);
  const stage = STAGES[0];
  const rec = createRecordingRenderer3D({ ...VIEW });
  rec.record({ render3d: (r) => view.draw(r, stage, 0, createProjections(), { top: false, front: false, side: false }, null, null, 0, 0, 0, 1) });
  const turned = view.yaw;
  const turnedPitch = view.pitch;
  expect(turned).toBeCloseTo(BASE_YAW + 0.63, 1);
  expect(turnedPitch).toBeCloseTo(BASE_PITCH + 0.18, 1);
  view.fit(makeLayout(placeUpright({ width: 388, height: 808 }, VIEW.width, null, true).shape));
  expect(view.yaw).toBe(turned);
  expect(view.pitch).toBe(turnedPitch);
  // Turned flat: the angle chosen by the player stays, and it stays when the phone is upright again.
  view.fit(makeLayout({ width: 1000, height: VIEW.height, wide: true, over: { left: 0, right: 0 } }));
  expect(view.yaw).toBe(turned);
  expect(view.pitch).toBe(turnedPitch);
  view.fit(makeLayout(placeUpright({ width: 336, height: 656 }, VIEW.width, null, true).shape));
  expect(view.yaw).toBe(turned);
  expect(view.pitch).toBe(turnedPitch);
});

it('never makes a plinth square smaller than on the old box, on a stage of 336 x 344 and in a split screen', () => {
  const pitch = (view: ReturnType<typeof createSceneView3D>) => {
    const a: [number, number, number] = [0, 0, 0];
    const b: [number, number, number] = [0, 0, 0];
    expect(projectWorldPoint(view.camera, -1, 0, -1, a)).toBe(true);
    expect(projectWorldPoint(view.camera, 0, 0, -1, b)).toBe(true);
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  };
  const old = createSceneView3D();
  old.fit(makeLayout());
  const oldPitch = pitch(old);
  // Asserted on the stage (CSS pixels), not on the page size around it.
  for (const stage of [{ width: 336, height: 344 }, { width: 336, height: 296 }] as const) {
    const shape = placeUpright(stage, VIEW.width, null, true).shape;
    const oldScale = Math.min(stage.width / VIEW.width, (stage.height - 52) / VIEW.height);
    for (const layers of [false, true] as const) {
      const view = createSceneView3D();
      view.fit(makeLayout(shape, layers));
      expect(pitch(view) * shape.pixels!, `${stage.width} x ${stage.height}, layers ${layers}`).toBeGreaterThanOrEqual(oldPitch * oldScale - 1e-9);
    }
  }
});

it('allocates no fresh objects during repeated 2D overlay renders', () => {
  const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' } }));
  advance(game, 0.2);
  const r = createRecordingRenderer(VIEW);
  expect(freshObjects(r, (renderer) => game.render(renderer))).toEqual([]);
  game.dispose();
});
