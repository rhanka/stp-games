import { describe, expect, it } from 'vitest';
import { sideWatch } from '../../../../docs/design/pinball/sides.mjs';
import { ENDED } from '../motion';
import { compile } from '../physics';
import { createRound } from '../rules';
import table from '../tables/momotaro';
import { play } from '../testing/check';
import { lostOn, seats, UNDER } from '../testing/steel';
import { createView3D } from '../view3d';
import { CUPS, friendPose, type FriendPose, PARTY, RELEASES, treasureX } from './momotaro.journey';
import { momotaroTable } from './momotaro';

const LEVELS = ['calm', 'classic', 'quick'] as const;

describe.each(LEVELS)('Momotarō on %s', (level) => {
  it('counts the cups in order and releases from each open mouth on its own line', () => {
    const round = createRound(compile(table, level), 1);
    const { sim } = round;
    sim.balls.length = 0;
    const update = (until: () => boolean, limit = 150) => {
      round.update();
      for (let i = 1; i < limit && !until(); i++) round.update();
      expect(until()).toBe(true);
    };
    const press = (id: 'bamboo' | 'gate') => {
      const [[a, b], [c, d]] = sim.world.byId[id].def.p!;
      const [x, z] = [(a + c) / 2, (b + d) / 2] as const;
      const length = Math.hypot(c - a, d - b);
      const side = id === 'bamboo' ? -1 : 1;
      const [dx, dz] = [(b - d) * side / length, (c - a) * side / length];
      sim.balls.length = 0;
      sim.add({ x: x + dx * 0.93, z: z + dz * 0.93, vx: -dx * 18, vz: -dz * 18 });
      update(() => sim.events.some((event) => event.type === 'hit' && event.id === id));
    };
    const hits = level === 'calm' ? 1 : 2;
    expect(round.left[0].count).toBe(hits);
    for (let i = 0; i < hits; i++) press('bamboo');
    sim.balls.length = 0;
    sim.add({ x: table.parts.peach.at[0], z: table.parts.peach.at[1] + 0.85, vz: -12 });
    update(() => round.step === 1);

    const catchIn = (i: number) => {
      const { id, at: [x, z], r, out } = CUPS[i];
      sim.balls.length = 0;
      const ball = sim.add({ x, z: z + r + 0.12, vz: -12 });
      update(() => ball.hole?.part.id === id);
      expect(ball.wait).toBeGreaterThan(0.7);
      expect(ball.vx).toBe(0);
      expect(ball.vz).toBe(0);
      const second = sim.add({ x, z: z + r + 0.12, vz: -12 });
      for (let tick = 0; tick < 5; tick++) round.update();
      expect(second.hole).toBeNull();
      expect(ball.hole?.part.id).toBe(id);
      sim.balls.splice(sim.balls.indexOf(second), 1);
      // Even the last cup keeps this ball until the normal release after the step switches.
      update(() => ball.hole === null);
      expect(sim.events.some((event) => event.type === 'leave' && event.id === id)).toBe(true);
      expect(Math.hypot(ball.vx, ball.vz)).toBeCloseTo(11, 0);
      expect(Math.sign(ball.vx)).toBe(Math.sign(out[0]));
      expect(ball.vz).toBeGreaterThan(0);
      const [[[ax, az], [bx, bz]]] = RELEASES[i];
      expect((bx - ax) / (bz - az)).toBeCloseTo(out[0] / out[1], 8);
    };
    catchIn(2);
    expect(round.wants('dog')).toBe(true);
    catchIn(0);
    catchIn(0);
    expect(round.wants('monkey')).toBe(true);
    catchIn(1);
    expect(round.wants('bird')).toBe(true);
    catchIn(2);
    expect(round.step).toBe(2);
    expect(CUPS.some(({ id }) => sim.on[sim.world.byId[id].index])).toBe(false);

    press('gate');
    expect(round.step).toBe(2);
    expect(round.wants('west')).toBe(true);
    sim.balls.length = 0;
    sim.add({ x: -4.53, z: 7.15, vz: -16 });
    update(() => round.wants('gate'));
    press('gate');
    expect(round.step).toBe(3);

    sim.balls.length = 0;
    const chest = sim.add({ x: -1.3, z: 6.37, vz: -14 });
    update(() => chest.hole?.part.id === 'chest');
    expect(round.wants('road')).toBe(true);
    sim.balls.length = 0;
    const ball = sim.add({ x: 1.62, z: 9.5, vz: -28 });
    update(() => ball.rail?.part.id === 'road');
    update(() => round.told, 360);
    expect(round.over).toBeFalsy();
    expect(ball.live).toBe(true);
  });

  it('lets natural rounds drain between the moving tips', () => {
    const world = compile(table, level);
    for (let seed = 0; seed < 12; seed++) {
      expect(play(world, 'child', seed), String(seed)).toMatchObject({ ended: true, stuck: 0, bySides: 0 });
    }
    // Let the real rail return run out without a flip.
    const round = createRound(world, 7);
    const { sim } = round;
    sim.balls.length = 0;
    const ball = sim.add({ x: 1.62, z: 9.5, vz: -28 });
    const sides = sideWatch(sim);
    let lost = 0;
    let rode = false;
    for (let i = 0; i < 600 && ball.live; i++) {
      sim.step();
      rode ||= ball.rail?.part.id === 'road';
      lost += sides();
    }
    expect(rode).toBe(true);
    expect(ball.live).toBe(false);
    expect(lost).toBe(0);
  });
});

it('keeps the steel visible against the river and its banks from every seat', () => {
  const world = compile(table);
  const scenery = momotaroTable(world);
  const view = createView3D(createRound(world, 1), () => scenery);
  expect(lostOn(scenery.mood, table.id, UNDER.momotaro, seats(view), undefined, scenery.floorRGB)).toEqual([]);
});

it('stages each arrival, the whole crossing and a return outside the playfield', () => {
  const pose: FriendPose = { x: 0, z: 0, direction: 0, gait: 0 };
  const served = new Set<string>();
  const view = { step: 0, since: 0, told: -1, left: (id: string) => +!served.has(id), reached: () => 0.4 };
  const where = (index: number) => {
    expect(friendPose(view, index, pose)).toBe(true);
    expect(pose.z).toBeLessThan(-1.2);
    return { ...pose };
  };
  expect(friendPose(view, 0, pose)).toBe(false);
  view.step = 1;
  where(0);
  expect(friendPose(view, 1, pose)).toBe(false);
  served.add('dog');
  expect(where(1).gait).not.toBe(0);
  expect(friendPose(view, 2, pose)).toBe(false);
  served.add('monkey');
  expect(where(2).gait).not.toBe(0);
  expect(friendPose(view, 3, pose)).toBe(false);

  view.step = 2;
  const arrived = where(3);
  view.since = 1.35;
  const near = PARTY.map((_, i) => where(i));
  expect(near[3].x).toBeGreaterThan(arrived.x);
  view.since = 2.4;
  for (let i = 0; i < PARTY.length; i++) {
    const walking = where(i);
    expect(walking.x).toBeGreaterThan(near[i].x);
    expect(walking.gait).not.toBe(0);
  }
  view.since = ENDED;
  const far = PARTY.map((_, i) => where(i));
  expect(far.every((p) => p.gait === 0)).toBe(true);
  const treasure = treasureX(view);
  view.step = 3;
  view.told = 1.2;
  expect(treasureX(view)).toBeLessThan(treasure);
  expect(where(0).x).toBeLessThan(far[0].x);
  view.told = ENDED;
  expect(PARTY.map((_, i) => where(i)).map(({ x, z, gait }) => ({ x, z, gait }))).toEqual(
    near.map(({ x, z, gait }) => ({ x, z, gait })),
  );
});
