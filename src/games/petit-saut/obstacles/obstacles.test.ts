/** Every obstacle is drawn in both views, by its world or by the game, and so is everything that floats on its row. */
import { expect, it } from 'vitest';
import type { GameInstance } from '../../../core/contract';
import { createRandom } from '../../../core/random';
import { createRecordingRenderer } from '../../../core/testing';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import { createWorld, ensureRows, inShade, type Item, type Lane } from '../rules';
import { createStage } from '../stage';
import { module } from '../testing';
import { fr } from '../texts';
import { createFlatView, createPortraits } from '../view';
import { createView3D } from '../view3d';
import { WORLDS } from '../worlds';
import type { WorldData } from '../worlds/world';
import { FIRST } from './first';
import type { Flat, Obstacle, Solid } from './obstacle';

/** Leaves that are only made of what floats. */
const PLAIN = ['pads'];
/** Those that draw themselves what floats on them, or add something to it, and the two that look at the hero who stands on them. */
const OWN_FLOATS = ['cranes', 'bridges', 'parades', 'cracks', 'shades', 'gutters', 'signs'];
const WATCHES = ['gates', 'shades'];
const VIEWS = ['solid', 'flat'] as const;
const HERE = 20;

const CASES = WORLDS.flatMap((data) => (data.course.traps ?? []).map((kind) => [data.id, kind, data] as const));

const nothing = () => {};
/** The same obstacle, which receives a row that is changed: the view keeps the right one, and draws all that is its own. */
const changed = ({ solid, flat }: Obstacle, change: <T extends Solid | Flat>(row: T) => T): Obstacle => ({ solid: (row) => solid(change(row)), flat: (row) => flat(change(row)) });
/** It leaves out its drawing of one thing that floats, not the thing itself, with the shadow and the lamp that the view gives to it. */
const without = (item: Item) => <T extends Solid | Flat>(row: T): T => ({
  ...row,
  lane: { ...row.lane, items: row.lane.items.filter((other) => other !== item) },
  items: (draw?: (...values: unknown[]) => void, over?: (...values: unknown[]) => void) => {
    const but = (run?: (...values: unknown[]) => void) => run && ((...values: unknown[]) => (values.includes(item) ? nothing() : run(...values)));
    (row.items as (draw: unknown, over: unknown) => void)(but(draw), but(over));
  },
});
/** The hero is somewhere else. */
const alone = <T extends Solid | Flat>(row: T): T => ({ ...row, index: row.index + 100 });

/** Where the hero of `gates` or `shades` can stand at that moment: in a passage, or in the sun, away from every shadow. */
const spotOn = (lane: Lane, time: number): number => {
  if (lane.trap!.kind === 'gates') return lane.trap!.cells[0].column;
  const x = Array.from({ length: 81 }, (_, i) => i / 10).find((at) => !inShade(lane, at, time, -0.5));
  if (x === undefined) throw new Error(`no sun at ${time}`);
  return x;
};

/** What both views ask for, as text, over one period. `obstacle`: in the place of the real one; `on`: the hero stands on the lane, or it waits in front of it. */
function pictures(data: WorldData, lane: Lane, obstacle?: Obstacle, on = false): Record<(typeof VIEWS)[number], Set<string>> {
  const world = createWorld(createRandom(3), 'vif', data.course);
  ensureRows(world, 60);
  for (let i = HERE - 2; i < HERE + 12; i++) world.rows[i] = { ...world.rows[1], kind: 'meadow', blocks: Array(9).fill(0), trail: 4, ice: false, spring: -1, lantern: -1, gift: undefined } as (typeof world.rows)[number];
  world.rows[HERE + 1] = lane;
  world.hog.row = on ? HERE + 1 : HERE;
  if (on) world.hog.sun = 0.5;
  const shown = obstacle ? { ...data, obstacles: { ...(data.obstacles ?? FIRST), [lane.trap!.kind]: obstacle } } : data;
  const stage = createStage(world, () => 'herisson');
  const solid = createView3D(world, { data: shown, look: 'pixels', hero: 'herisson', hat: null, trail: () => null, stage, texts: fr, record: 0 });
  const flat = createFlatView(world, { data: shown, hero: () => 'herisson', hat: () => null, trail: () => null, stage, texts: fr, record: 0, portraits: createPortraits() });
  for (let i = 0; i < 60; i++) solid.follow(0.1);
  const seen = { solid: new Set<string>(), flat: new Set<string>() };
  for (let step = 0; step < 24; step++) {
    world.time = 100 + (step * lane.trap!.period) / 24;
    world.hog.x = on ? spotOn(lane, world.time) : 4;
    const r3 = createRecordingRenderer3D(module.meta.view);
    for (const shape of r3.record({ render3d: solid.draw } as unknown as GameInstance).shapes()) seen.solid.add(`${step} ${JSON.stringify(shape)}`);
    const r = createRecordingRenderer(module.meta.view);
    flat.draw(r, HERE, null);
    for (const call of r.calls) seen.flat.add(`${step} ${JSON.stringify(call)}`);
  }
  return seen;
}

it.each(CASES)('draws its obstacles, all that floats on them and what they do under the hero, in 2D and in 3D: %s, %s', (_, kind, data) => {
  const world = createWorld(createRandom(5), 'vif', data.course);
  ensureRows(world, 400);
  const lanes = world.rows.filter((row): row is Lane => row.kind !== 'meadow' && row.trap?.kind === kind);
  expect(lanes.length).toBeGreaterThan(0);
  const real = (data.obstacles ?? FIRST)[kind];
  // Some obstacles are made of rows that are not alike: a wall, then what goes between two walls.
  const floating = lanes.find(({ items }) => items.length > 0);
  for (const lane of new Set([lanes[0], floating ?? lanes[0]])) {
    const all = pictures(data, lane);
    /** Something is only in the first ones, in both views. */
    const more = (some: typeof all, others: typeof all, what: string) => {
      for (const view of VIEWS) expect([...some[view]].filter((one) => !others[view].has(one)).length, `${view}: ${what}`).toBeGreaterThan(0);
    };
    if (!PLAIN.includes(kind)) more(all, pictures(data, lane, { solid: nothing, flat: nothing }), 'more than nothing');
    lane.items.forEach((item, i) => {
      more(all, pictures(data, { ...lane, items: lane.items.filter((other) => other !== item) }), `what floats, ${i}`);
      if (OWN_FLOATS.includes(kind)) more(all, pictures(data, lane, changed(real!, without(item))), `its own drawing of what floats, ${i}`);
    });
    if (!WATCHES.includes(kind)) continue;
    more(pictures(data, lane, undefined, true), pictures(data, lane, changed(real!, alone), true), 'the hero who stands on it');
  }
});
