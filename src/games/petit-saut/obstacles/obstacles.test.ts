/** Every obstacle is drawn in both views, by its world or by the game, and so is everything that floats on its row. */
import { expect, it } from 'vitest';
import type { GameInstance } from '../../../core/contract';
import { createRandom } from '../../../core/random';
import { createRecordingRenderer } from '../../../core/testing';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import { createWorld, ensureRows, type Lane } from '../rules';
import { createStage } from '../stage';
import { module } from '../testing';
import { fr } from '../texts';
import { createFlatView, createPortraits } from '../view';
import { createView3D } from '../view3d';
import { WORLDS } from '../worlds';
import type { WorldData } from '../worlds/world';
import { FIRST } from './first';

/** Leaves that are only made of what floats. */
const PLAIN = ['pads'];
const HERE = 20;

const CASES = WORLDS.flatMap((data) => (data.course.traps ?? []).map((kind) => [data.id, kind, data] as const));

/** What both views ask for, as text, over one period. `data`: with or without its obstacles; `lane`: the row in front of the hero. */
function pictures(data: WorldData, lane: Lane): { solid: Set<string>; flat: Set<string> } {
  const world = createWorld(createRandom(3), 'vif', data.course);
  ensureRows(world, 60);
  for (let i = HERE - 2; i < HERE + 12; i++) world.rows[i] = { ...world.rows[1], kind: 'meadow', blocks: Array(9).fill(0), trail: 4, ice: false, spring: -1, lantern: -1, gift: undefined } as (typeof world.rows)[number];
  world.rows[HERE + 1] = lane;
  world.hog.row = HERE;
  const stage = createStage(world, () => 'herisson');
  const solid = createView3D(world, { data, look: 'pixels', hero: 'herisson', hat: null, trail: () => null, stage, texts: fr, record: 0 });
  const flat = createFlatView(world, { data, hero: () => 'herisson', hat: () => null, trail: () => null, stage, texts: fr, record: 0, portraits: createPortraits() });
  for (let i = 0; i < 60; i++) solid.follow(0.1);
  const seen = { solid: new Set<string>(), flat: new Set<string>() };
  for (let step = 0; step < 24; step++) {
    world.time = 100 + (step * lane.trap!.period) / 24;
    const r3 = createRecordingRenderer3D(module.meta.view);
    for (const shape of r3.record({ render3d: solid.draw } as unknown as GameInstance).shapes()) seen.solid.add(`${step} ${JSON.stringify(shape)}`);
    const r = createRecordingRenderer(module.meta.view);
    flat.draw(r, HERE, null);
    for (const call of r.calls) seen.flat.add(`${step} ${JSON.stringify(call)}`);
  }
  return seen;
}
/** What is only in the first one. */
const more = (some: ReadonlySet<string>, others: ReadonlySet<string>) => [...some].filter((one) => !others.has(one)).length;

it.each(CASES)('draws its obstacles and all that floats on them, in 2D and in 3D: %s, %s', (_, kind, data) => {
  const world = createWorld(createRandom(5), 'vif', data.course);
  ensureRows(world, 400);
  const lanes = world.rows.filter((row): row is Lane => row.kind !== 'meadow' && row.trap?.kind === kind);
  expect(lanes.length).toBeGreaterThan(0);
  // Some obstacles are made of rows that are not alike: a wall, then what goes between two walls.
  const floating = lanes.find(({ items }) => items.length > 0);
  for (const lane of new Set([lanes[0], floating ?? lanes[0]])) {
    const all = pictures(data, lane);
    if (!PLAIN.includes(kind)) {
      const bare = pictures({ ...data, obstacles: { ...(data.obstacles ?? FIRST), [kind]: { solid: () => {}, flat: () => {} } } }, lane);
      for (const view of ['solid', 'flat'] as const) expect(more(all[view], bare[view]), `${view}: more than nothing`).toBeGreaterThan(0);
    }
    lane.items.forEach((item, i) => {
      const without = pictures(data, { ...lane, items: lane.items.filter((other) => other !== item) });
      for (const view of ['solid', 'flat'] as const) expect(more(all[view], without[view]), `${view}: what floats, ${i}`).toBeGreaterThan(0);
    });
  }
});
