import { expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D, sceneStats } from '../../gl3d/testing';
import { flatEye, solidEye } from '../../tiles/eye';
import type { Shown } from '../../tiles/game';
import { upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import game from './index';
import { LEVELS } from './levels';
import { harbour } from './rules';
import { poses, sea } from './view2d';
import { harbourView } from './view3d';

it('picks the middle and four inner points of each deck tile in perspective', () => {
  for (const level of [0, 59]) {
    const h = harbour(readBoard(LEVELS[level].split('|')[0]));
    const { width, height, tiles } = h.board;
    const view = harbourView(h);
    const eye = solidEye(upright, width, height, view);
    const out: [number,number,number] = [0,0,0];
    for (let cell = 0; cell < tiles.length; cell++) {
      if (h.at(h.start, cell) < 0) continue;
      for (const [x,z] of [[0,0],[-0.24,0.2],[-0.24,-0.2],[0.24,0.2],[0.24,-0.2]]) {
        project(eye.camera!, cell % width + 0.5 - width/2 + x, 0.23, Math.floor(cell/width) + 0.5 - height/2 + z, out);
        expect(eye.pick(out[0],out[1])).toBe(cell);
      }
    }
    const [left,,right,,near] = eye.outlineOf();
    expect((right-left)/(2*near-upright.width)).toBeLessThan(0.9);
  }
});

it('tracks fractional motion and sends the sail beyond the gate immediately under reduced motion', () => {
  const h = harbour(readBoard(LEVELS[0].split('|')[0]));
  const s: Shown = { from: h.start, to: h.start, t: 1, dir: 1, chosen: -1, lost: false, joy: -1, time: 0 };
  expect(poses(h, { ...s, pull: { cell: 10, offset: 0.31 } }, false)[0].x).toBeCloseTo(1.31);
  const end = { ...s, from: '00b', to: '30a', t: 0, joy: 0 };
  expect(poses(h,end,true)[0].x).toBeGreaterThan(6);
  const view = harbourView(h);
  const eye = solidEye(upright,5,5,view);
  const scene = createRecordingRenderer3D({ ...upright, reducedMotion: true });
  scene.record({ render3d: r => view.draw3d(r,end,look => r.begin(eye.camera!,look)) });
  expect(scene.shapes('mesh').some(shape => shape.position[0] > 3)).toBe(true);
});

it('holds all water and hull geometry still under reduced motion and keeps the low tier static', () => {
  const h = harbour(readBoard(LEVELS[0].split('|')[0]));
  const view = harbourView(h);
  const eye = solidEye(upright, 5, 5, view);
  const state: Shown = { from: h.start, to: h.start, t: 1, dir: 1, chosen: -1, lost: false, joy: -1, time: 0 };
  const picture = (level: 'high' | 'low' | 'plain', time: number, reducedMotion = false) =>
    createRecordingRenderer3D({ ...upright, level, reducedMotion }).record({
      render3d: r => view.draw3d(r, { ...state, time }, look => r.begin(eye.camera!,look)),
    });
  expect(picture('high', 1, true).shapes('box')).toEqual(picture('high', 0, true).shapes('box'));
  expect(picture('high', 1, true).shapes('mesh')).toEqual(picture('high', 0, true).shapes('mesh'));
  const grid = flatEye(upright, 5, 5, view).grid;
  const plan = (time: number) => {
    const r = createRecordingRenderer({ ...upright, reducedMotion: true });
    view.draw2d(r, { ...state, time }, grid);
    return r.calls;
  };
  expect(plan(1)).toEqual(plan(0));
  expect(picture('high', 1).shapes('box')).toEqual(picture('high', 0).shapes('box'));
  for (const level of ['low', 'plain'] as const) {
    expect(picture(level, 1).shapes('box')).toEqual(picture(level, 0).shapes('box'));
    expect(sceneStats(picture(level, 0)).instances).toBeLessThan(sceneStats(picture('high', 0)).instances);
  }
});

// The central stroke is drawn only for a wake, with a width of 0.095 tiles.
const centreWake = (r: ReturnType<typeof createRecordingRenderer>, size: number) =>
  r.calls.filter(call => call.method === 'line' && call.args[4] === 0.095 * size);

it('shares one fading wake between draws and clears it on a position jump or time rewind', () => {
  const h = harbour(readBoard(LEVELS[0].split('|')[0]));
  const view = harbourView(h);
  const grid = flatEye(upright, 5, 5, view).grid;
  const eye = solidEye(upright, 5, 5, view);
  const s: Shown = { from: h.start, to: h.start, t: 1, dir: 1, chosen: -1, lost: false, joy: -1, time: 0 };
  const moving = { ...s, pull: { cell: 10, offset: 0.31 }, time: 0.08 };
  const destination = h.slide(h.start, 0, 1, 0);
  const landed = { ...s, from: destination, to: destination, time: 0.16 };
  const plan = (state: Shown, v = view) => {
    const r = createRecordingRenderer(upright);
    v.draw2d(r, state, grid);
    return centreWake(r, grid.size);
  };
  const ripples = (state: Shown, reducedMotion = false) =>
    createRecordingRenderer3D({ ...upright, level: 'low', reducedMotion }).record({
      render3d: r => view.draw3d(r, state, look => r.begin(eye.camera!,look)),
    }).shapes('mesh');
  const solid = (state: Shown, reducedMotion = false) =>
    ripples(state, reducedMotion).filter(shape => Math.abs(shape.scale[2] - 0.095) < 0.000001);

  expect(plan(s)).toEqual([]);
  expect(solid(moving)).toHaveLength(1);
  const pullWake = plan(moving);
  expect(pullWake).toHaveLength(1);
  plan({ ...moving, pull: { cell: 10, offset: 0.7 } });
  expect(plan(moving)).toEqual(pullWake);
  const landedWake = plan(landed);
  expect(landedWake).toHaveLength(1);
  expect(solid(landed)).toHaveLength(1);
  expect(plan(landed, harbourView(h))).toEqual([]);
  const fading = plan({ ...landed, time: 0.8 });
  expect(fading).toHaveLength(1);
  expect(fading[0].args.slice(0, 5)).toEqual(landedWake[0].args.slice(0, 5));
  expect(fading[0].args[5]).not.toEqual(landedWake[0].args[5]);
  expect(plan({ ...landed, time: 1.66 })).toEqual([]);

  expect(plan(s)).toEqual([]);
  expect(plan(moving)).toHaveLength(1);
  expect(plan(landed)).toHaveLength(1);
  expect(plan({ ...s, time: 0.24 })).toEqual([]);
  expect(plan(s)).toEqual([]);
  expect(plan(moving)).toHaveLength(1);
  expect(plan({ ...s, time: 0.04 })).toEqual([]);
  expect(plan(moving)).toHaveLength(1);
  expect(solid(moving, true)).toEqual([]);
  expect(solid(landed, true)).toEqual([]);
  const bumped = { ...landed, bump: { cell: 11, time: landed.time } };
  expect(ripples(bumped, true)).toEqual(ripples(landed, true));
  expect(plan(landed)).toEqual([]);
  expect(ripples(bumped).length).toBeGreaterThan(ripples(landed).length);
});

it.each([30, 12])('draws the real harbour wake at %i FPS and clears it on undo and restart', fps => {
  const h = harbour(readBoard(LEVELS[0].split('|')[0]));
  const eye = flatEye(upright, 5, 5, harbourView(h));
  const round = game.create(createTestContext({ meta: game.meta, options: { vue: '2d' } }));
  const point = (cell: number) => {
    const p = { x: 0, y: 0 };
    eye.spot(cell, p);
    return p;
  };
  const finger = (phase: 'down' | 'move' | 'up', { x, y }: ReturnType<typeof point>) =>
    round.input({ type: 'pointer', phase, x, y });
  const frame = () => {
    for (let i = 0; i < 120 / fps; i++) round.update(1 / 120);
    const r = createRecordingRenderer(upright);
    round.render(r);
    return centreWake(r, eye.grid.size);
  };

  expect(frame()).toEqual([]);
  const hull = point(10);
  finger('down', hull);
  finger('move', { ...hull, x: hull.x + eye.grid.size * 0.7 });
  expect(frame()).toHaveLength(1);
  finger('up', point(11));
  expect(frame()).toHaveLength(1);
  press(round, 'secondary');
  expect(frame()).toEqual([]);

  tap(round, hull.x, hull.y);
  press(round, 'right');
  expect(frame()).toHaveLength(1);
  const { again } = upright.buttons;
  tap(round, again.x + again.width / 2, again.y + again.height / 2);
  expect(frame()).toEqual([]);

  // The swipe can begin and end between frames.
  finger('down', point(13));
  finger('up', point(8));
  expect(frame()).toHaveLength(1);
  finger('down', hull);
  finger('up', point(14));
  expect(frame().length).toBeGreaterThan(1);
  for (let i = 0; i < Math.ceil(fps * 0.8); i++) frame();
  const outside = eye.grid.x + 5 * eye.grid.size;
  expect(frame().some(({ args }) => Number(args[0]) > outside)).toBe(true);

  for (let i = 0; i < Math.ceil(fps * 0.7); i++) frame();
  expect(frame().length).toBeGreaterThan(0);
  press(round, 'primary');
  expect(round.chapter?.value.count).toBe(`2/${LEVELS.length}`);
  expect(frame()).toEqual([]);
});

it('puts the buoys in the free spaces beside a wide board', () => {
  const r = createRecordingRenderer({ width: 960, height: 540 });
  const rooms = [{ x: 88, y: 211, size: 92 }, { x: 870, y: 235, size: 110 }];
  sea(r, { from: '', to: '', t: 1, dir: 1, chosen: -1, lost: false, joy: -1, time: 0 }, rooms);
  for (const { x, y } of rooms) {
    expect(r.calls.some(c => c.method === 'circle' && c.args[0] === x && c.args[1] === y)).toBe(true);
  }
});

it('asks for new shadows when a hull moves or comes back, and only then', () => {
  const h = harbour(readBoard(LEVELS[0].split('|')[0]));
  const view = harbourView(h);
  const eye = solidEye(upright, 5, 5, view);
  const shadows = (state: Shown) => {
    let asked: number | undefined;
    createRecordingRenderer3D(upright).record({
      render3d: r => view.draw3d(r, state, look => { asked = look?.shadows; r.begin(eye.camera!, look); }),
    });
    return asked;
  };
  const s: Shown = { from: h.start, to: h.start, t: 1, dir: 1, chosen: -1, lost: false, joy: -1, time: 0 };
  const first = shadows(s);
  expect(shadows({ ...s, time: 1 })).toBe(first);
  const pulled = shadows({ ...s, time: 1.1, pull: { cell: 10, offset: 0.31 } });
  expect(pulled).not.toBe(first);
  const back = shadows({ ...s, time: 1.2 });
  expect(back).not.toBe(pulled);
  expect(shadows({ ...s, time: 2 })).toBe(back);
});
