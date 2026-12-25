import { expect, it } from 'vitest';
import { createTestContext, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { moodOf, shade } from '../../gl3d/moods';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeWide } from '../../shell/placeBoard';
import { layoutOf, upright, VIEW, WIDE } from '../../tiles/layout';
import module from './index';
import { plan, poses } from './layout';
import dunes from './parts/dunes';
import { read } from './rules';
import { mark, pattern, sand } from './sand';
import { solid } from './view3d';

it('keeps a distinct drawing for every sand without colour', () => {
  const paths = sand.map((color, k) => {
    const strokes: number[][] = [];
    pattern((x, y, u, v, w) => strokes.push([x, y, u, v, w]), k, 22, 0, 17);
    expect(contrast(color, mark[k])).toBeGreaterThan(4.5);
    return JSON.stringify(strokes);
  });
  expect(new Set(paths).size).toBe(sand.length);
});

it('finds the same jars at the centre and inside each corner when the screen turns', () => {
  for (const [width, height] of [[568, 320], [740, 360], [1280, 800], [1024, 768]]) {
    const { shape, scale } = placeWide({ width: width - 24, height: height - 24 }, WIDE.height);
    for (const layout of [upright, layoutOf(shape)]) for (let n = 5; n <= 11; n++) {
      const p = plan(layout, n);
      p.spots.forEach(({ area }, i) => {
        expect(Math.min(area.width, area.height) * (layout.wide ? scale : 336 / 360)).toBeGreaterThanOrEqual(44);
        for (const [u, v] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
          expect(p.hit(area.x + u * area.width, area.y + v * area.height)).toBe(i);
        }
      });
    }
  }
});

it('reveals only what this pour uncovered even with later pours queued', () => {
  const before = read('aBc/ab//');
  const later = read('a/abb/c/');
  const p = plan(upright, 4);
  const flight = { from: 0, to: 2, time: 0.55, amount: 1, before };
  expect(poses(p, later, flight).jars[0].sand).toBe('ab');
  expect(poses(p, later, { ...flight, time: 0.35 }).jars[0].sand).toBe('a?c');
});

it('shows depth, a translucent shell and an opaque rim, within budget', () => {
  for (const theme of [testTheme, darkTestTheme]) {
    const game = module.create({ ...createTestContext({ meta: module.meta }), part: dunes, prepared: '0/14/0/' });
    const scene = createRecordingRenderer3D({ ...VIEW, theme }).record(game);
    const mood = moodOf(scene.look);
    for (const [i, color] of sand.entries()) {
      const fill = shade(mood, [0, 0, 1], color, { material: 'earth' });
      const pattern = shade(mood, [0, 0, 1], mark[i], { material: 'matte' });
      expect(contrast(fill, pattern)).toBeGreaterThanOrEqual(3);
    }
    const glass = scene.shapes().filter(s => s.material === 'glass' && s.shape === 'mesh');
    expect(glass.some(s => s.color[3] < 1)).toBe(true);
    expect(glass.some(s => s.color[3] === 1)).toBe(true);
    expect(new Set(glass.map(s => s.position[2])).size).toBeGreaterThan(1);
    expect(scene.stats().triangles).toBeLessThan(60000);
    expect(scene.stats().drawCalls).toBeLessThanOrEqual(40);
  }
});

it('leaves no trace of the stream with reduced motion', () => {
  const before = read('aabb/bbcc/ccaa//');
  const state = read('aa/bbcc/ccaa/bb/');
  const flight = { from: 0, to: 3, time: 0.38, amount: 2, before };
  const p = plan(upright, 5);
  const scene = createRecordingRenderer3D({ ...VIEW, reducedMotion: true });
  const render = (moving: boolean) => scene.record({ render3d: r => solid(r, { plan: p, state, flight: moving ? flight : undefined }) }).shapes();
  expect(render(true)).toEqual(render(false));
});
