// The time limits stop a round only when the game says that it is at rest: never in the middle of a move.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Action } from '../../core/contract';
import { advance, createTestContext, press } from '../../core/testing';
import { progress } from './progress';
import type { World } from './rules';
import { module } from './testing';
import * as rules from './rules';

const STEP = 1 / 60;
const meadow = (part: Partial<rules.Meadow> = {}): rules.Meadow =>
  ({ kind: 'meadow', blocks: Array<0>(rules.COLUMNS).fill(0), trail: 4, ice: false, spring: -1, lantern: -1, ...part });
const lane = (part: Partial<rules.Lane>): rules.Lane => ({ kind: 'path', velocity: 0, loop: 24, items: [], ice: false, belt: false, haste: 1, ...part });

/** A round whose second row is chosen here. */
function open(row: rules.Row) {
  progress.introduced = true;
  let world!: World;
  const { createWorld } = rules;
  const spy = vi.spyOn(rules, 'createWorld').mockImplementation((...init) => (world = createWorld(...init)));
  const game = module.create(createTestContext({ meta: module.meta }));
  spy.mockRestore();
  world.rows[0] = meadow({ ice: row.ice });
  world.rows[1] = row;
  world.rows[2] = meadow();
  advance(game, STEP);
  expect(game.atRest!(), 'at the start').toBe(true);
  return { game, world };
}

/** Steps from an input to the next rest, at every one of which the hero must be still on a meadow. */
function untilRest({ game, world }: ReturnType<typeof open>, action: Action): number {
  press(game, action);
  let steps = 0;
  for (; !game.atRest!(); steps++) {
    expect(steps).toBeLessThan(900);
    game.update(STEP);
  }
  expect(world.hog.hop).toBeNull();
  expect(rules.rowAt(world, world.hog.row).kind).toBe('meadow');
  return steps * STEP;
}

beforeEach(() => progress.erase());

it('is at rest again only once a hop has landed', () => {
  const round = open(meadow());
  expect(untilRest(round, 'up')).toBeGreaterThanOrEqual(rules.HOP_TIME - 1e-6);
  expect(round.world.hog.row).toBe(1);
});

it('never cuts the flight from a spring', () => {
  const round = open(meadow({ spring: 4 }));
  round.world.rows[3] = meadow();
  expect(untilRest(round, 'up')).toBeGreaterThanOrEqual(rules.HOP_TIME + rules.SPRING_TIME - 1e-6);
  expect(round.world.hog.row).toBe(3);
});

it('never cuts a slide on ice', () => {
  const round = open(meadow({ ice: true }));
  expect(untilRest(round, 'right')).toBeGreaterThanOrEqual(rules.SLIDE_TIME - 1e-6);
  expect(round.world.hog.x).toBe(6);
});

it('never cuts a flight under a kite', () => {
  const round = open(meadow({ gift: { kind: 'kite', column: 4 } }));
  expect(untilRest(round, 'up')).toBeGreaterThanOrEqual(rules.HOP_TIME + rules.FLIGHT.least - 1e-6);
  expect(round.world.tally.flights).toBe(1);
  expect(round.world.hog.row).toBeGreaterThanOrEqual(1 + rules.FLIGHT.rows);
});

it('never cuts a giant, nor its minute once it has begun', () => {
  const round = open(meadow({ gift: { kind: 'seed', column: 4 } }));
  expect(untilRest(round, 'up')).toBeGreaterThanOrEqual(rules.HOP_TIME + rules.GIANT.time - 1e-6);
  expect(round.world.tally.giants).toBe(1);

  const game = module.create(createTestContext({ meta: module.meta, options: { jeu: 'geant' } }));
  advance(game, 1);
  expect(game.atRest!(), 'before the first hop').toBe(true);
  press(game, 'up');
  for (let time = STEP; time < rules.GIANT.round - 1; time += STEP) {
    game.update(STEP);
    expect(game.atRest!()).toBe(false);
  }
});

const wide = { at: 7, size: 6, cargo: 0 } as const; // centred on column 4
it.each([
  ['a belt', lane({ belt: true })],
  ['a log', lane({ kind: 'stream', items: [{ ...wide, dive: null }] })],
  ['a back that dives', lane({ kind: 'stream', items: [{ ...wide, dive: { period: 8, at: 0 } }] })],
])('is never at rest on %s', (_, row) => {
  const { game, world } = open(row);
  press(game, 'up');
  for (let time = 0; time < 2; time += STEP) {
    expect(game.atRest!()).toBe(false);
    game.update(STEP);
  }
  expect([world.hog.row, world.end]).toEqual([1, null]);
});

it('waits for the finger to leave the screen, and for the answer to a chosen hero', () => {
  const { game } = open(meadow());
  game.input({ type: 'pointer', phase: 'down', x: 180, y: 200 });
  advance(game, 1);
  expect(game.atRest!()).toBe(false);
  game.input({ type: 'pointer', phase: 'cancel', x: 180, y: 200 });
  expect(game.atRest!()).toBe(true);

  progress.erase();
  const first = module.create(createTestContext({ meta: module.meta }));
  expect(first.atRest!(), 'while the heroes are shown').toBe(true);
  press(first, 'up');
  expect(first.atRest!()).toBe(false);
  advance(first, STEP);
  expect(first.atRest!()).toBe(true);
});
