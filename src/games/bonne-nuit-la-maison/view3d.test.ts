import { expect, it } from 'vitest';
import { darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { moodOf, shade } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { upright, VIEW } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { rulesOf } from './rules';
import { C, evening, facade } from './view2d';
import { street } from './view3d';

it('picks projected faces, keeps the busiest street small and settles without motion', () => {
  const h = rulesOf(readBoard('*****/*****/*****/*****/*****'));
  const eye = facade(upright, h);
  const scene = street(upright, eye, h);
  const point: MutableVec3 = [0, 0, 0];
  for (const i of h.windows) for (const dx of [-0.36, 0, 0.36]) for (const dy of [-0.36, 0, 0.36]) {
    project(scene.camera, i%5 - 2 + dx, (2 - Math.floor(i/5) + dy)/Math.cos(0.29), 0.12, point);
    expect(eye.pick(point[0], point[1])).toBe(i);
  }
  for (const theme of [testTheme, darkTestTheme]) {
    const s = evening(h, h.start);
    const picture = () => createRecordingRenderer3D({ ...VIEW, theme, reducedMotion: true }).record({ render3d: r => scene.draw(r, s) });
    const full = picture();
    expect(full.stats().triangles).toBeLessThanOrEqual(60000);
    expect(full.stats().drawCalls).toBeLessThanOrEqual(40);
    const mood = moodOf(full.look);
    const cloth = shade(mood, [0, 0, 1], C.cloth, { material: 'cloth' });
    const sill = shade(mood, [0, 0, 1], C.milk, { material: 'wood' });
    expect(contrast(cloth, sill)).toBeGreaterThan(3);
    s.state = 0;
    const asleep = picture().shapes();
    s.update(2);
    expect(picture().shapes()).toEqual(asleep);
  }
});
