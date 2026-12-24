import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { isActing, omenOf } from '../../core/rhythm';
import { STEP } from '../../core/testing';
import {
  carry, COLUMNS, createWorld, cycleOf, ensureRows, HOP_TIME, hopTarget, isStruck, type Lane, logAt, type Meadow, requestHop, type Row, stepWorld, trapAhead, type World,
} from './rules';
import { leapAt, makeTrap, type TrapKind } from './traps';
import { en, fr } from './texts';
import { WORLDS } from './worlds';

const PACES = ['calme', 'vif'] as const;
const KINDS = WORLDS.flatMap(({ course }) => course.traps ?? []);
const free: Meadow = { kind: 'meadow', trail: 4, blocks: Array<0>(COLUMNS).fill(0), ice: false, spring: -1, lantern: -1 };
const lanesOf = (kind: TrapKind, seed = 1, pace: (typeof PACES)[number] = 'calme', gentle = true) => makeTrap(createRandom(seed), kind, { pace, haste: 1, level: 0.5, gentle });

function worldWith(...lanes: Lane[]): World {
  const world = createWorld(createRandom(1), 'calme');
  const rows: Row[] = [free, ...lanes, free];
  world.rows.splice(0, world.rows.length, ...rows);
  return world;
}
const run = (world: World, seconds: number) => {
  for (let i = Math.round(seconds / STEP); i > 0; i--) stepWorld(world, STEP);
};

describe('the obstacles of each world', () => {
  it.each(WORLDS.map((data) => [data.id, data] as const))('come alone and slowly before row 25, then often, and are named in both languages: %s', (_, { course, texts, traps }) => {
    expect(course.traps).toHaveLength(2);
    for (const kind of course.traps!) for (const words of [texts.fr, texts.en]) expect(words.traps[kind]!.length, words.traps[kind]).toBeLessThanOrEqual(38);
    for (const kind of course.traps!) expect(Boolean(traps[kind]), kind).toBe(kind !== 'waves' && kind !== 'gusts');
    const times = new Map<string, number>();
    for (const pace of PACES) {
      for (let seed = 1; seed <= 60; seed++) {
        const world = createWorld(createRandom(seed), pace, course);
        ensureRows(world, 220);
        const kinds = world.rows.map((row) => (row.kind === 'meadow' ? undefined : row.trap?.kind));
        for (const kind of course.traps!) {
          const at = kinds.indexOf(kind);
          expect(at, `${kind}, ${pace}, seed ${seed}`).toBeGreaterThan(0);
          expect(at, `${kind}, ${pace}, seed ${seed}`).toBeLessThan(25);
          expect(world.rows[at - 1].kind).toBe('meadow');
          const end = world.rows.findIndex((row, i) => i > at && row.kind === 'meadow');
          expect(kinds.slice(at, end).every((other) => other === kind)).toBe(true);
          times.set(kind, (times.get(kind) ?? 0) + kinds.filter((other, i) => other === kind && kinds[i - 1] !== kind).length);
        }
      }
    }
    // Again and again after that: each of them about every forty rows.
    for (const [kind, all] of times) expect(all / 120, kind).toBeGreaterThan(5);
  });

  it('are ten, all different, and never in the minute of a giant', () => {
    expect(new Set(KINDS).size).toBe(10);
    const world = createWorld(createRandom(3), 'vif', WORLDS[0].course, 'geant');
    ensureRows(world, 200);
    expect(world.rows.some((row) => row.kind !== 'meadow' && row.trap)).toBe(false);
  });

  it.each(KINDS)('warns for more than a second before it acts, and keeps the cycle of the traffic: %s', (kind) => {
    for (const pace of PACES) {
      for (let seed = 1; seed <= 20; seed++) {
        for (const [i, lane] of makeTrap(createRandom(seed), kind, { pace, haste: 1.1, level: 1, gentle: false }).entries()) {
          const trap = lane.trap!;
          expect(cycleOf(lane) / trap.period).toBeCloseTo(Math.round(cycleOf(lane) / trap.period), 9);
          // A ball is seen from the top of its slope.
          if (trap.strikes && (kind !== 'rollers' && kind !== 'slants' || trap.top)) expect(trap.warn).toBeGreaterThan(1.1);
          if (kind === 'rollers' || kind === 'slants') expect(trap.top).toBe(i === 2);
          for (const { at } of trap.cells) {
            expect(isActing(trap, at, at + 0.01)).toBe(true);
            if (trap.warn > 0) expect(omenOf(trap, at, at - 0.01)).toBeGreaterThan(0.9);
          }
        }
      }
    }
  });
});

describe('what they do', () => {
  it('opens and shuts its gates, and never on the hero', () => {
    const [lane] = lanesOf('gates');
    const { cells, period, hot } = lane.trap!;
    const [{ column, at }] = cells;
    expect(hopTarget(lane, column, 'up', at + 0.1)).toBeNull();
    expect(hopTarget(lane, column, 'up', at + hot + 0.1)).toBe(column);
    const wall = Array.from({ length: COLUMNS }, (_, x) => x).filter((x) => !cells.some((cell) => cell.column === x));
    for (let time = 0; time < 24; time += 0.5) for (const x of wall) expect(hopTarget(lane, x, 'up', time)).toBeNull();
    const world = worldWith(lane);
    world.hog.x = column;
    world.time = at + hot + 0.1;
    expect(requestHop(world, 'up')).toBe('started');
    run(world, period * 2);
    expect([world.end, world.hog.row, world.hog.x]).toEqual([null, 1, column]);
    // It leaves whenever it likes.
    expect(requestHop(world, 'up')).toBe('started');
  });

  it('pushes by one whole column with each gust, and only then', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const [lane] = lanesOf('gusts', seed);
      const { cells: [{ at }], hot, period, way } = lane.trap!;
      expect(carry(lane, at + hot, at + period)).toBeCloseTo(0);
      expect(carry(lane, at - 0.5, at + hot)).toBeCloseTo(way);
      expect(carry(lane, at, at + 3 * period)).toBeCloseTo(3 * way);
      const world = worldWith({ ...lane, items: [] });
      world.time = at + hot + 0.2;
      requestHop(world, 'up');
      run(world, period);
      expect(world.hog.x).toBeCloseTo(4 + way, 3);
    }
  });

  it.each(['jets', 'waves', 'rollers', 'slants'] as const)('sends to rest whoever stays there, not whoever leaves in time: %s', (kind) => {
    const lanes = lanesOf(kind);
    const top = lanes[lanes.length - 1];
    const { cells: [{ column, at }], hot } = top.trap!;
    const x = Math.max(0, column);
    const world = worldWith(top);
    world.hog.x = x;
    world.time = at + hot + 0.1;
    requestHop(world, 'up');
    run(world, 0.5);
    expect(world.end).toBeNull();
    const leaves = worldWith(top);
    Object.assign(leaves.hog, { row: 1, x });
    leaves.time = at + top.trap!.period - HOP_TIME - 0.1;
    requestHop(leaves, 'up');
    run(leaves, 1);
    expect(leaves.end).toBeNull();
    run(world, top.trap!.period);
    expect(world.end?.cause).toBe('cart');
  });

  it('lets nobody pass through a ball that comes down', () => {
    for (const kind of ['rollers', 'slants'] as const) {
      const lanes = lanesOf(kind);
      const [{ column, at }] = lanes[1].trap!.cells;
      const above = lanes[2].trap!.cells[0].column;
      for (let time = at - 1; time < at + 1; time += 0.02) {
        // On its way up, from under the ball to where it was, in one hop.
        if (kind === 'rollers' && !isStruck(lanes[1], column, time)) expect(isStruck(lanes[2], above, time) && isStruck(lanes[1], column, time - HOP_TIME) && time < at).toBe(false);
      }
      expect(at).toBeLessThan(lanes[2].trap!.cells[0].at + lanes[2].trap!.hot);
    }
  });

  it('keeps leaves in their column, carries under a crane and back, and has one bridge down at any time', () => {
    const [pads] = lanesOf('pads');
    for (const item of pads.items) for (const time of [0, 7, 30]) expect(logAt(pads, item.at - 3, time)).toBe(item);
    const [crane] = lanesOf('cranes');
    const { beat } = crane;
    expect(carry(crane, beat!.at, beat!.at + beat!.period)).toBeCloseTo(0);
    expect(Math.abs(carry(crane, beat!.at, beat!.at + beat!.period / 2))).toBeCloseTo(5);
    for (const pace of PACES) {
      const [bridge] = lanesOf('bridges', 2, pace, false);
      for (let time = 0; time < 24; time += 0.1) expect(bridge.items.some((item) => logAt(bridge, item.at - 3, time))).toBe(true);
    }
  });

  it('has one line of the rules in both languages', () => {
    for (const texts of [fr, en]) expect(texts.rules.some((rule) => /deux obstacles à lui|two obstacles of its own/.test(String(rule)))).toBe(true);
  });
});

it('shows the fish over each column while it strikes there, on both sides and at both paces', () => {
  for (const pace of PACES) {
    for (let seed = 1; seed <= 20; seed++) {
      const [{ trap }] = makeTrap(createRandom(seed), 'leaps', { pace, haste: 1.1, level: 1, gentle: false });
      for (const { column, at } of trap!.cells) expect(leapAt(trap!, at + trap!.hot / 2)!.column).toBeCloseTo(column, 6);
      const [{ at }] = trap!.cells;
      expect(leapAt(trap!, at - 0.01)).toBeNull();
    }
  }
});

it('says when the way in front of the hero closes, and when a gate is open', () => {
  const [gates] = lanesOf('gates');
  const { cells: [{ column, at }], hot } = gates.trap!;
  const world = worldWith(gates);
  world.hog.x = column;
  world.time = at + 0.1;
  expect(trapAhead(world)).toBe('busy');
  world.time = at + hot + 0.1;
  expect(trapAhead(world)).toBe('open');
  const [bridges] = lanesOf('bridges');
  const crossing = worldWith(bridges);
  const [{ at: place, dive }] = bridges.items;
  crossing.hog.x = place - 3;
  crossing.time = dive!.at + dive!.period - dive!.under! - 0.5;
  expect(trapAhead(crossing)).toBe('busy');
  for (const { trapNow } of [fr, en]) for (const text of Object.values(trapNow)) expect(text.length).toBeLessThanOrEqual(38);
});
