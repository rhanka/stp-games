import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { INSTANCE_FLOATS, trianglesOf } from '../../gl3d/scene';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { CAST, HALO, Pen, REACH, type Figure, type MothPose, type PlayerPose } from './cast';
import { HEDGE, UPRIGHT } from './layout';
import { CAPTURE_RADIUS, CAUGHT_TIME, createWorld, queueDirection, stepWorld, STIR_TIME, type MothKind } from './rules';
import night from './parts/foret';
import { drawScene, hunterSize, mothPose, mothSize, paletteFor, playerPose } from './view';
import { createView3D } from './view3d';

const CORRIDOR = 1 - HEDGE;
type AnyPose = PlayerPose & MothPose;
const POSES: AnyPose[] = [0, 0.5, 1].flatMap((open) => [-1, 0, 1].map((beat) => ({ open, beat, light: 1, curled: false, awake: open === 1 })))
  .concat([0, 0.6].map((open) => ({ open, beat: 0, light: 0, curled: true, awake: false })));
const FIGURES: [string, Figure<AnyPose>][] = [['player', CAST.player], ...Object.entries(CAST.moths)];
const NIGHT: [string, Figure<AnyPose>][] = [['drone', night.cast.player], ...Object.entries(night.cast.moths)];

interface Extent { width: number; reach: number }
const extent = (points: readonly (readonly [number, number])[]): Extent => ({
  width: Math.max(...points.map(([x]) => x)) - Math.min(...points.map(([x]) => x)),
  reach: Math.max(...points.map(([x, y]) => Math.hypot(x, y))),
});

/** In cells, whatever the pose. */
function flat(figure: Figure<AnyPose>, pose: AnyPose): Extent {
  const r = createRecordingRenderer({ width: 10, height: 10 });
  figure.flat(new Pen(r, 0, 0, 1, [0, -1]), paletteFor(testTheme), pose);
  return extent(r.calls.flatMap((call) => {
    const around = (x: number, y: number, by: number) => [[x - by, y], [x + by, y], [x, y - by], [x, y + by]] as [number, number][];
    if (call.method === 'poly') return call.args[0].flatMap((x, i, all) => (i % 2 === 0 ? [[x, all[i + 1]] as [number, number]] : []));
    if (call.method === 'circle') return around(call.args[0], call.args[1], call.args[2]);
    if (call.method === 'line') return [...around(call.args[0], call.args[1], call.args[4] / 2), ...around(call.args[2], call.args[3], call.args[4] / 2)];
    throw new Error(`${call.method}: not measured`);
  }));
}

/** Every corner of every shape, seen from above. */
function solid(figure: Figure<AnyPose>, pose: AnyPose): Extent {
  const view = { width: 10, height: 10 };
  const r3 = createRecordingRenderer3D(view);
  r3.begin(createPerspectiveCamera(view, { distance: 5, fov: 1, pitch: 1, target: [0, 0, 0], near: 1, far: 10 }));
  figure.solid(r3, paletteFor(testTheme), pose);
  expect(r3.depth).toBe(0);
  return extent(r3.batches.flatMap((batch) => {
    const { vertices, indices, first, count } = trianglesOf(batch);
    return Array.from({ length: batch.count }, (_, at) => batch.data.subarray(at * INSTANCE_FLOATS, (at + 1) * INSTANCE_FLOATS)).flatMap((m) =>
      Array.from(indices.subarray(first, first + count), (index): [number, number] => {
        const [x, y, z] = [0, 1, 2].map((axis) => vertices[index * 6 + axis] * (m[12 + axis] - 2 * m[15]) + vertices[index * 6 + 3 + axis] * m[15]);
        return [m[0] * x + m[1] * y + m[2] * z + m[3], m[8] * x + m[9] * y + m[10] * z + m[11]];
      }));
  }));
}

/** The points of a grid over a figure that it covers in the 2D view. */
function outline(figure: Figure<AnyPose>, pose: AnyPose): boolean[] {
  const r = createRecordingRenderer({ width: 10, height: 10 });
  figure.flat(new Pen(r, 0, 0, 1, [0, -1]), paletteFor(testTheme), pose);
  const inside = (points: readonly number[], x: number, y: number) => {
    let odd = false;
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
      if (points[i + 1] > y !== points[j + 1] > y && x < ((points[j] - points[i]) * (y - points[i + 1])) / (points[j + 1] - points[i + 1]) + points[i]) odd = !odd;
    }
    return odd;
  };
  return Array.from({ length: 40 * 40 }, (_, i) => {
    const [x, y] = [((i % 40) - 19.5) * 0.015, (Math.floor(i / 40) - 19.5) * 0.015];
    return r.calls.some((call) => (call.method === 'poly' && inside(call.args[0], x, y))
      || (call.method === 'circle' && Math.hypot(x - call.args[0], y - call.args[1]) < call.args[2]));
  });
}
/** 1 for the same outline, 0 for two that share nothing. */
const alike = (a: boolean[], b: boolean[]) => a.filter((on, i) => on && b[i]).length / a.filter((on, i) => on || b[i]).length;
const FLYING: AnyPose = { open: 1, beat: 0, light: 1, curled: false, awake: true };

describe('those who fly in the garden', () => {
  it.each([...FIGURES, ...NIGHT])('%s stays in the middle of a corridor, wings included, in both views and whichever way it turns', (_, figure) => {
    expect(REACH * UPRIGHT.player).toBeLessThan(CORRIDOR / 2);
    for (const pose of POSES) {
      for (const measure of [flat, solid]) expect(measure(figure, pose).reach).toBeLessThan(REACH);
    }
  });

  it('draws the player over half a corridor, and every moth about as wide', () => {
    const spread = { open: 1, light: 1, curled: false, awake: true };
    for (const measure of [flat, solid]) {
      const [player, ...moths] = FIGURES.map(([, figure]) => Math.max(...[-1, -0.5, 0].map((beat) => measure(figure, { ...spread, beat }).width)) / CORRIDOR);
      expect(player).toBeGreaterThan(0.46);
      expect(player).toBeLessThan(0.52);
      for (const moth of moths) {
        expect(moth).toBeGreaterThan(0.44);
        expect(moth).toBeLessThan(player + 0.02);
      }
    }
  });

  it('draws a moth asleep half as large again in 3D, inside its corridor, and back to its size awake', () => {
    expect(mothSize(1)).toBe(1);
    expect(mothSize(0)).toBe(1.5);
    for (const [name, figure] of [...FIGURES.slice(1), ...NIGHT.slice(1)]) {
      for (const open of [0, 0.4, 0.5, 0.6]) {
        const { reach } = solid(figure, { open, beat: 0, light: 1, curled: false, awake: false });
        expect(reach * mothSize(open), `${name}, open ${open}`).toBeLessThan(CORRIDOR / 2);
      }
    }
    for (const [name, figure] of NIGHT.slice(1)) {
      for (const open of [0, 0.5, 0.8, 1]) {
        for (const measure of [flat, solid]) {
          const { reach } = measure(figure, { open, beat: 0, light: 1, curled: false, awake: open === 1 });
          expect(reach * hunterSize(open, UPRIGHT.player), `${name}, open ${open}`).toBeLessThan(CORRIDOR / 2);
        }
      }
    }
    // Its body in the scene of a round, asleep then awake.
    const world = createWorld(createRandom(1), 'difficile');
    const view = createView3D(world);
    const r3 = createRecordingRenderer3D({ width: 360, height: 540 });
    const [asleep, flying] = [new Map<MothKind, number>(), new Map<MothKind, number>()];
    queueDirection(world, world.player.heading);
    for (let i = 0; i < 60 * 40 && world.phase !== 'over'; i++) {
      stepWorld(world, 1 / 60);
      if (i % 20) continue;
      view.draw(r3);
      const body = paletteFor(testTheme).mothBody;
      for (const moth of world.moths) {
        const { open, awake } = mothPose(world, moth, false);
        if (open !== 0 && open !== 1) continue;
        const parts = r3.shapes('sphere').filter(({ color }) => body[moth.kind].every((value, at) => Math.abs(value - color[at]) < 1e-5));
        // `up` holds the scale of the groups around a shape.
        (awake ? flying : asleep).set(moth.kind, Math.max(...parts.map(({ size, up }) => size[2] * Math.hypot(...up))));
      }
    }
    const both = [...flying.keys()].filter((kind) => asleep.has(kind));
    expect(both.length).toBeGreaterThan(0);
    for (const kind of both) expect(asleep.get(kind)! / flying.get(kind)!, kind).toBeCloseTo(1.5, 3);
  });

  it('lets the lights of the firefly and of a moth touch well before the catch, so that nobody is caught by surprise', () => {
    expect(HALO.player + HALO.moth).toBeGreaterThan(CAPTURE_RADIUS * 1.5);
    expect(HALO.player).toBeGreaterThan(CAPTURE_RADIUS);
  });

  it.each([['garden', CAST], ['night forest', night.cast]])('tells the hunters of the %s apart without their colours: no two share the same outline', (_, cast) => {
    const outlines = Object.values(cast.moths).map((figure) => outline(figure as Figure<AnyPose>, FLYING));
    outlines.forEach((a, i) => outlines.slice(i + 1).forEach((b) => expect(alike(a, b)).toBeLessThan(0.75)));
  });

  it('is another figure from the very frame of the catch: curled, turned aside, its light out, then its wings fold', () => {
    const world = createWorld(createRandom(1), 'facile');
    const alive = playerPose(world, false);
    Object.assign(world, { phase: 'caught', phaseTime: 0 });
    const caught = playerPose(world, false);
    expect(caught).toMatchObject({ curled: true, light: 0 });
    expect(caught.turned).toBeGreaterThan(0.5);
    const player = CAST.player as Figure<AnyPose>;
    expect(alike(outline(player, { ...alive, beat: 0, awake: true }), outline(player, { ...caught, awake: true }))).toBeLessThan(0.65);
    world.phaseTime = CAUGHT_TIME / 2;
    expect(playerPose(world, false).open).toBe(0);
    world.phaseTime = 0;
    expect(playerPose(world, true)).toMatchObject({ curled: true, light: 0, open: 0 });
  });

  it('shows open eyes awake and shut eyes asleep, that stand out on the head in both themes', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      const colors = paletteFor(theme);
      for (const [kind, figure] of Object.entries(CAST.moths) as [MothKind, Figure<MothPose>][]) {
        expect(contrast(colors.mothEye[kind], colors.mothBody[kind]), kind).toBeGreaterThan(3);
        const eyes = (awake: boolean) => {
          const r = createRecordingRenderer({ width: 10, height: 10 });
          figure.flat(new Pen(r, 0, 0, 1, [0, -1]), colors, { open: 0, beat: 0, awake });
          return r.calls.flatMap((call) => ((call.method === 'circle' && call.args[3] === colors.mothEye[kind]) || (call.method === 'line' && call.args[5] === colors.mothEye[kind]) ? [call.method] : []));
        };
        expect(eyes(true)).toEqual(['circle', 'circle']);
        expect(eyes(false)).toEqual(['line', 'line']);
      }
    }
  });

  it('writes the sleep of every moth, in its nest or by a flower, until it stirs, in both views and both themes', () => {
    const world = createWorld(createRandom(1), 'facile');
    const view3d = createView3D(world);
    const written = (theme: typeof testTheme) => [
      (r: ReturnType<typeof createRecordingRenderer>) => drawScene(r, world, null),
      (r: ReturnType<typeof createRecordingRenderer>) => view3d.drawOver(r, null),
    ].map((draw) => {
      const r = Object.assign(createRecordingRenderer({ width: 360, height: 540 }), { theme });
      draw(r);
      const signs = r.calls.filter((call) => call.method === 'text' && call.args[0] === 'z' && call.args[5]?.weight === 'bold');
      for (const call of signs) if (call.method === 'text') expect(contrast(call.args[4], paletteFor(theme).path)).toBeGreaterThan(4.5);
      return signs.length;
    });
    for (const theme of [testTheme, darkTestTheme]) {
      Object.assign(world, { phase: 'playing', bonusTimeLeft: 4 });
      for (const moth of world.moths) moth.state = 'active';
      expect(written(theme)).toEqual([world.moths.length, world.moths.length]);
      world.bonusTimeLeft = STIR_TIME / 2;
      expect(written(theme)).toEqual([0, 0]);
      world.bonusTimeLeft = 0;
      expect(written(theme)).toEqual([0, 0]);
    }
  });

  it('gives every colour in both themes', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      for (const color of Object.values(CAST.colors(theme)).flatMap((value) => (Array.isArray(value) ? [value] : Object.values(value)))) {
        expect(color).toHaveLength(4);
        expect((color as number[]).every((value) => value >= 0 && value <= 1)).toBe(true);
      }
    }
  });
});
