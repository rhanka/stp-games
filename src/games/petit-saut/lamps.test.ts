import { expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { CELL, ROW_DEPTH } from './layout';
import { COLUMNS, createWorld, depthOf, ensureRows, headingOf, itemX, type World } from './rules';
import { BEAM, createStage, LAMP, RIM, type Stage } from './stage';
import { module } from './testing';
import { fr } from './texts';
import { createTones } from './tones';
import { createFlatView, createPortraits } from './view';
import { createView3D } from './view3d';
import { WORLDS } from './worlds';

const { meta } = module;
type Data = (typeof WORLDS)[number];
/** How far to the side a lamp is, in columns, with its radius, and the way it shows. */
interface Lamp { x: number; radius: number; way: 1 | -1 }

/** The lamps that a row should have, from its rules: in front of what comes, smaller on a back that goes down. An item also shows one loop further. */
const wanted = (world: World, index: number): Lamp[] => {
  const row = world.rows[index];
  // The shadow of a carpet is seen by itself: it is the darkest thing of a pale row.
  if (row.kind === 'meadow' || row.trap?.kind === 'shades') return [];
  return row.items.flatMap((item) => [-row.loop, 0, row.loop].map((further) => ({
    x: itemX(row, item, world.time) + further + headingOf(row, world.time) * (item.size / 2 + LAMP.ahead), radius: LAMP.radius * (1 - depthOf(item, world.time)), way: headingOf(row, world.time),
  })));
};

/** What a lamp is made of on the ground, each part with its place and half of its width: one disc of glow, or the steps of a beam and their rim. */
const partsOf = (lamps: readonly Lamp[], data: Data): Lamp[] => (!data.light.beam ? [...lamps] : lamps.flatMap(({ x, radius, way }) => {
  const size = radius / LAMP.radius;
  return BEAM.flatMap(({ at, wide }) => [RIM, 0].map((more) => ({ x: x + way * (at * size - LAMP.ahead), radius: (wide + more) * size, way })));
}));

/** The lamps drawn on a row, whose place tells them from the other glows. */
function drawn(world: World, stage: Stage, data: Data, index: number): Record<'2d' | '3d', Pick<Lamp, 'x' | 'radius'>[]> {
  const init = { data, trail: () => null, stage, texts: fr, record: 0 };
  const flat = createFlatView(world, { ...init, hero: () => 'herisson', hat: () => null, portraits: createPortraits() });
  const solid = createView3D(world, { ...init, look: 'pixels', hero: 'herisson', hat: null });
  const r = createRecordingRenderer({ ...meta.view, reducedMotion: true });
  flat.draw(r, world.hog.row, null);
  const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion: true }).record({ render3d: solid.draw } as unknown as GameInstance);
  const { beam, glow } = createTones(data, r.theme);
  const isLamp = (color: Color) => (beam ? [beam.rim, beam.body] : [glow]).some((one) => one.every((part, i) => Math.abs(part - color[i]) < 1e-3));
  // The camera row has its front edge at 360: ANCHOR in view.ts.
  const middle = 360 - (index - world.hog.row + 0.5) * ROW_DEPTH;
  return {
    '2d': r.calls.flatMap((call) => {
      if (beam) {
        if (call.method !== 'rect' || !isLamp(call.args[4])) return [];
        const [x, y, width, height] = call.args;
        return Math.abs(y + height / 2 - middle) < 6 ? [{ x: (x + width / 2) / CELL - 0.5, radius: height / 2 / CELL }] : [];
      }
      return call.method === 'circle' && isLamp(call.args[3]) && Math.abs(call.args[1] - middle) < 6 ? [{ x: call.args[0] / CELL - 0.5, radius: call.args[2] / CELL }] : [];
    }),
    '3d': r3.shapes(beam ? 'box' : 'mesh').flatMap(({ position, size, scale, color }) => (isLamp(color)
      && Math.abs(position[2] + index) < 0.01 && (!beam || Math.abs(size[1] - 0.012) < 1e-3) ? [{ x: position[0], radius: (size[2] * scale[2]) / 2 }] : [])),
  };
}

const near = (a: Pick<Lamp, 'x' | 'radius'>, b: Pick<Lamp, 'x' | 'radius'>) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.radius - b.radius) < 0.01;

it.each(WORLDS.map((data) => [data.id, data] as const))('gives a lamp to all that comes in a veiled chapter, carts and floats alike, in both views: %s', (_, data) => {
  const seen = { path: 0, stream: 0, dive: 0 };
  // On the roofs, many of the streams are signs or gutters: more rounds to meet the others.
  const seeds = data.id === 'toits' ? 18 : 6;
  for (let seed = 1; seed <= seeds; seed++) {
    const world = createWorld(createRandom(seed), 'calme', data.course);
    ensureRows(world, 260);
    const stage = createStage(world, () => 'herisson');
    for (let row = 8; row < 240; row += 6) {
      world.hog.row = row;
      world.time = row * 1.7;
      for (let i = 0; i < 40; i++) stage.update(0.1);
      const veiled = stage.veil > 0.99;
      if (!veiled && stage.veil > 0.01) continue;
      for (const index of [row + 1, row + 2]) {
        const lane = world.rows[index];
        // A sign is a light, and a gutter is fixed between two walls. The blocks of ice do not move.
        if (lane.kind === 'meadow' || lane.trap?.kind === 'signs' || lane.trap?.kind === 'gutters' || lane.trap?.kind === 'cracks') continue;
        const lamps = drawn(world, stage, data, index);
        const lit = wanted(world, index);
        const all = partsOf(lit, data);
        const inside = all.filter(({ x, radius }) => x > 0 && x < COLUMNS - 1 && radius > 0.02);
        for (const [view, shown] of Object.entries(lamps)) {
          const place = `${view}, seed ${seed}, row ${index}`;
          if (!veiled) expect(shown, `${place}, without a veil`).toEqual([]);
          else {
            expect(inside.filter((lamp) => !shown.some((one) => near(one, lamp))), `${place}: missing`).toEqual([]);
            // Nothing marks a place where no back is left to stand on.
            expect(shown.filter((lamp) => !all.some((one) => near(one, lamp))), `${place}: one too many`).toEqual([]);
          }
        }
        if (!veiled) continue;
        seen[lane.kind] += lit.filter(({ x, radius }) => x > 0 && x < COLUMNS - 1 && radius > 0.02).length;
        seen.dive += lane.items.filter((item) => item.dive && depthOf(item, world.time) >= 1).length;
      }
    }
  }
  expect(Math.min(seen.path, seen.stream)).toBeGreaterThan(5);
  if (data.course.dives) expect(seen.dive).toBeGreaterThan(0);
}, 60_000);

it.each(WORLDS.filter(({ light }) => light.beam).map((data) => [data.id, data] as const))('gives a lamp a beam in a rim, one of which is seen on each ground by day and in the evening: %s', (_, data) => {
  for (const theme of [testTheme, darkTestTheme]) {
    const { beam, ground, specks } = createTones(data, theme);
    for (const light of [beam!.body, specks.star]) expect(contrast(light, beam!.rim)).toBeGreaterThan(3);
    for (const { base } of [ground.path, ground.special, ground.stream]) expect(Math.max(contrast(beam!.body, base), contrast(beam!.rim, base))).toBeGreaterThan(theme.dark ? 2 : 3);
  }
});
