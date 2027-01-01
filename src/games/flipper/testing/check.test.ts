/** The validator on every table, with fewer balls than `node docs/design/pinball/check.mjs`, which stays the full check. */
import { describe, expect, it } from 'vitest';
import { AXIS, compile, createSim, PIVOT } from '../physics';
import { TABLE_NAMES, TABLES } from '../tables';
import type { Table } from '../tables/types';
import { checkData, launch, play, rain, sideWatch, statesOf, unreached } from './check';

describe.each(TABLE_NAMES)('%s', (name) => {
  const world = compile(TABLES[name], 'classic');

  it('has only names that exist, and goals that can count', () => {
    expect(checkData(TABLES[name])).toEqual([]);
  });
  it('gets a ball from the launcher to the flippers at every step, whatever the pull', () => {
    expect(launch(world, 6)).toEqual([]);
  });
  it('gives back the balls put down on it, at every step', () => {
    for (const state of statesOf(world)) {
      const { drops, kept } = rain(world, state, 40);
      expect(drops, state.name).toBeGreaterThan(80);
      expect(kept, state.name).toEqual([]);
    }
  });
  it('lets a flipper reach every goal', () => {
    expect(unreached(world)).toEqual([]);
  });
  it('ends its rounds, without any ball stopped or lost by the sides', () => {
    for (const seed of [0, 1]) expect(play(world, 'adult', seed)).toMatchObject({ ended: true, stuck: 0, bySides: 0 });
  });
});

describe('sees what is wrong', () => {
  const table = TABLES['treasure-island'];
  const changed = (more: Partial<Table>): Table => ({ ...table, ...more });

  it('a name that does not exist, a goal that cannot count', () => {
    const story = [{ id: 'one', goals: [{ id: 'nobody' }, { id: 'crossing' }], on: ['ghost'] }];
    expect(checkData(changed({ story }))).toEqual(['step one: unknown ghost', 'step one: unknown nobody', 'step one: crossing needs a `by`']);
  });
  it('a corner that holds a ball', () => {
    const world = compile(changed({ walls: [...table.walls!, { p: [[-1.6, 8], [-0.4, 9], [0.8, 8]] }] }));
    expect(rain(world, statesOf(world)[0], 40).kept).not.toEqual([]);
  });
  it('a ball lost by a side, and not one that a flipper throws into a corner once it is between them', () => {
    const fall = (ball: { x: number; z: number; vx: number; vz: number }, thrown = false) => {
      const sim = createSim(compile(table), 1);
      const sides = sideWatch(sim);
      let [lost, count] = [NaN, 0];
      const b = sim.add(ball);
      for (let i = 0; i < 300 && sim.balls.length; i++) {
        sim.step();
        if (thrown && b.z > 20) { // what the tip of a flipper did in a round of the child
          [b.vx, b.vz] = [-26, 6];
          thrown = false;
        }
        count += sides();
        for (const e of sim.events) if (e.type === 'lost') lost = e.x - AXIS;
      }
      return { lost, count };
    };
    // Put down under the ledge of the left side.
    expect(fall({ x: -4.5, z: PIVOT.z - 0.2, vx: 0, vz: 5 }).count).toBe(1);
    const thrown = fall({ x: AXIS, z: PIVOT.z - 0.6, vx: 0, vz: 20 }, true);
    expect(thrown.lost).toBeLessThan(-PIVOT.x);
    expect(thrown.count).toBe(0);
  });
  it('a goal behind a wall', () => {
    const world = compile(changed({ walls: [...table.walls!, { p: [[-5, 11.5], [4.2, 11.5]] }] }));
    expect(unreached(world)).toContain('ship: no way to crossing');
  });
});
