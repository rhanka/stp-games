import { expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { createRecordingRenderer } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { CELL, ROW_DEPTH } from './layout';
import { COLUMNS, createWorld, depthOf, ensureRows, headingOf, itemX, type World } from './rules';
import { createStage, LAMP, type Stage } from './stage';
import { fr } from './texts';
import { createTones } from './tones';
import { createFlatView, createPortraits } from './view';
import { createView3D } from './view3d';
import { WORLDS } from './worlds';

const { meta } = module;
type Data = (typeof WORLDS)[number];
/** How far to the side a lamp is, in columns, with its radius. */
interface Lamp { x: number; radius: number }

/** The lamps that a row should have, from its rules: in front of what comes, smaller on a back that goes down. An item also shows one loop further. */
const wanted = (world: World, index: number): Lamp[] => {
  const row = world.rows[index];
  if (row.kind === 'meadow') return [];
  return row.items.flatMap((item) => [-row.loop, 0, row.loop].map((further) => ({
    x: itemX(row, item, world.time) + further + headingOf(row, world.time) * (item.size / 2 + LAMP.ahead), radius: LAMP.radius * (1 - depthOf(item, world.time)),
  })));
};

/** The lamps drawn on a row, whose place tells them from the other glows. */
function drawn(world: World, stage: Stage, data: Data, index: number): Record<'2d' | '3d', Lamp[]> {
  const init = { data, trail: () => null, stage, texts: fr, record: 0 };
  const flat = createFlatView(world, { ...init, hero: () => 'herisson', hat: () => null, portraits: createPortraits() });
  const solid = createView3D(world, { ...init, look: 'pixels', hero: 'herisson', hat: null });
  const r = createRecordingRenderer({ ...meta.view, reducedMotion: true });
  flat.draw(r, world.hog.row, null);
  const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion: true }).record({ render3d: solid.draw } as unknown as GameInstance);
  const glow = createTones(data, r.theme).glow.join();
  // The camera row has its front edge at 360: ANCHOR in view.ts.
  const middle = 360 - (index - world.hog.row + 0.5) * ROW_DEPTH;
  return {
    '2d': r.calls.flatMap((call) => (call.method === 'circle' && call.args[3].join() === glow && Math.abs(call.args[1] - middle) < 6
      ? [{ x: call.args[0] / CELL - 0.5, radius: call.args[2] / CELL }] : [])),
    '3d': r3.shapes('cylinder').flatMap(({ position, size, color }) => (Math.abs(color[3] - createTones(data, r3.theme).glow[3]) < 1e-3
      && Math.abs(position[2] + index) < 0.01 && Math.abs(size[1] - 0.012) < 1e-3 ? [{ x: position[0], radius: size[0] / 2 }] : [])),
  };
}

const near = (a: Lamp, b: Lamp) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.radius - b.radius) < 0.01;

it.each(WORLDS.map((data) => [data.id, data] as const))('gives a lamp to all that comes in a veiled chapter, carts and floats alike, in both views: %s', (_, data) => {
  const seen = { path: 0, stream: 0, dive: 0 };
  for (let seed = 1; seed <= 6; seed++) {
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
        if (lane.kind === 'meadow') continue;
        const lamps = drawn(world, stage, data, index);
        const all = wanted(world, index);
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
        seen[lane.kind] += inside.length;
        seen.dive += lane.items.filter((item) => item.dive && depthOf(item, world.time) >= 1).length;
      }
    }
  }
  expect(Math.min(seen.path, seen.stream)).toBeGreaterThan(5);
  if (data.course.dives) expect(seen.dive).toBeGreaterThan(0);
}, 60_000);
