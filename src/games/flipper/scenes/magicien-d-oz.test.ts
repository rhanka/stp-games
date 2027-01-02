import { describe, expect, it } from 'vitest';
import { compile, createSim } from '../physics';
import { createRound } from '../rules';
import table from '../tables/magicien-d-oz';
import { play } from '../testing/check';
import { arrived, heel, wheat } from './magicien-d-oz.journey';

describe.each(['calm', 'classic', 'quick'] as const)('The Silver Shoes at %s', (level) => {
  it('repels first, attracts in reverse order, and restarts after Kansas', () => {
    const world = compile(table, level);
    const round = createRound(world, 17);
    const { sim } = round;
    const { p1, p2, p3, home } = table.parts;
    const hit = (id: string, type: string) => () => sim.events.some((e) => e.id === id && e.type === type);
    const wait = (done: () => boolean, limit = 280) => {
      for (let i = 0; i < limit && !done(); i++) round.update();
      expect(done()).toBe(true);
    };
    const shot = (x: number, z: number, vx: number, vz: number) => {
      sim.balls.length = 0;
      sim.events.length = 0;
      return sim.add({ x, z, vx, vz });
    };
    const visit = (id: 'p1' | 'p2' | 'p3') => {
      const [x, z] = table.parts[id].at;
      shot(x, z + 0.695, 0, -11);
      wait(hit(id, 'pass'), 12);
    };
    const force = (expected: number) => {
      for (const { at: [x, z] } of [p1, p2, p3]) {
        const probe = createSim(world, 1);
        for (const zone of world.zones) probe.set(zone.part.id, sim.on[zone.part.index]);
        const ball = probe.add({ x: x + 0.75, z, vx: 0, vz: 0 });
        probe.step();
        expect(ball.vx / (world.level.pace / 60)).toBeCloseTo(expected, 1);
      }
    };
    force(6.5);
    visit('p2');
    for (let i = 0; i < 5; i++) {
      round.update();
      expect(hit('p2', 'pass')()).toBe(false);
    }
    visit('p1');
    visit('p3');
    expect(round.step).toBe(1);
    force(0);
    const [[a, b], [c, d]] = world.byId.shoes.def.p!;
    const shoes = level === 'calm' ? 1 : 2;
    for (let i = 0; i < shoes; i++) {
      shot((a + c) / 2 + 0.82, (b + d) / 2, -18, 0);
      wait(hit('shoes', 'hit'), 30);
    }
    shot(-2.25, 9.5, 0, -29);
    wait(() => round.step === 2, 360);
    force(-6);
    visit('p2');
    expect(round.wants('p3')).toBe(true);
    visit('p3');
    visit('p2');
    visit('p1');
    expect(round.step).toBe(3);
    force(0);
    const [x, z] = home.at;
    const first = shot(x, z + 0.76, 0, -12);
    wait(hit('home', 'catch'));
    const inside = sim.add({ x, z, vx: 0, vz: 0 });
    round.update();
    expect(inside.hole).toBeFalsy();
    expect(first.hole?.part.id).toBe('home');
    sim.balls.splice(sim.balls.indexOf(inside), 1);
    if (level === 'quick') {
      wait(hit('home', 'leave'));
      shot(x, z + 0.76, 0, -12);
      wait(hit('home', 'catch'));
    }
    shot(3.59, 6.91, 0, -12);
    wait(() => round.told);
    expect(round.over).toBe(false);
    const reserves = round.balls;
    round.save = 1;
    const saved = shot(-0.4, 20.8, 0, 18);
    expect(round.save).toBeGreaterThan(0);
    wait(() => !saved.live);
    expect(round.balls).toBe(reserves);
    wait(() => round.step === 0, 3600);
    expect(round.over).toBe(false);
    force(6.5);
  });

  it('lets natural robot rounds drain through the opening', () => {
    const world = compile(table, level);
    for (const player of ['child', 'adult', 'fan'] as const) {
      for (let seed = 0; seed < 12; seed++) {
        expect(play(world, player, seed), `${player} ${seed}`).toMatchObject({ ended: true, stuck: 0, bySides: 0 });
      }
    }
  });
});

it('closes the heels three times and reveals one strip of wheat with each click', () => {
  expect([-1, 0.3, 0.6, 0.9, 10].map(wheat)).toEqual([0, 1, 2, 3, 3]);
  expect([0.15, 0.45, 0.75].map(heel)).toEqual([1, 1, 1]);
  expect([0.3, 0.6].map(heel)).toEqual([0, 0]);
  expect(arrived(1)).toBe(1);
});
