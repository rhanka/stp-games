import { expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { moodOf, shade } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { createRecordingRenderer3D, type RecordingRenderer3D } from '../../gl3d/testing';
import { placeWide } from '../../shell/placeBoard';
import { inside, layoutOf, upright, VIEW, WIDE } from '../../tiles/layout';
import module from './index';
import { plan, poses } from './layout';
import dunes from './parts/dunes';
import hidden from './parts/secrets';
import beach from './beach';
import { texts } from './texts';
import { read, solve } from './rules';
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
    const game = module.create({ ...createTestContext({ meta: module.meta }), prepared: '4/14/0/', part: hidden });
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
    const shells = glass.filter(s => s.color[3] < 1);
    expect(new Set(shells.map(s => s.position[2])).size).toBe(3);
    const rack = jars(scene);
    const width = (i: number) => rack[i](0.5)[0] - rack[i](-0.5)[0];
    // Parallel projection keeps the same scale on all three shelves.
    expect(width(0) / width(10)).toBeCloseTo(1);
    expect(rack[10](0, -0.5)[1] - rack[0](0, 0.5)[1]).toBeGreaterThan(0.6 * VIEW.height);
    for (const at of rack) expect((at(0, -0.5)[1] - at(0, 0.5)[1]) * 336 / 360).toBeGreaterThan(18);
    expect(scene.stats().triangles).toBeLessThan(60000);
    expect(scene.stats().drawCalls).toBeLessThanOrEqual(40);
    tap(game, ...rack[0]());
    tap(game, ...rack[9]());
    advance(game, 0.35);
    scene.record(game);
    expect(scene.shapes('mesh').some(s => s.material === 'glass' && Math.abs(s.up[0]) > 0.01)).toBe(true);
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

// Mesh batches group jars by shape. Read the shelves from back to front.
function jars(scene: RecordingRenderer3D) {
  return scene.shapes('mesh').filter(s => s.material === 'glass' && s.color[3] < 1)
    .sort((a, b) => a.position[2] - b.position[2] || a.position[0] - b.position[0])
    .map(({ position: [x, y, z], size, scale }) => (u = 0, v = 0) => {
      const point: MutableVec3 = [0, 0, 0];
      expect(project(scene.camera!, x + u * size[0] * scale[0], y + v * size[1] * scale[1], z, point)).toBe(true);
      return [point[0], point[1]] as const;
    });
}

const meta = module.meta;
const wide = placeWide({ width: 544, height: 296 }, WIDE.height).shape;

it('opens in 3D and only clears the canvas in the flat view', () => {
  for (const theme of [testTheme, darkTestTheme]) for (const flat of [false, true]) {
    const game = module.create({ ...createTestContext({ meta, options: flat ? { vue: '2d' } : {} }), prepared: '0/0/0/' });
    expect(!!game.render3d).toBe(!flat);
    const r = createRecordingRenderer(VIEW);
    const scene = createRecordingRenderer3D({ ...VIEW, theme });
    for (const step of ['start', 'moving', 'map']) {
      if (step === 'moving') {
        const spots = plan(upright, 5).spots;
        for (const i of [0, 3]) tap(game, spots[i].x, spots[i].y + 40);
        advance(game, 0.35);
      }
      if (step === 'map') {
        const b = upright.buttons.map;
        tap(game, b.x + 10, b.y + 10);
      }
      if (!flat) scene.record(game);
      r.reset();
      game.render({ ...r, theme });
      expect(r.calls.some(c => c.method === 'clear')).toBe(flat);
      expect(r.texts().length).toBeGreaterThan(0);
    }
  }
});

it('picks each actual glass jar at its projected centre and four inner points', () => {
  for (const theme of [testTheme, darkTestTheme]) for (const shape of [undefined, wide]) {
    for (let n = 5; n <= 11; n++) {
      const dune = dunes.findIndex(level => read(level).jars.length === n);
      const index = dune < 0 ? beach.findIndex(level => read(level).jars.length === n) : dune;
      const state = read((dune < 0 ? beach : dunes)[index]);
      const game = module.create({ ...createTestContext({ meta }), prepared: `${dune < 0 ? 0 : 4}/${index}/0/`, part: hidden });
      if (shape) game.fit!(shape);
      const scene = createRecordingRenderer3D({ ...(shape ?? VIEW), theme }).record(game);
      const glass = jars(scene);
      expect(glass).toHaveLength(n);
      glass.forEach((point, i) => {
        for (const [u, v] of [[0, 0], [-0.3, -0.32], [0.3, -0.32], [-0.3, 0.32], [0.3, 0.32]]) {
          const at = point(u, v);
          if (state.jars[i]) {
            tap(game, ...at);
            expect(game.status.value).toBe(texts.choose(i + 1));
            tap(game, ...at);
          } else {
            tap(game, ...glass[0]());
            tap(game, ...at);
            expect(game.saves!.value.split('/').at(-1)).toBe('0' + i.toString(11));
            const undo = (shape ? layoutOf(shape) : upright).buttons.undo;
            tap(game, undo.x + 10, undo.y + 10);
          }
        }
      });
    }
  }
});

it('plays the same round step by step through the flat and projected centres', () => {
  const play = (vue: string) => module.create({ ...createTestContext({ meta, options: { vue } }), prepared: '0/0/0/' });
  const flat = play('2d'), solid = play('3d');
  const glass = jars(createRecordingRenderer3D(VIEW).record(solid));
  const spots = plan(upright, glass.length).spots;
  const story = (game: typeof flat) => [game.status.value, game.score.value, game.outcome.value, game.saves!.value];
  for (const { from, to } of solve(read(beach[0]))!) {
    for (const i of [from, to]) {
      tap(flat, spots[i].x, spots[i].y + spots[i].area.height / 2);
      tap(solid, ...glass[i]());
      expect(story(solid)).toEqual(story(flat));
    }
    for (const game of [flat, solid]) advance(game, 2.5);
    expect(story(solid)).toEqual(story(flat));
  }
  expect(solid.outcome.value?.result).toBe('won');
});

it('points to the projected jars and completes each lesson from the middle of its target', () => {
  for (const shape of [undefined, wide]) for (const [i, step] of meta.tutorial!.entries()) {
    const actions: string[] = [];
    const game = module.create(createTestContext({ meta, prepared: step.start!.prepared, did: a => actions.push(a) }));
    if (shape) game.fit!(shape);
    const target = game.target3d!(step.target!)!;
    const scene = createRecordingRenderer3D(shape ?? VIEW).record(game);
    if (i < 2) expect(inside(target, ...jars(scene)[i === 0 ? 0 : 3]())).toBe(true);
    tap(game, target.x + target.width / 2, target.y + target.height / 2);
    advance(game, 2);
    expect(actions).toContain(step.action);
  }
});
