import { expect, it } from 'vitest';
import { darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { solidEye } from '../../tiles/eye';
import { upright, VIEW } from '../../tiles/layout';
import { Hand, touch, tray } from './hand';
import first from './levels';
import doubles from './parts/doubles';
import straits from './parts/straits';
import bay from './parts/bay';
import { read } from './rules';
import { solve } from './solver';
import { ink, light, red, tour } from './view';
import { drawSea } from './view3d';

const levels = [...first, ...doubles, ...straits, ...bay];
it('reads every number at its projected centre and on either side', () => {
  expect(contrast(ink, light)).toBeGreaterThan(7);
  expect(contrast(red, light)).toBeGreaterThan(4.5);
  for (const text of levels) {
    const map = read(text);
    const eye = solidEye(upright, map.width, map.height, tray);
    const plan = touch(map, eye, upright);
    plan.points.forEach(({ x, y }, i) => {
      for (const [dx, dy] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]])
        expect(plan.pick({ x: x + dx, y: y + dy })).toBe(i);
    });
    const [x, , right, , near, , left] = eye.outlineOf();
    expect((right - x) / (near - left)).toBeCloseTo(0.84);
  }
});

it('lights the whole island chain within budget, even before the clock moves with reduced motion', () => {
  for (const theme of [testTheme, darkTestTheme]) for (const text of levels.slice(-15)) {
    const map = read(text), values = solve(map).low;
    const eye = solidEye(upright, map.width, map.height, tray);
    const walk = tour(map, values);
    expect(walk.length).toBe(values.filter(Boolean).length * 2);
    const r = new RecordingRenderer3D({ ...VIEW, reducedMotion: true, theme });
    drawSea(r, { map, values, hand: new Hand(), closed: [], refused: -1, time: 0,
      laid: values.map(() => 0), from: [], finish: 0, walk }, eye.camera!);
    expect(r.stats().drawCalls).toBeLessThanOrEqual(40);
    expect(r.stats().triangles).toBeLessThanOrEqual(60000);
    expect(r.shapes().filter(s => s.shape === 'halo')).toHaveLength(map.islands.length);
  }
});
