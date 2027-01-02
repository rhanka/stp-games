/** The validator on every table, with fewer balls than `node docs/design/pinball/check.mjs`, which stays the full check. */
import { describe, expect, it } from 'vitest';
import { sideWatch } from '../../../../docs/design/pinball/sides.mjs';
import { AXIS, compile, createSim, type Ball, LOWER, type Sim } from '../physics';
import { createRound } from '../rules';
import { TABLE_NAMES, TABLES } from '../tables';
import type { Table } from '../tables/types';
import { checkData, launch, play, rain, statesOf, unreached } from './check';
import { createRobot, PLAYERS } from './robot';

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
  it('a goal behind a wall', () => {
    const world = compile(changed({ walls: [...table.walls!, { p: [[-5, 11.5], [4.2, 11.5]] }] }));
    expect(unreached(world)).toContain('ship: no way to crossing');
  });
});

describe('counts the balls lost by a side, on Theseus', () => {
  const table = TABLES.theseus;
  /** The table with pieces of the left ledge taken away, by their number from the top: the only way to lose a ball by a side. */
  const broken = (...pieces: number[]) => {
    const world = compile(table);
    const gone = world.solids.filter((s) => pieces.some((i) => {
      const [[ax, az], [bx, bz]] = [LOWER.guide[i], LOWER.guide[i + 1]];
      return s.ax === ax && s.az === az && s.bx === bx && s.bz === bz;
    }));
    expect(gone).toHaveLength(pieces.length);
    for (const floor of world.floors) for (const cell of floor.cells) for (const s of gone) if (cell.includes(s)) cell.splice(cell.indexOf(s), 1);
    return world;
  };
  /** Lets a ball go, and follows it to the drain. */
  const follow = (sim: Sim, ball: Ball) => {
    const sides = sideWatch(sim);
    const way: { x: number; z: number }[] = [];
    let counted = 0;
    for (let i = 0; i < 900 && ball.live; i++) {
      sim.step();
      counted += sides();
      way.push({ x: ball.x, z: ball.z });
    }
    expect(ball.live).toBe(false);
    return { counted, way, at: (z: number) => way.find((p) => p.z >= z)! };
  };
  /** A ball at the end of the gangway: it rolls off the rail by itself. */
  const offTheShip = (sim: Sim) => {
    const rail = sim.world.byId.ship.rail!;
    const [x, y, z] = rail.pts.at(-4)!;
    return sim.add({ rail, i: rail.pts.length - 4, s: rail.s[rail.pts.length - 4], x, y, z, v: 5 });
  };

  it('one that rolls off the gangway of the ship into a hole of the left funnel', () => {
    const sim = createSim(broken(1, 2), 1);
    const { counted, at } = follow(sim, offTheShip(sim));
    expect(at(18.6).x).toBeLessThan(-3.15);
    expect(counted).toBe(1);
    // On the table as it is, the same ball comes to the flipper, and leaves by the opening.
    const whole = createSim(compile(table), 1);
    expect(follow(whole, offTheShip(whole)).counted).toBe(0);
  });
  it('one that comes down behind the slingshot', () => {
    const sim = createSim(broken(2), 1);
    const { counted, at } = follow(sim, sim.add({ x: -3.7, z: 13.4, vz: 2 }));
    expect(at(15.5).x).toBeLessThan(-3.18);
    expect(at(18.6).x).toBeLessThan(-3.15);
    expect(counted).toBe(1);
  });
  it('one that rolls down a raised flipper and over its pin', () => {
    const sim = createSim(broken(2), 1);
    sim.hold(0, true);
    for (let i = 0; i < 20; i++) sim.step();
    const { counted, way } = follow(sim, sim.add({ x: -1.9, z: 16.9 }));
    const over = way.filter(({ x, z }) => x > -3.15 && x < -1.8 && z < 18.3);
    expect(over.length).toBeGreaterThan(5); // it did roll on the flipper
    expect(counted).toBe(1);
  });
  it('one that crosses beside a tip and is between the tips at the next update', () => {
    const sim = createSim(compile(table), 1);
    const sides = sideWatch(sim);
    const [{ x, z, len, ux, uz }] = sim.flippers;
    const ball = sim.add({ x: x + len * ux - 0.4, z: z + len * uz - 0.05, vx: 42, vz: 18 });
    sides();
    // No step: the flipper itself would stop it. Only the crossing is asked here.
    Object.assign(ball, { x: ball.x + 0.7, z: ball.z + 0.3 });
    sides();
    sim.events.push({ type: 'lost', id: 'drain', x: ball.x, z: ball.z, speed: 0, ball });
    expect(sides()).toBe(1);
  });
  it('one that is put down and lost within one update', () => {
    const sim = createSim(compile(table), 1);
    const sides = sideWatch(sim);
    sim.add({ x: AXIS, z: 20.85, vz: 20 });
    sim.step();
    expect(sim.balls).toHaveLength(0);
    expect(sides()).toBe(1);
  });
  it('but not one that the tip of a flipper strikes after the opening, as in the round 86 of the child', () => {
    const round = createRound(compile(table), 1086);
    const act = createRobot(round.sim, PLAYERS.child, 86, round.wants);
    const sides = sideWatch(round.sim);
    let [counted, lost] = [0, NaN];
    let fastest = 0;
    for (let i = 0; i < 400 && Number.isNaN(lost); i++) {
      act();
      round.update();
      counted += sides();
      for (const b of round.sim.balls) if (b.z > 19.2) fastest = Math.min(fastest, b.vx);
      for (const e of round.sim.events) if (e.type === 'lost') lost = e.x;
    }
    expect(fastest).toBeLessThan(-20);
    expect(lost).toBeLessThan(-4); // in the corner, under the apron
    expect(counted).toBe(0);
  });
  it('none in the rounds of the child, calm, classic and quick', () => {
    for (const level of ['calm', 'classic', 'quick'] as const) {
      const world = compile(table, level);
      for (let seed = 0; seed < 12; seed++) expect(play(world, 'child', seed).bySides, `${level} ${seed}`).toBe(0);
    }
  });
});
