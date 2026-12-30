import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { flatEye, solidEye } from '../../tiles/eye';
import type { Shown } from '../../tiles/game';
import { upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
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
    expect(picture(level, 0).stats().instances).toBeLessThan(picture('high', 0).stats().instances);
  }
});

it('leaves a fading wake in both views and clears it on a position reset', () => {
  const h = harbour(readBoard(LEVELS[0].split('|')[0]));
  const grid = flatEye(upright, 5, 5, harbourView(h)).grid;
  const s: Shown = { from: h.start, to: h.start, t: 1, dir: 1, chosen: -1, lost: false, joy: -1, time: 0 };
  const moving = { ...s, pull: { cell: 10, offset: 0.31 }, time: 0.08 };
  const another = harbourView(h);
  const view = harbourView(h);
  view.reset!(s);
  view.update!(moving);
  const landed = { ...s, from: '10a', to: '10a', time: 0.16 };
  view.update!(landed);
  const plan = (v: typeof view, state: Shown) => {
    const r = createRecordingRenderer(upright);
    v.draw2d(r, state, grid);
    return r.calls;
  };
  const eye = solidEye(upright, 5, 5, view);
  const solid = (v: typeof view, state: Shown) =>
    createRecordingRenderer3D(upright).record({
      render3d: r => v.draw3d(r, state, look => r.begin(eye.camera!,look)),
    }).shapes('box');
  expect(plan(view, landed).length).toBeGreaterThan(plan(another, landed).length);
  expect(solid(view, landed).length).toBeGreaterThan(solid(another, landed).length);
  const low = (v: typeof view, state: Shown, reducedMotion = false) =>
    createRecordingRenderer3D({ ...upright, level: 'low', reducedMotion }).record({
      render3d: r => v.draw3d(r, state, look => r.begin(eye.camera!,look)),
    }).shapes('box');
  expect(low(view, landed).length).toBeGreaterThan(low(another, landed).length);
  const bumped = { ...landed, bump: { cell: 11, time: landed.time } };
  expect(low(another, bumped).length).toBeGreaterThan(low(another, landed).length);
  const reduced = harbourView(h);
  reduced.reset!(s);
  low(reduced, s, true);
  reduced.update!(moving);
  reduced.update!(landed);
  expect(low(reduced, bumped, true)).toEqual(low(another, landed, true));
  expect(low(reduced, landed)).toEqual(low(another, landed));
  const fading = { ...landed, time: 0.8 };
  expect(plan(view, fading).length).toBeGreaterThan(plan(another, fading).length);
  const gone = { ...landed, time: 1.66 };
  view.update!(gone);
  expect(plan(view, gone).length).toBe(plan(another, gone).length);
  view.reset!(s);
  view.update!(moving);
  view.reset!(s);
  expect(plan(view, s)).toEqual(plan(another, s));
});

it('puts the buoys in the free spaces beside a wide board', () => {
  const r = createRecordingRenderer({ width: 960, height: 540 });
  const rooms = [{ x: 88, y: 211, size: 92 }, { x: 870, y: 235, size: 110 }];
  sea(r, { from: '', to: '', t: 1, dir: 1, chosen: -1, lost: false, joy: -1, time: 0 }, rooms);
  for (const { x, y } of rooms) {
    expect(r.calls.some(c => c.method === 'circle' && c.args[0] === x && c.args[1] === y)).toBe(true);
  }
});
