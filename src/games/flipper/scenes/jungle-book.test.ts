import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { moodOf } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { compile, LEVELS, type LevelName } from '../physics';
import { createRound, riding } from '../rules';
import table from '../tables/jungle-book';
import { PARTS, solidView } from '../testing/parts';
import { lostOn, seats, UNDER } from '../testing/steel';
import { DRAWN, loose, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { through } from '../show';
import { createView3D } from '../view3d';
import {
  type Jungle, KAA_LEFT_CUE, KAA_RIGHT_CUE, kaaAim, kaaExit, LAIRS, lotusClose, monkeySwing, TIGER, TIGER_BACK, tigerEmerge, tigerHits, tigerLeap,
  tigerStepBack, TORCH_PLACES, torchFlare, torchLight, torchLit, wantedCue, WOLF_PLACES, wolfCheer,
} from './jungle-book.journey';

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

const jungle = (more: Partial<Jungle> = {}): Jungle => ({
  time: 1, pace: LEVELS.classic.pace, step: 0, since: 1e9, told: -1, age: () => 1e9, on: () => true, left: () => 0, riding: () => undefined, ...more,
});

describe('the light of each step', () => {
  it('turns little by little across the post-rain afternoon to twilight and the sunlit clearing, and stays there', () => {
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
    const [council, monkeys, flower, tiger, clearing] = lights.map(({ key }) => key);
    expect(council.color[0]).toBeGreaterThan(council.color[2]); // golden afternoon sun
    expect(monkeys.color[1]).toBeGreaterThan(council.color[1]); // bright ruined-city sunbeam
    expect(flower.color[2]).toBeLessThan(monkeys.color[2]); // warm amber sunset for the Red Flower
    expect(tiger.color[0]).toBeLessThan(flower.color[0]); // deeper twilight for Shere Khan
    expect(clearing.color[0]).toBeGreaterThan(tiger.color[0]); // bright sunlit clearing once told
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

  it('keeps the ball of steel brighter or darker than what it rolls on, in each of them, from every seat', () => {
    const { view, go, mood, floorRGB } = open();
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      const now = mood();
      expect(lostOn(now, table.id, UNDER['livre-de-la-jungle'], seats(view), undefined, floorRGB), `${step}`).toEqual([]);
    }
  });
});

describe('Kaa turning his head and alternating exits', () => {
  it('swaps kaaL and kaaR after each ride and turns Kaa’s head over 600 ms toward the next exit', () => {
    expect(kaaAim(jungle({ on: (id) => id === 'kaaL' }))).toBe(-1);
    expect(kaaAim(jungle({ on: (id) => id !== 'kaaL', age: (id) => (id === 'kaaL' ? 0 : 1e9) }))).toBe(-1);
    expect(kaaAim(jungle({ on: (id) => id !== 'kaaL', age: (id) => (id === 'kaaL' ? 0.3 : 1e9) }))).toBeCloseTo(0, 4);
    expect(kaaAim(jungle({ on: (id) => id !== 'kaaL', age: (id) => (id === 'kaaL' ? 0.7 : 1e9) }))).toBe(1);
    expect(kaaAim(jungle({ on: (id) => id === 'kaaL', age: (id) => (id === 'kaaR' ? 0.3 : 1e9) }))).toBeCloseTo(0, 4);

    // Real ride through kaaL swaps to kaaR and turns Kaa's head in 3D; second ride through kaaR swaps back to kaaL.
    const { sim, view, step } = open();
    const scene = openScene();
    const rideOnce = (expectedId: 'kaaL' | 'kaaR') => {
      const rail = sim.world.byId[expectedId].rail!;
      const [[x, y, z]] = rail.pts;
      sim.balls.length = 0;
      sim.add({ x, y, z, rail, v: 32 });
      for (let i = 0; i < 240 && sim.on[rail.part.index]; i++) step();
      expect(sim.on[rail.part.index]).toBe(false);
    };
    step(2);
    const startHead = placed(view, scene).kaaHead[0];
    expect(sim.on[sim.world.byId.kaaL.index]).toBe(true);
    rideOnce('kaaL');
    expect(sim.on[sim.world.byId.kaaR.index]).toBe(true);
    step(45); // > 600 ms
    const rightHead = placed(view, scene).kaaHead[0];
    expect(rightHead[2]).not.toBeCloseTo(startHead[2], 1); // rotated around Y from left (-0.95) to right (+1.05)

    rideOnce('kaaR');
    expect(sim.on[sim.world.byId.kaaL.index]).toBe(true);
    step(45);
    const backHead = placed(view, scene).kaaHead[0];
    expect(backHead[2]).toBeCloseTo(startHead[2], 2);
  });

  it('never sends a correct Kaa shot the wrong way during monkeys, and keeps beacon, head and live exit aligned', () => {
    const rideKaa = (round: ReturnType<typeof open>['round'], stepFn: ReturnType<typeof open>['step']) => {
      const { sim } = round;
      const before = sim.on[sim.world.byId.kaaL.index] ? 'kaaL' : 'kaaR';
      const rail = sim.world.byId[before].rail!;
      const [[x, y, z]] = rail.pts;
      sim.balls.length = 0;
      sim.add({ x, y, z, rail, v: 32 });
      for (let i = 0; i < 240 && sim.on[rail.part.index]; i++) stepFn();
      stepFn(45);
      return before;
    };

    // Case 1: an odd Kaa ride during step 0 (council) flips parity to kaaR before monkeys begins.
    const { round, sim, view, step } = open();
    const scene = openScene();
    expect(rideKaa(round, step)).toBe('kaaL');
    expect(sim.on[sim.world.byId.kaaR.index]).toBe(true);
    // Complete council (three wolves) to enter step 1 (monkeys), then complete lairs.
    for (const id of ['wolf1', 'wolf2', 'wolf3'] as const) {
      const [a, b] = sim.world.byId[id].def.p!;
      sim.balls.length = 0;
      sim.add({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 + 0.6, vz: -20 });
      step(8);
    }
    expect(round.step).toBe(1);
    sim.balls.length = 0;
    sim.add({ x: LAIRS[0], z: LAIRS[1], vx: 0, vz: 0 });
    step(5);
    expect(round.left.find(({ id }) => id === 'lairs')!.count).toBe(0);
    expect(round.left.find(({ id }) => id === 'kaaL')!.count).toBe(1);

    // Before shooting Kaa: real exit is kaaR, Kaa's head faces right (+x), and the beacon stands on the right exit too.
    expect(sim.on[sim.world.byId.kaaR.index]).toBe(true);
    expect(round.wants('kaaR')).toBe(true);
    const shown = placed(view, scene);
    expect(shown.kaaHead[0][2]).toBeGreaterThan(0.5); // sin(+1.05) > 0: facing right (+x)
    expect(shown.beacon).toHaveLength(1);
    expect(shown.beacon[0][3]).toBeCloseTo(KAA_RIGHT_CUE[0], 2);
    expect(shown.beacon[0][11]).toBeCloseTo(KAA_RIGHT_CUE[2], 2);

    // A correct shot up Kaa's mouth must complete the monkeys step on the live (right) exit without wasting a ride.
    sim.balls.length = 0;
    sim.add({ x: -2.3, z: 9.2, vz: -40 });
    for (let i = 0; i < 240 && round.step === 1; i++) step();
    expect(round.step).toBe(2);

    // Case 2: a Kaa ride during step 1 (monkeys) BEFORE lairs also flips parity to kaaR; after lairs, one Kaa shot must still finish the step.
    const second = open();
    for (const id of ['wolf1', 'wolf2', 'wolf3'] as const) {
      const [a, b] = second.sim.world.byId[id].def.p!;
      second.sim.balls.length = 0;
      second.sim.add({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 + 0.6, vz: -20 });
      second.step(8);
    }
    expect(second.round.step).toBe(1);
    expect(rideKaa(second.round, second.step)).toBe('kaaL');
    expect(second.sim.on[second.sim.world.byId.kaaR.index]).toBe(true);
    second.sim.balls.length = 0;
    second.sim.add({ x: LAIRS[0], z: LAIRS[1], vx: 0, vz: 0 });
    second.step(5);
    second.sim.balls.length = 0;
    second.sim.add({ x: -2.3, z: 9.2, vz: -40 });
    for (let i = 0; i < 240 && second.round.step === 1; i++) second.step();
    expect(second.round.step).toBe(2);

    // Right after swap (mid-turn, age = 0.1 s): real exit, wantedCue and exit halo all immediately agree on kaaR.
    expect(kaaExit(jungle({ on: (id) => id === 'kaaR', age: (id) => (id === 'kaaL' ? 0.1 : 1e9) }))).toBe('kaaR');
    expect(wantedCue(jungle({ step: 1, on: (id) => id === 'kaaR', left: (id) => (id === 'kaaL' ? 1 : 0), age: (id) => (id === 'kaaL' ? 0.1 : 1e9) }))).toBe('kaaR');
  });

  it('lights the wanted target beacon across all four steps (current wolf, lairs/Kaa live exit, pot/torches, tiger plate), legible upright and wide', () => {
    expect(wantedCue(jungle({ step: 0, left: (id) => (id === 'wolf1' || id === 'wolf2' || id === 'wolf3' ? 1 : 0) }))).toBe('wolf1');
    expect(wantedCue(jungle({ step: 0, left: (id) => (id === 'wolf2' || id === 'wolf3' ? 1 : 0) }))).toBe('wolf2');
    expect(wantedCue(jungle({ step: 0, left: (id) => (id === 'wolf3' ? 1 : 0) }))).toBe('wolf3');
    expect(wantedCue(jungle({ step: 1, left: (id) => (id === 'lairs' || id === 'kaaL' ? 1 : 0) }))).toBe('lairs');
    expect(wantedCue(jungle({ step: 1, on: (id) => id === 'kaaL', left: (id) => (id === 'kaaL' ? 1 : 0) }))).toBe('kaaL');
    expect(wantedCue(jungle({ step: 1, on: (id) => id === 'kaaR', left: (id) => (id === 'kaaL' ? 1 : 0) }))).toBe('kaaR');
    expect(wantedCue(jungle({ step: 2, left: (id) => (id === 'pot' || id === 'torch1' ? 1 : 0) }))).toBe('pot');
    expect(wantedCue(jungle({ step: 2, left: (id) => (id === 'torch2' || id === 'torch3' ? 1 : 0) }))).toBe('torch2');
    expect(wantedCue(jungle({ step: 3, left: (id) => (id === 'tiger' ? 2 : 0) }))).toBe('tiger');
    expect(wantedCue(jungle({ step: 3, left: () => 0 }))).toBeNull();
    expect(wantedCue(jungle({ step: 1, told: 0.1, left: () => 1 }))).toBeNull();

    const { round, sim, view, step } = open();
    step(5);

    const upright = new RecordingRenderer3D({ width: 360, height: 592 });
    const wide = new RecordingRenderer3D({ width: 1280, height: 800 });
    Object.assign(wide.free, { x: 0, y: 0, width: 1280, height: 800, clear: true });

    const cases: readonly { label: string; step: number; left: { id: string; count: number }[]; kaaLeft: boolean; target: readonly [number, number]; scale: number }[] = [
      { label: 'wolf1', step: 0, left: [{ id: 'wolf1', count: 1 }, { id: 'wolf2', count: 1 }, { id: 'wolf3', count: 1 }], kaaLeft: true, target: WOLF_PLACES[0], scale: 1 },
      { label: 'wolf2', step: 0, left: [{ id: 'wolf1', count: 0 }, { id: 'wolf2', count: 1 }, { id: 'wolf3', count: 1 }], kaaLeft: true, target: WOLF_PLACES[1], scale: 1 },
      { label: 'lairs', step: 1, left: [{ id: 'lairs', count: 1 }, { id: 'kaaL', count: 1 }], kaaLeft: true, target: LAIRS, scale: 1 },
      { label: 'kaaL', step: 1, left: [{ id: 'lairs', count: 0 }, { id: 'kaaL', count: 1 }], kaaLeft: true, target: [KAA_LEFT_CUE[0], KAA_LEFT_CUE[2]], scale: 1 },
      { label: 'kaaR', step: 1, left: [{ id: 'lairs', count: 0 }, { id: 'kaaL', count: 1 }], kaaLeft: false, target: [KAA_RIGHT_CUE[0], KAA_RIGHT_CUE[2]], scale: 1 },
      { label: 'tiger', step: 3, left: [{ id: 'tiger', count: 3 }], kaaLeft: true, target: TIGER, scale: 1 },
    ];
    for (const [screen, recorder] of [['upright', upright], ['wide', wide]] as const) {
      for (const c of cases) {
        round.step = c.step;
        round.left = c.left.map((g) => ({ ...g }));
        sim.set('kaaL', c.kaaLeft);
        sim.set('kaaR', !c.kaaLeft);
        sim.set('tiger', c.step === 3);
        const shown = placed(view, recorder);
        expect(shown.beacon, `${screen} ${c.label}`).toHaveLength(1);
        const [bx, by, bz] = [shown.beacon[0][3], shown.beacon[0][7], shown.beacon[0][11]];
        expect(bx).toBeCloseTo(c.target[0], 2);
        expect(bz).toBeCloseTo(c.target[1], 2);
        const [leftPt, rightPt, bottomPt, topPt]: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]];
        expect(through(view.eye)(bx - 0.84 * c.scale, by + 0.78 * c.scale, bz, leftPt)).toBe(true);
        expect(through(view.eye)(bx + 0.84 * c.scale, by + 0.78 * c.scale, bz, rightPt)).toBe(true);
        expect(through(view.eye)(bx, by, bz, bottomPt)).toBe(true);
        expect(through(view.eye)(bx, by + 1.38 * c.scale, bz, topPt)).toBe(true);
        expect(rightPt[0] - leftPt[0], `${screen} ${c.label} width`).toBeGreaterThan(20);
        expect(bottomPt[1] - topPt[1], `${screen} ${c.label} height`).toBeGreaterThan(20);
        expect(topPt[1], `${screen} ${c.label} top`).toBeGreaterThanOrEqual(0);
        expect(bottomPt[1], `${screen} ${c.label} bottom`).toBeLessThanOrEqual(592);
      }
    }
  });
});

it('swings the four monkeys in turn along the 4.2 s toss, closes lotus petals on hit, and lights the ordered torches', () => {
  const peakAt = (share: number) => [0, 1, 2, 3].map((i) => monkeySwing(jungle({
    riding: (rail) => (rail === 'toss' ? ({ s: share * 10, rail: { len: 10 } } as never) : undefined),
  }), i));
  expect(peakAt(0.24)[0]).toBeGreaterThan(0.9);
  expect(peakAt(0.48)[1]).toBeGreaterThan(0.9);
  expect(peakAt(0.66)[2]).toBeGreaterThan(0.9);
  expect(peakAt(0.82)[3]).toBeGreaterThan(0.9);

  expect(lotusClose(0)).toBe(0);
  expect(lotusClose(0.18)).toBeCloseTo(1, 4);
  expect(lotusClose(0.4)).toBe(0);

  expect(torchLit(jungle({ step: 2, left: (id) => (id === 'torch1' ? 1 : 0) }), 0)).toBe(false);
  expect(torchLit(jungle({ step: 2, left: () => 0 }), 0)).toBe(true);
  expect(torchLight(jungle({ step: 2, left: () => 0, age: () => 0.1 }), 0)).toBeCloseTo(0.5, 4);
  expect(torchLight(jungle({ step: 2, left: () => 0, age: () => 0.25 }), 0)).toBe(1);
  expect(torchFlare(jungle({ age: (id) => (id === 'tiger' ? 0.1 : 1e9) }))).toBeGreaterThan(0.7);
  expect(wolfCheer(jungle({ told: 0.7 }))).toBe(1);

  // In 3D, all three bamboo torches, lit flames and smoke sit directly at TORCH_PLACES (what is aimed at is what lights up).
  const { round, view, go, step } = open();
  const scene = openScene();
  go(2);
  round.left = [{ id: 'pot', count: 0 }, { id: 'torch1', count: 0 }, { id: 'torch2', count: 1 }, { id: 'torch3', count: 1 }];
  step(20);
  const oneLit = placed(view, scene);
  expect(oneLit.torch).toHaveLength(3);
  TORCH_PLACES.forEach(([tx, tz], i) => {
    expect(Math.hypot(oneLit.torch[i][3] - tx, oneLit.torch[i][11] - tz)).toBeLessThan(0.02);
  });
  expect(oneLit.flame).toHaveLength(1);
  expect(Math.hypot(oneLit.flame[0][3] - TORCH_PLACES[0][0], oneLit.flame[0][11] - TORCH_PLACES[0][1])).toBeLessThan(0.02);

  round.left = [{ id: 'pot', count: 0 }, { id: 'torch1', count: 0 }, { id: 'torch2', count: 0 }, { id: 'torch3', count: 0 }];
  step(20);
  const allLit = placed(view, scene);
  expect(allLit.flame).toHaveLength(3);
  TORCH_PLACES.forEach(([tx, tz], i) => {
    expect(Math.hypot(allLit.flame[i][3] - tx, allLit.flame[i][11] - tz)).toBeLessThan(0.02);
  });
});

it('brings Shere Khan out at step 4, steps him back while staying close behind his plate at every pace, and leaps him away when told', () => {
  const { round, sim, view, go, step, tellIt } = open();
  const scene = openScene();
  for (const to of [0, 1, 2]) {
    if (to) go(to);
    step(20);
    expect(placed(view, scene).tiger, `step ${to}`).toBeUndefined();
  }
  go(3);
  sim.set('tiger', true);
  step(40);
  const first = placed(view, scene);
  expect(first.tiger).toHaveLength(1);
  expect(first.tigerBarrier).toHaveLength(1);
  expect(tigerEmerge(jungle({ step: 3, since: 0.25 }))).toBeCloseTo(0.5, 4);
  expect(tigerEmerge(jungle({ step: 3, since: 0.6 }))).toBe(1);

  // Exact hit counts and bounded step-back at all three paces: calm (2), classic (3), quick (4).
  expect([2, 1, 0].map((rem) => tigerHits(jungle({ pace: LEVELS.calm.pace, step: 3, left: () => rem })))).toEqual([0, 1, 2]);
  expect([3, 2, 1, 0].map((rem) => tigerHits(jungle({ pace: LEVELS.classic.pace, step: 3, left: () => rem })))).toEqual([0, 1, 2, 3]);
  expect([4, 3, 2, 1, 0].map((rem) => tigerHits(jungle({ pace: LEVELS.quick.pace, step: 3, left: () => rem })))).toEqual([0, 1, 2, 3, 4]);
  for (const [level, total] of [['calm', 2], ['classic', 3], ['quick', 4]] as const) {
    const { round: lr, sim: lsim, view: lview, go: lgo, step: lstep } = open(false, level);
    lgo(3);
    lsim.set('tiger', true);
    lstep(40);
    let prev = -1;
    for (let rem = total; rem >= 1; rem--) {
      lr.left = [{ id: 'tiger', count: rem }];
      const back = tigerStepBack(jungle({ pace: lsim.world.level.pace, step: 3, left: () => rem }));
      expect(back, `${level} rem=${rem}`).toBeGreaterThan(prev);
      expect(back, `${level} rem=${rem}`).toBeLessThanOrEqual(0.4);
      const shown = placed(lview, scene);
      const [tx, tz] = [shown.tiger[0][3], shown.tiger[0][11]];
      // Tiger stays close behind its fixed flame-barrier plate (< 1.0 unit from TIGER even after 3 hits on quick).
      expect(Math.hypot(tx - TIGER[0], tz - TIGER[1]), `${level} rem=${rem}`).toBeLessThan(1.0);
      expect(Math.hypot(shown.tigerBarrier[0][3] - TIGER[0], shown.tigerBarrier[0][11] - TIGER[1])).toBeLessThan(0.02);
      prev = back;
    }
  }

  // Real 3D step-back at classic moves cleanly along TIGER_BACK by 0.5 / 3 per hit.
  round.left = [{ id: 'tiger', count: 3 }];
  const at0 = placed(view, scene).tiger[0];
  round.left = [{ id: 'tiger', count: 2 }];
  const at1 = placed(view, scene).tiger[0];
  expect(at1[3] - at0[3]).toBeCloseTo((0.5 / 3) * TIGER_BACK[0], 3);
  expect(at1[11] - at0[11]).toBeCloseTo((0.5 / 3) * TIGER_BACK[1], 3);
  expect(Math.hypot(at0[3] - (TIGER[0] + TIGER_BACK[0] * 0.58), at0[11] - (TIGER[1] + TIGER_BACK[1] * 0.58))).toBeLessThan(0.02);

  // When told, Shere Khan leaps over the far wall in 700 ms and leaves the playfield unharmed.
  round.left = [{ id: 'tiger', count: 0 }];
  tellIt();
  expect(tigerLeap(jungle({ step: 3, told: 0.35 }))).toBeCloseTo(0.5, 4);
  expect(tigerLeap(jungle({ step: 3, told: 0.8 }))).toBe(1);
  step(20); // mid-leap
  expect(placed(view, scene).tiger[0][7]).toBeGreaterThan(1.5);
  step(40); // gone over the far wall
  expect(placed(view, scene).tiger).toBeUndefined();
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('hides the ball behind what is before it, and never at the flippers (upright and wide low): %s', (level) => {
  for (const low of [false, true]) {
    const { places, behind, lost } = hidden(table, level, low);
    expect(places, `low=${low}`).toBeGreaterThan(1000);
    expect(behind, `Kaa ramp and wires pass over the floor (low=${low})`).toBeGreaterThan(5);
    expect(lost, `low=${low}`).toEqual([]);
  }
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures: Kaa ride, monkey toss, torches, tiger and told: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { toss: 0, tiger: 0, told: 0 };
  let most = 0;
  for (const last of [290, 350, 410]) tell(table, solidView, (view, { step, told, since, seconds }, { sim }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs } = loose(r);
    if (since < 4 || sparks < 20 || discs < 4) return;
    if (riding(sim, 'toss')) full.toss++;
    if (step === 3 && seconds > 1.2) full.tiger++;
    if (told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(2);
  expect(most).toBeLessThanOrEqual(38);
});
