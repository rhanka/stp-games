import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, STEP } from '../../../core/testing';
import { moodOf } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { compile, LEVELS, type LevelName } from '../physics';
import { ORIGIN, UNIT } from '../place';
import { createRound } from '../rules';
import table from '../tables/hansel-and-gretel';
import { flatView, PARTS, solidView } from '../testing/parts';
import { lostOn, seats, UNDER } from '../testing/steel';
import { apart, DRAWN, drawn, loose, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { createView3D } from '../view3d';
import {
  BOLT_MID, cageLift, childCrossed, crossedCount, CRUMB, CRUST_MID, DUCK_BANK, DUCK_HOME, DUCK_MOUTH, duckPose,
  type Hansel, homeSettle, HOUSE, roofOpen, STALL, wantedCue, WEST_LANE,
} from './hansel-and-gretel.journey';
import { IRON } from './hansel-and-gretel.paint';

const open = (reducedMotion = false, level: LevelName = 'classic') => {
  const round = createRound(compile(table, level), 3, true);
  const scenery = PARTS[table.id].scene(round.sim.world);
  const view = createView3D(round, () => scenery);
  round.save = 99;
  const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
      round.update();
      view.see();
      view.update(STEP);
    }
  };
  const recorder = new RecordingRenderer3D({ width: 360, height: 592, reducedMotion });
  const mood = () => moodOf(recorder.record({ render3d: (r3) => view.render(r3, null) }).look!);
  const say = (...events: object[]) => {
    round.events.push(...(events as never[]));
    view.see();
    round.events.length = 0;
  };
  const go = (to: number) => {
    round.step = to;
    round.left = table.story[to].goals.map(({ id }) => ({ id, count: 1 }));
    say({ type: 'step', step: to });
  };
  const tellIt = () => {
    round.told = true;
    say({ type: 'step', step: 3 }, { type: 'told' });
  };
  return { round, sim: round.sim, view, step, mood, go, tellIt, floorRGB: scenery.floorRGB };
};

const hansel = (more: Partial<Hansel> = {}): Hansel => ({
  time: 1, pace: LEVELS.classic.pace, step: 0, since: 1e9, told: -1, age: () => 1e9, on: () => true, left: () => 0, riding: () => undefined, ...more,
});

describe('the light of each step', () => {
  it('shifts across the woodland night, gingerbread warmth, moonlit stream and Father’s dawn, and settles there', () => {
    const { view, go, mood, tellIt } = open();
    const lights = [mood()];
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
      const seen = new Set<number>();
      for (let i = 0; i < 200; i++) {
        view.update(STEP);
        if (i % 6 === 0) seen.add(mood().key.color[0]);
      }
      expect(seen.size, `step ${step}`).toBeGreaterThan(8);
      lights.push(mood());
      for (let i = 0; i < 60; i++) view.update(STEP);
      expect(mood()).toEqual(lights.at(-1));
    }
    const [wood, bread, free, stream, home] = lights.map(({ key }) => key);
    expect(bread.color[0]).toBeGreaterThan(wood.color[0]); // warmer gingerbread light
    expect(free.color[0]).toBeLessThan(bread.color[0]); // cooler cage chapter
    expect(stream.color[2]).toBeGreaterThan(bread.color[2]); // cooler moonlit stream
    expect(home.color[0]).toBeGreaterThan(stream.color[0]); // warm homecoming dawn
  });

  it('shows only its ends with reduced motion', () => {
    const { view, go, mood, tellIt } = open(true);
    const seen = new Set([mood().key.color[0]]);
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
      for (let i = 0; i < 30; i++) {
        view.update(STEP);
        seen.add(mood().key.color[0]);
      }
    }
    expect(seen.size).toBe(5);
  });

  it('keeps the ball of steel brighter or darker than what it rolls on, in each step, from every seat', () => {
    const { view, go, mood, floorRGB } = open();
    expect(floorRGB).toEqual([4, 9, 9]);
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      expect(lostOn(mood(), table.id, UNDER['hansel-et-gretel'], seats(view), undefined, floorRGB), `${step}`).toEqual([]);
    }
  });
});

describe('the two stacked locks, the duck and the homecoming', () => {
  it('keeps crust closed when hit too early during wood, then opens the wafer roof 70° in 0.35 s and requires 2 front hits in quick', () => {
    // Hit crust during step 0 (wood): door must stay closed and house must stay off.
    const { round, sim, step } = open();
    expect(round.step).toBe(0);
    expect(sim.on[sim.world.byId.crust.index]).toBe(true);
    expect(sim.on[sim.world.byId.house.index]).toBe(false);
    sim.balls.length = 0;
    sim.add({ x: CRUST_MID[0], z: CRUST_MID[1] + 0.55, vz: -24 });
    step(10);
    expect(sim.on[sim.world.byId.crust.index]).toBe(true);
    expect(sim.on[sim.world.byId.house.index]).toBe(false);

    // Roof leaf opening curve: 0 while closed, 0.5 at 0.175 s, 1 at 0.35 s.
    expect(roofOpen(hansel({ on: () => true }))).toBe(0);
    expect(roofOpen(hansel({ on: (id) => id !== 'crust', age: (id) => (id === 'crust' ? 0.175 : 1e9) }))).toBeCloseTo(0.5, 4);
    expect(roofOpen(hansel({ on: (id) => id !== 'crust', age: (id) => (id === 'crust' ? 0.4 : 1e9) }))).toBe(1);

    // Quick level requires two true front hits on crust and bolt before opening house / stall.
    const quick = open(false, 'quick');
    quick.round.step = 1;
    quick.round.left = [{ id: 'crust', count: 2 }, { id: 'house', count: 1 }];
    quick.sim.balls.length = 0;
    quick.sim.add({ x: CRUST_MID[0], z: CRUST_MID[1] + 0.55, vz: -24 });
    quick.step(8);
    expect(quick.sim.on[quick.sim.world.byId.crust.index]).toBe(true);
    expect(quick.round.left[0].count).toBe(1);
    quick.sim.balls.length = 0;
    quick.sim.add({ x: CRUST_MID[0], z: CRUST_MID[1] + 0.55, vz: -24 });
    quick.step(8);
    expect(quick.sim.on[quick.sim.world.byId.crust.index]).toBe(false);
    expect(quick.sim.on[quick.sim.world.byId.house.index]).toBe(true);
  });

  it('lifts the iron cage 0.85 on the second lock, fills both duck crossings in either order, and settles footprints in 0.6 s when told', () => {
    expect(cageLift(hansel({ step: 1, on: () => false }))).toBe(0);
    expect(cageLift(hansel({ step: 2, on: () => true }))).toBe(0);
    expect(cageLift(hansel({ step: 2, on: (id) => id !== 'bolt', age: (id) => (id === 'bolt' ? 0.175 : 1e9) }))).toBeCloseTo(0.5, 4);
    expect(cageLift(hansel({ step: 2, on: (id) => id !== 'bolt', age: (id) => (id === 'bolt' ? 0.4 : 1e9) }))).toBe(1);

    // Stream crossings work in either order, never counting west twice.
    expect(crossedCount(hansel({ step: 3, left: () => 1 }))).toBe(0);
    expect(crossedCount(hansel({ step: 3, left: (id) => (id === 'west' ? 0 : 1) }))).toBe(1);
    expect(crossedCount(hansel({ step: 3, left: (id) => (id === 'duck' ? 0 : 1) }))).toBe(1);
    expect(childCrossed(hansel({ step: 3, left: (id) => (id === 'west' ? 0 : 1) }), 0)).toBe(true);
    expect(childCrossed(hansel({ step: 3, left: (id) => (id === 'west' ? 0 : 1) }), 1)).toBe(false);
    expect(crossedCount(hansel({ step: 3, told: 0.2 }))).toBe(2);

    // White duck glides from right bank to Father's bank across the stream.
    const at: [number, number, number] = [0, 0, 0];
    duckPose(hansel({ time: 0, step: 0 }), at);
    expect(at[0]).toBeGreaterThan(DUCK_BANK[0] - 1);
    duckPose(hansel({ time: 0, step: 3, left: (id) => (id === 'west' ? 0 : 1) }), at);
    expect(at[0]).toBeLessThan(1.0);
    expect(at[0]).toBeGreaterThan(-0.5);
    duckPose(hansel({ time: 0, step: 3, told: 0.7 }), at);
    expect(at[0]).toBeCloseTo(DUCK_HOME[0], 3);
    expect(homeSettle(hansel({ told: 0.3 }))).toBeCloseTo(0.5, 4);
    expect(homeSettle(hansel({ told: 0.7 }))).toBe(1);

    // In 3D, opening crust swings the roof leaves and reveals houseCup; told shows the two home footprints.
    const { round, sim, view, go, step, tellIt } = open();
    const scene = openScene();
    step(2);
    const closedRoof = placed(view, scene).roofL[0];
    go(1);
    sim.set('crust', false);
    sim.set('house', true);
    round.left = [{ id: 'crust', count: 0 }, { id: 'house', count: 1 }];
    step(30);
    const openShown = placed(view, scene);
    expect(openShown.houseCup).toHaveLength(1);
    expect(openShown.crustL).toBeUndefined();
    expect(openShown.roofL[0][0]).not.toBeCloseTo(closedRoof[0], 1); // rotated around Z by 70°

    tellIt();
    step(40);
    expect(placed(view, scene).stepPrint).toHaveLength(2);
  });

  it('draws the cage rising in both views when the last bolt hit opens the stall', () => {
    const { round, sim, view } = open();
    const flat = flatView(round);
    const scene = openScene();
    const recorder = createRecordingRenderer({ width: 360, height: 592 });
    round.step = 2;
    round.left = [{ id: 'bolt', count: 1 }, { id: 'stall', count: 1 }];
    sim.set('crust', false);
    sim.set('bolt', true);
    sim.balls.length = 0;
    sim.add({ x: BOLT_MID[0], z: BOLT_MID[1] + 0.55, vz: -24 });
    const cage2D = () => {
      recorder.reset();
      flat.render(recorder, null);
      const bar = recorder.calls.find(({ method, args }) => method === 'poly' && (args[0] as readonly number[]).length === 8
        && IRON.slice(0, 3).every((c, i) => c === (args[1] as readonly number[])[i]));
      const points = bar?.args[0] as readonly number[] | undefined;
      return points && ((points[1] + points[5]) / 2 - ORIGIN.y) / UNIT;
    };
    const tick = (count: number) => {
      for (let i = 0; i < count; i++) {
        round.update();
        view.see();
        flat.see();
        view.update(STEP);
        flat.update(STEP);
      }
    };

    expect(cage2D()).toBeCloseTo(BOLT_MID[1]);
    tick(10);
    expect(sim.on[sim.world.byId.bolt.index]).toBe(false);
    expect(sim.on[sim.world.byId.stall.index]).toBe(true);
    const height = placed(view, scene).boltGate[0][7];
    expect(height).toBeGreaterThan(0);
    expect(height).toBeLessThan(0.85);
    expect(cage2D()).toBeCloseTo(BOLT_MID[1] - height);
    tick(23);
    expect(placed(view, scene).boltGate).toBeUndefined();
    expect(cage2D()).toBeUndefined();
  });

  it('carries each child one leg, with no jump on arrival and no ride in the woods', () => {
    const pose: [number, number, number] = [0, 0, 0];
    const share = (more: Partial<Hansel>) => (
      (DUCK_BANK[0] - duckPose(hansel(more), pose)[0]) / (DUCK_BANK[0] - DUCK_HOME[0])
    );
    const riding = (s: number) => () => ({ s, rail: { len: 10 } } as never);
    expect(share({ step: 0, riding: riding(9) })).toBe(share({ step: 0 }));
    for (const westFirst of [false, true]) {
      let last = westFirst ? 0.54 : 0.14;
      const left = (id: string) => westFirst && id === 'west' ? 0 : 1;
      const end = westFirst ? 1 : 0.54;
      for (let s = 0; s <= 10; s++) {
        const next = share({ step: 3, left, riding: riding(s) });
        expect(next + 1e-9).toBeGreaterThanOrEqual(last);
        expect(next).toBeLessThanOrEqual(end + 1e-9);
        last = next;
      }
      expect(share({ step: 3, left: (id) => id === 'duck' ? 0 : left(id) })).toBeCloseTo(last);
    }
    // A later west hit cannot replay the first crossing. Goal time, rather than hit time, controls it.
    expect(share({ step: 3, left: (id) => id === 'duck' ? 0 : 1 })).toBeCloseTo(0.54);
    expect(share({ step: 3, told: 0, age: () => 0, reached: () => 2 })).toBeCloseTo(1);
  });

  it('lights the active goal beacon across all four steps, readable in upright and wide views', () => {
    expect(wantedCue(hansel({ step: 0, left: (id) => (id === 'crumb' ? 1 : 0) }))).toBe('crumb');
    expect(wantedCue(hansel({ step: 1, left: (id) => (id === 'crust' || id === 'house' ? 1 : 0) }))).toBe('crust');
    expect(wantedCue(hansel({ step: 1, left: (id) => (id === 'house' ? 1 : 0) }))).toBe('house');
    expect(wantedCue(hansel({ step: 2, left: (id) => (id === 'bolt' || id === 'stall' ? 1 : 0) }))).toBe('bolt');
    expect(wantedCue(hansel({ step: 2, left: (id) => (id === 'stall' ? 1 : 0) }))).toBe('stall');
    expect(wantedCue(hansel({ step: 3, left: (id) => (id === 'west' || id === 'duck' ? 1 : 0) }))).toBe('west');
    expect(wantedCue(hansel({ step: 3, left: (id) => (id === 'duck' ? 1 : 0) }))).toBe('duck');
    expect(wantedCue(hansel({ step: 3, told: 0.1, left: () => 1 }))).toBeNull();

    const { round, sim, view, step } = open();
    step(4);
    const upright = new RecordingRenderer3D({ width: 360, height: 592 });
    const wide = new RecordingRenderer3D({ width: 1280, height: 800 });
    Object.assign(wide.free, { x: 0, y: 0, width: 1280, height: 800, clear: true });

    for (const [label, stepIndex, wanted, expected] of [
      ['crumb', 0, 'crumb', [CRUMB[0] + 0.45, CRUMB[1]]],
      ['crust', 1, 'crust', CRUST_MID],
      ['house', 1, 'house', HOUSE],
      ['bolt', 2, 'bolt', BOLT_MID],
      ['stall', 2, 'stall', STALL],
      ['west', 3, 'west', WEST_LANE],
      ['duck', 3, 'duck', DUCK_MOUTH],
    ] as const) {
      round.step = stepIndex;
      round.left = [{ id: wanted, count: 1 }];
      sim.set('bolt', stepIndex === 2);
      for (const [screen, recorder] of [['upright', upright], ['wide', wide]] as const) {
        const shown = placed(view, recorder);
        expect(shown.beacon, `${screen} ${label}`).toHaveLength(1);
        expect(shown.beacon[0][3]).toBeCloseTo(expected[0], 2);
        expect(shown.beacon[0][11]).toBeCloseTo(expected[1], 2);
      }
    }
  });
});

it.each([['crust', 0, ['crustL', 'crustR'], 14], ['bolt', 2, ['boltGate'], 14], ['crust', 0, ['crustL', 'crustR'], 5]] as const)('opens its one-way door to a ball that comes from behind, never to one from the front, then closes it: %s', (id, at, leaves, speed) => {
  const { round, sim, view, go } = open();
  if (at) go(at);
  sim.set(id, true);
  const scene = openScene();
  const [[ax, az], [bx, bz]] = table.parts[id].p;
  const long = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [(az - bz) / long, (bx - ax) / long];
  const closed = JSON.stringify(leaves.map((leaf) => [...placed(view, scene)[leaf][0]]));
  for (const side of [-1, 1]) for (const share of [speed < 9 ? 0.32 : 0.22, 0.5, 0.78]) { // a slow ball falls to the left
    sim.balls.length = 0;
    const from = side < 0 ? -1.5 : 2;
    const ball = sim.add({ x: ax + share * (bx - ax) + from * nx, z: az + share * (bz - az) + from * nz, vx: -side * nx * speed, vz: -side * nz * speed });
    let passed = false;
    for (let n = 0; n < 40; n++) {
      view.before();
      sim.step();
      view.see();
      view.update(STEP);
      view.between(STEP);
      const names = new Map<unknown, string>();
      const still = scene.still.bind(scene);
      scene.still = (name, ...rest) => {
        const counts = new Map(scene.batches.map((batch) => [batch, batch.count]));
        still(name, ...rest);
        for (const batch of scene.batches) if (batch.count > (counts.get(batch) ?? 0)) names.set(batch, name);
      };
      const near = drawn(view, scene, { keep: (batch) => (leaves as readonly string[]).includes(names.get(batch) ?? '') });
      scene.still = still;
      const far = (ball.x - ax) * nx + (ball.z - az) * nz;
      passed ||= far > 0.5;
      const gap = Math.min(...near.map((t) => apart(t, ball.x, ball.r, ball.z)));
      expect(near.length, 'its leaves are drawn').toBeGreaterThan(20);
      expect(gap, `from ${side < 0 ? 'behind' : 'the front'} at ${share}, ${far.toFixed(2)} before it`).toBeGreaterThan(ball.r - (side < 0 ? 0.07 : 0.13));
    }
    expect(passed).toBe(side > 0 || round.sim.on[sim.world.byId[id].index]);
    sim.set(id, true);
    for (let n = 0; n < 60; n++) view.update(STEP);
    sim.balls.length = 0;
    for (let n = 0; n < 60; n++) view.update(STEP);
    const again = leaves.map((leaf) => [...placed(view, scene)[leaf][0]].map((value) => Math.round(value * 1e3) / 1e3));
    expect(again).toEqual(JSON.parse(closed).map((leaf: number[]) => leaf.map((value) => Math.round(value * 1e3) / 1e3)));
  }
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  // `crust` is a one-way door: it opens to a ball that comes from behind, as the test before shows.
  const { over, places, wrong } = crossed(table, level, (x, z) => x > -3.3 && x < -0.7 && z > 8.2 && z < 9.7);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('hides the ball behind what is before it, and never at the flippers (upright and wide low): %s', (level) => {
  const upright = hidden(table, level, false);
  expect(upright.places).toBeGreaterThan(1000);
  expect(upright.behind, 'duck ramp and wire pass over the floor').toBeGreaterThan(5);
  expect(upright.lost).toEqual([]);
  const wide = hidden(table, level, true);
  expect(wide.places).toBeGreaterThan(1000);
  expect(wide.behind, 'duck ramp and wire pass over the floor (low)').toBeGreaterThan(5);
  // Only the shared apron lip (z >= 19.2) can appear in front of a draining ball on the 34° wide test camera.
  expect(wide.lost.filter((entry) => Number(entry.split(' ')[2]) < 19.2)).toEqual([]);
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures: locks, duck crossing and told: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { bread: 0, free: 0, told: 0 };
  let most = 0;
  for (const last of [290, 350, 410]) tell(table, solidView, (view, { step, told, since, seconds }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs } = loose(r);
    if (since < 4 || sparks < 20 || discs < 4) return;
    if (step === 1 && seconds > 1.2) full.bread++;
    if (step === 2 && seconds > 1.2) full.free++;
    if (told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(2);
  expect(most).toBeLessThanOrEqual(38);
});
