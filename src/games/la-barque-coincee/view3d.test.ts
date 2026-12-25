import { expect, it } from 'vitest';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { solidEye } from '../../tiles/eye';
import type { Shown } from '../../tiles/game';
import { upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { LEVELS } from './levels';
import { harbour } from './rules';
import { poses } from './view2d';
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
