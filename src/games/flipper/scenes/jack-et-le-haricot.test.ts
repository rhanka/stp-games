import { describe, expect, it } from 'vitest';
import { sideWatch } from '../../../../docs/design/pinball/sides.mjs';
import { compile } from '../physics';
import { createRound } from '../rules';
import table from '../tables/jack-et-le-haricot';
import { play } from '../testing/check';
import { lostOn, seats, UNDER } from '../testing/steel';
import { createView3D } from '../view3d';
import { jackTable } from './jack-et-le-haricot';
import { fold, growth } from './jack-et-le-haricot.journey';

describe.each(['calm', 'classic', 'quick'] as const)('Jack at %s', (level) => {
  it('counts the three arrivals and the three different shots in order', () => {
    const round = createRound(compile(table, level), 1);
    const { sim } = round;
    round.balls = 5; // Leave a ball for the finale after deliberately draining all three returns.
    const wait = (done: () => boolean, limit = 420) => {
      for (let i = 0; i < limit && !done(); i++) round.update();
      expect(done()).toBe(true);
    };
    const shot = (x: number, z: number, vz: number, vx = 0) => {
      sim.balls.length = 0;
      return sim.add({ x, z, vx, vz });
    };
    const event = (id: string, type: string) => sim.events.some((e) => e.id === id && e.type === type);
    const armed = (id: string) => sim.on[sim.world.byId[id].index];
    const [[a, b], [c, d]] = sim.world.byId.cow.def.p!;
    shot((a + c) / 2 + 0.82, (b + d) / 2, 0, -18);
    wait(() => event('cow', 'hit'), 30);
    shot(0, 10.38, -12);
    wait(() => round.step === 1, 30);

    const climb = (goal: string, pull: number) => {
      expect(armed(goal)).toBe(true);
      expect(round.wants('stalk')).toBe(true);
      expect(sim.feel.pull).toBe(pull);
      const ball = shot(-2.25, 9.5, -29);
      const sides = sideWatch(sim);
      let sideLosses = 0;
      for (let i = 0; i < 600 && ball.live; i++) {
        round.update();
        sideLosses += sides();
      }
      expect(round.wants(goal)).toBe(true);
      expect(ball.live).toBe(false);
      expect(sideLosses).toBe(0);
      expect(armed(goal)).toBe(true);
    };

    const { at: [x, z] } = table.parts.purse;
    const purse = () => shot(x, z + 0.85, -12);
    const early = purse();
    wait(() => early.hole?.part.id === 'purse');
    expect(round.wants('stalk')).toBe(true);
    climb('purse', 0.82);
    const gold = purse();
    wait(() => round.step === 2);
    expect(armed('purse')).toBe(false);
    expect(gold.hole?.part.id).toBe('purse');
    wait(() => event('purse', 'leave'));
    expect(gold.vx).toBeGreaterThan(0);
    expect(gold.vz).toBeGreaterThan(0);

    const kick = () => shot(0.55, 8, -13);
    kick();
    wait(() => event('egg', 'hit'), 75);
    expect(round.wants('stalk')).toBe(true);
    climb('egg', 0.94);
    const eggBall = kick();
    wait(() => round.step === 3);
    expect(eggBall.vz).toBeGreaterThan(0);
    expect(armed('egg')).toBe(false);

    shot(1, 7.1, -18);
    wait(() => event('harp', 'pass'), 45);
    expect(round.wants('stalk')).toBe(true);
    climb('harp', 1.04);
    shot(1, 5.28, 12);
    wait(() => event('harp', 'pass'), 45);
    shot(0, 13, 0);
    wait(() => event('harp', 'spin'), 90);
    expect(round.wants('harp')).toBe(true);
    shot(1, 7.12, -17);
    wait(() => round.told);
    expect(round.over).toBe(false);
    expect(round.final).toBeGreaterThan(0);
    wait(() => round.step === 0 || round.over, 3200);
    expect(round.over).toBe(false);
    expect(round.step).toBe(0);
    expect(armed('harp')).toBe(false);
  });

  it('ends natural rounds without a stopped ball or a side loss', () => {
    const world = compile(table, level);
    for (const player of ['child', 'adult'] as const) {
      for (let seed = 0; seed < 12; seed++) {
        expect(play(world, player, seed), `${player} ${seed}`).toMatchObject({ ended: true, stuck: 0, bySides: 0 });
      }
    }
  });
});

it('grows through all three climbs and folds only the rear vine over 650 ms', () => {
  expect([0, 1, 2, 3].map((step) => growth({ step, since: 1, told: -1 }))).toEqual([0.15, 0.15 + 0.85 / 3, 0.15 + 2 / 3 * 0.85, 1]);
  expect([-1, 0, 0.325, 0.65].map((told) => fold({ told, step: 3, since: 1 }))).toEqual([0, 0, 0.5, 1]);
});

it('keeps the steel visible against the field and wood from every seat', () => {
  const world = compile(table);
  const scenery = jackTable(world);
  const round = createRound(world, 1);
  const view = createView3D(round, () => scenery);
  expect(lostOn(scenery.mood, table.id, UNDER['jack-et-le-haricot'], seats(view), undefined, scenery.floorRGB)).toEqual([]);
});
