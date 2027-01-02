import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, STEP } from '../../../core/testing';
import { moodOf } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { compile, LEVELS, type LevelName } from '../physics';
import { createRound } from '../rules';
import table from '../tables/sleeping-beauty';
import { flatView, PARTS, solidView } from '../testing/parts';
import { lostOn, seats, UNDER } from '../testing/steel';
import { DRAWN, loose, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { createView3D } from '../view3d';
import {
  type Belle, courtCount, courtFound, DOVE, doveHeadLift, gateFold, hedgeBloom, HORSE, HOUND, KEY, petalTip,
  ROSE_L_MID, ROSE_R_MID, SPINDLE, THORN_L_MID, THORN_R_MID, TOWER_MOUTH, wakeReveal, wantedCue, WEST_LANE,
} from './sleeping-beauty.journey';
import { BRIAR } from './sleeping-beauty.paint';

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

const belle = (more: Partial<Belle> = {}): Belle => ({
  time: 1, pace: LEVELS.classic.pace, step: 0, since: 1e9, told: -1, age: () => 1e9, on: () => true, left: () => 0, riding: () => undefined, ...more,
});

describe('the light of each step', () => {
  it('shifts from blue century of sleep through rose dusk to gold morning on told, and settles there', () => {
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
    const [sleep, flowers, court, wake, told] = lights.map(({ key }) => key);
    expect(sleep.color[2]).toBeGreaterThan(sleep.color[0]); // blue sleep
    expect(flowers.color[0]).toBeGreaterThan(sleep.color[0]); // rose twilight warms
    expect(court.color[1]).toBeGreaterThan(flowers.color[1]); // pre-dawn clears
    expect(wake.color[0]).toBeGreaterThan(court.color[0]); // sunrise warms
    expect(told.color[0]).toBeGreaterThan(told.color[2]); // radiant gold morning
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
    expect(floorRGB).toEqual([5, 8, 9]);
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      expect(lostOn(mood(), table.id, UNDER['belle-au-bois-dormant'], seats(view), undefined, floorRGB), `${step}`).toEqual([]);
    }
  });
});

describe('one-way rose gates, briar hedge, sleeping court and castle awakening', () => {
  it('passes uphill shots through both rose gates, rebounds downhill hits with no credit, and enforces wake order', () => {
    const { round, sim, step } = open();
    // Advance to step 1 (flowers): enable thornL/thornR and roseL/roseR.
    round.step = 1;
    round.left = [{ id: 'roseL', count: 1 }, { id: 'roseR', count: 1 }];
    for (const id of ['thornL', 'thornR', 'roseL', 'roseR']) sim.set(id, true);

    // 1. Touching thornL downhill from behind it rebounds with no roseL progress!
    sim.balls.length = 0;
    const back = sim.add({ x: THORN_L_MID[0], z: THORN_L_MID[1] - 0.55, vx: 0, vz: 14 });
    step(4);
    expect(back.vz).toBeLessThan(0); // rebounded back uphill off the one-way gate!
    expect(back.z).toBeLessThan(THORN_L_MID[1]);
    expect(round.left.find((g) => g.id === 'roseL')?.count).toBe(1);

    // 2. Shooting uphill through thornL passes cleanly and earns roseL!
    sim.balls.length = 0;
    sim.add({ x: ROSE_L_MID[0], z: THORN_L_MID[1] + 0.7, vx: 0, vz: -24 });
    step(12);
    expect(round.left.find((g) => g.id === 'roseL')?.count).toBe(0);

    // 3. Touching thornR downhill rebounds with no roseR progress, then shooting uphill earns roseR and enters court!
    sim.balls.length = 0;
    const backR = sim.add({ x: THORN_R_MID[0], z: THORN_R_MID[1] - 0.55, vx: 0, vz: 14 });
    step(4);
    expect(backR.vz).toBeLessThan(0);
    expect(backR.z).toBeLessThan(THORN_R_MID[1]);
    expect(round.step).toBe(1);

    sim.balls.length = 0;
    sim.add({ x: ROSE_R_MID[0], z: THORN_R_MID[1] + 0.75, vx: 0, vz: -24 });
    step(12);
    expect(round.step).toBe(2);
    expect(sim.on[sim.world.byId.thornL.index]).toBe(false);
    expect(sim.on[sim.world.byId.horse.index]).toBe(true);

    // 4. In wake (step 3), a tower arrival before west has no effect on the ordered finale.
    round.step = 3;
    round.left = [{ id: 'west', count: 1 }, { id: 'tower', count: 1 }];
    const rail = sim.world.byId.tower.rail!;
    sim.balls.length = 0;
    sim.add({ rail, i: rail.pts.length - 2, s: rail.len - 0.2, x: rail.pts.at(-2)![0], y: rail.pts.at(-2)![1], z: rail.pts.at(-2)![2], v: 12 });
    step(20);
    expect(round.told).toBe(false);
    expect(round.left[0]).toEqual({ id: 'west', count: 1 });
    expect(round.left[1]).toEqual({ id: 'tower', count: 1 });
  });

  it('tips petals back 50° for 0.22 s, blooms the briar hedge rose by rose, keeps animals asleep until told, then opens shutters and lifts dove heads 0.25 in 0.6 s', () => {
    // Petals tip smoothly over 0.22 s and return to rest.
    expect(petalTip(belle({ age: () => 1e9 }), 'L')).toBe(0);
    expect(petalTip(belle({ age: (id) => (id === 'roseL' ? 0.11 : 1e9) }), 'L')).toBeCloseTo(1, 3);
    expect(petalTip(belle({ age: (id) => (id === 'roseL' ? 0.25 : 1e9) }), 'L')).toBe(0);

    // Briar hedge opens smoothly rose by rose across step 1, with < 0.05 per-frame change across every transition and clamped to [0, 1].
    expect(hedgeBloom(belle({ step: 0 }), 3)).toBeLessThan(0.2);
    expect(hedgeBloom(belle({ step: 1, since: 1, left: (id) => (id === 'roseL' ? 0 : 1), age: () => 1 }), 1)).toBeGreaterThan(0.95);
    expect(hedgeBloom(belle({ step: 1, since: 1, left: (id) => (id === 'roseL' ? 0 : 1), age: () => 1 }), 4)).toBeLessThan(0.5);
    expect(hedgeBloom(belle({ step: 1, since: 1, left: () => 0, age: () => 1 }), 3)).toBeGreaterThan(0.95);
    {
      let prev = Array.from({ length: 7 }, (_, i) => hedgeBloom(belle({ step: 0 }), i));
      const check = (v: Belle, tag: string) => {
        for (let i = 0; i < 7; i++) {
          const cur = hedgeBloom(v, i);
          expect(cur, `${tag} rose ${i} bounds`).toBeGreaterThanOrEqual(0);
          expect(cur, `${tag} rose ${i} bounds`).toBeLessThanOrEqual(1);
          expect(Math.abs(cur - prev[i]), `${tag} rose ${i} jump`).toBeLessThan(0.05);
          prev[i] = cur;
        }
      };
      // Fast step 0 -> 1 -> 2 -> 3 -> told transitions while roses are still mid-bloom: no step-boundary jump on any rose.
      for (let f = 0; f <= 9; f++) {
        const t0 = f * STEP;
        check(belle({ step: 1, since: t0, left: () => 1, reached: (id) => (id === 'spindle' ? t0 : id === 'key' ? t0 + 1 : 1e9) }), `step1 f${f}`);
      }
      // Cross roseL at 0.15 s (stage 0 is still mid-bloom) and advance 0.15 s.
      for (let f = 0; f <= 9; f++) {
        const tL = f * STEP;
        const t0 = 0.15 + tL;
        check(belle({
          step: 1, since: t0, left: (id) => (id === 'roseL' ? 0 : 1),
          reached: (id) => (id === 'spindle' ? t0 : id === 'roseL' ? tL : 1e9),
        }), `roseL f${f}`);
      }
      expect(prev[0]).toBeLessThan(0.9);
      // Cross roseR at 0.30 s -> enters step 2 (court) while stage 0, roseL roses and crown are still mid-bloom; advance 0.15 s.
      for (let f = 0; f <= 9; f++) {
        const tR = f * STEP;
        const tL = 0.15 + tR;
        const t0 = 0.3 + tR;
        check(belle({
          step: 2, since: tR, left: () => 1,
          reached: (id) => (id === 'spindle' ? t0 : id === 'roseL' ? tL : id === 'roseR' ? tR : 1e9),
        }), `step2 f${f}`);
      }
      expect(prev[0]).toBeLessThan(0.99);
      expect(prev[4]).toBeLessThan(0.5);
      // Fast court completion -> enters step 3 (wake) while roses are still mid-bloom; advance 0.15 s.
      for (let f = 0; f <= 9; f++) {
        const t3 = f * STEP;
        const tR = 0.15 + t3;
        const tL = 0.3 + t3;
        const t0 = 0.45 + t3;
        check(belle({
          step: 3, since: t3, left: () => 1,
          reached: (id) => (id === 'spindle' ? t0 : id === 'roseL' ? tL : id === 'roseR' ? tR : 1e9),
        }), `step3 f${f}`);
      }
      expect(prev[4]).toBeLessThan(0.9);
      // Reach told while roses are still mid-bloom, then settle until all 7 roses reach 1.
      for (let f = 0; f <= 36; f++) {
        const t4 = f * STEP;
        const tR = 0.3 + t4;
        const tL = 0.45 + t4;
        const t0 = 0.6 + t4;
        check(belle({
          step: 3, since: 0.15 + t4, told: t4, left: () => 0,
          reached: (id) => (id === 'spindle' ? t0 : id === 'roseL' ? tL : id === 'roseR' ? tR : 1e9),
        }), `told f${f}`);
      }
      expect(prev.every((b) => b === 1)).toBe(true);
    }

    // Court spots track horse, hound, dove independently while animals stay asleep until told.
    expect(courtCount(belle({ step: 2, left: () => 1 }))).toBe(0);
    expect(courtFound(belle({ step: 2, left: (id) => (id === 'horse' ? 0 : 1) }), 'horse')).toBe(true);
    expect(courtFound(belle({ step: 2, left: (id) => (id === 'horse' ? 0 : 1) }), 'dove')).toBe(false);
    expect(wakeReveal(belle({ step: 3, told: -1 }))).toBe(0);
    expect(doveHeadLift(belle({ step: 3, told: -1 }))).toBe(0);
    expect(wakeReveal(belle({ step: 3, told: 0.3 }))).toBeCloseTo(0.5, 4);
    expect(doveHeadLift(belle({ step: 3, told: 0.3 }))).toBeCloseTo(0.125, 4);
    expect(doveHeadLift(belle({ step: 3, told: 0.65 }))).toBeCloseTo(0.25, 4);

    // In 3D, shutters stay shut through step 3 and swing open + dove heads rise exact 0.25 on told.
    const { view, go, step, tellIt } = open();
    const scene = openScene();
    go(3);
    step(5);
    const asleep = placed(view, scene);
    const doveYBefore = asleep.doveHead[0][7];
    const shutterBefore = asleep.shutter[0][0];
    tellIt();
    step(42);
    const awake = placed(view, scene);
    expect(awake.doveHead[0][7] - doveYBefore).toBeCloseTo(0.25, 2);
    expect(awake.shutter[0][0]).not.toBeCloseTo(shutterBefore, 1);
  });

  it('lays both rose gates flat in 0.1 s in both 3D and 2D when court starts, and never lets a second ball behind thornL pass through a solid-looking gate', () => {
    const { round, sim, view } = open();
    const flat = flatView(round);
    const scene = openScene();
    const recorder = createRecordingRenderer({ width: 360, height: 592 });
    const gate2DCount = () => {
      recorder.reset();
      flat.render(recorder, null);
      return recorder.calls.filter(({ method, args }) => method === 'poly' && (args[0] as readonly number[]).length === 8
        && BRIAR.slice(0, 3).every((c, i) => c === (args[1] as readonly number[])[i])).length;
    };
    const baseBriar = gate2DCount();
    // 1. Single ball crossing roseR (no ball near thornL): both gates fold smoothly over 0.1 s (6 frames).
    round.step = 1;
    round.left = [{ id: 'roseL', count: 0 }, { id: 'roseR', count: 1 }];
    for (const id of ['thornL', 'thornR', 'roseL', 'roseR']) sim.set(id, true);
    sim.balls.length = 0;
    sim.add({ x: ROSE_R_MID[0], z: THORN_R_MID[1] + 0.75, vx: 0, vz: -24 });
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) {
        round.update();
        view.see();
        flat.see();
        view.update(STEP);
        flat.update(STEP);
      }
    };

    tick(1);
    expect(placed(view, scene).gateFrame).toHaveLength(2);
    expect(gate2DCount() - baseBriar).toBe(2);
    // Advance until court starts (step 2), one frame into the fold.
    let guard = 0;
    while (round.step < 2 && guard++ < 20) tick(1);
    expect(round.step).toBe(2);
    expect(sim.on[sim.world.byId.thornL.index]).toBe(false);
    expect(gateFold(belle({ step: 2, since: 0.05, on: () => false }))).toBeCloseTo(0.5, 4);
    // Mid-fold: both gates are still visibly folding in both 3D and 2D!
    expect(placed(view, scene).gateFrame).toHaveLength(2);
    expect(gate2DCount() - baseBriar).toBe(2);
    // After 0.1 s, both gates finish laying flat cleanly.
    tick(8);
    expect(placed(view, scene).gateFrame).toBeUndefined();
    expect(gate2DCount() - baseBriar).toBe(0);

    // 2. Real round with a second ball behind thornL rolling downhill when ball 1 crosses roseR into court:
    // on every frame of the fold, in both 3D and 2D, ball 2 never overlaps a drawn thornL gate.
    for (const startBehind of [0.55, 0.95]) {
      const m1 = open();
      const flat2 = flatView(m1.round);
      const scene2 = openScene();
      const rec2 = createRecordingRenderer({ width: 360, height: 592 });
      m1.round.step = 1;
      m1.round.left = [{ id: 'roseL', count: 0 }, { id: 'roseR', count: 1 }];
      for (const id of ['thornL', 'thornR', 'roseL', 'roseR']) m1.sim.set(id, true);
      m1.sim.balls.length = 0;
      m1.sim.add({ x: ROSE_R_MID[0], z: THORN_R_MID[1] + 0.75, vx: 0, vz: -24 });
      const ball2 = m1.sim.add({ x: THORN_L_MID[0], z: THORN_L_MID[1] - startBehind, vx: 0, vz: 14 });
      let sawCourt = false;
      for (let f = 0; f < 24; f++) {
        m1.round.update();
        m1.view.see();
        flat2.see();
        m1.view.update(STEP);
        flat2.update(STEP);
        if (m1.round.step === 2) sawCourt = true;
        const distToThornL = Math.hypot(ball2.x - THORN_L_MID[0], ball2.z - THORN_L_MID[1]);
        const frames3 = placed(m1.view, scene2).gateFrame ?? [];
        const thornL3Drawn = frames3.some((m) => Math.hypot(m[3] - THORN_L_MID[0], m[11] - THORN_L_MID[1]) < 0.3);
        rec2.reset();
        flat2.render(rec2, null);
        // Check if any 2D BRIAR gate polygon is centered at thornL's screen position.
        const thornL2Drawn = rec2.calls.some(({ method, args }) => {
          if (method !== 'poly' || (args[0] as readonly number[]).length !== 8) return false;
          if (!BRIAR.slice(0, 3).every((c, i) => c === (args[1] as readonly number[])[i])) return false;
          const pts = args[0] as readonly number[];
          const cx = (pts[0] + pts[2] + pts[4] + pts[6]) / 4;
          const cy = (pts[1] + pts[3] + pts[5] + pts[7]) / 4;
          return Math.hypot(cx - (180 + 27 * THORN_L_MID[0]), cy - (27 * THORN_L_MID[1])) < 22;
        });
        if (!m1.sim.on[m1.sim.world.byId.thornL.index] && distToThornL < 0.65) {
          expect(thornL3Drawn, `3D frame ${f} start=${startBehind}`).toBe(false);
          expect(thornL2Drawn, `2D frame ${f} start=${startBehind}`).toBe(false);
        }
      }
      expect(sawCourt).toBe(true);
    }
  });

  it('lights the active goal beacon across all four steps, readable in upright and wide views', () => {
    expect(wantedCue(belle({ step: 0, left: (id) => (id === 'key' ? 1 : 0) }))).toBe('key');
    expect(wantedCue(belle({ step: 0, left: (id) => (id === 'spindle' ? 1 : 0) }))).toBe('spindle');
    expect(wantedCue(belle({ step: 1, left: (id) => (id === 'roseL' ? 1 : 0) }))).toBe('roseL');
    expect(wantedCue(belle({ step: 1, left: (id) => (id === 'roseR' ? 1 : 0) }))).toBe('roseR');
    expect(wantedCue(belle({ step: 2, left: (id) => (id === 'horse' ? 1 : 0) }))).toBe('horse');
    expect(wantedCue(belle({ step: 2, left: (id) => (id === 'hound' ? 1 : 0) }))).toBe('hound');
    expect(wantedCue(belle({ step: 2, left: (id) => (id === 'dove' ? 1 : 0) }))).toBe('dove');
    expect(wantedCue(belle({ step: 3, left: (id) => (id === 'west' ? 1 : 0) }))).toBe('west');
    expect(wantedCue(belle({ step: 3, left: (id) => (id === 'tower' ? 1 : 0) }))).toBe('tower');
    expect(wantedCue(belle({ step: 3, told: 0.1, left: () => 1 }))).toBeNull();

    const { round, view, step } = open();
    step(4);
    const upright = new RecordingRenderer3D({ width: 360, height: 592 });
    const wide = new RecordingRenderer3D({ width: 1280, height: 800 });
    Object.assign(wide.free, { x: 0, y: 0, width: 1280, height: 800, clear: true });

    for (const [label, stepIndex, wanted, expected] of [
      ['key', 0, 'key', [KEY[0] + 0.45, KEY[1]]],
      ['spindle', 0, 'spindle', SPINDLE],
      ['roseL', 1, 'roseL', THORN_L_MID],
      ['roseR', 1, 'roseR', THORN_R_MID],
      ['horse', 2, 'horse', HORSE],
      ['hound', 2, 'hound', HOUND],
      ['dove', 2, 'dove', DOVE],
      ['west', 3, 'west', WEST_LANE],
      ['tower', 3, 'tower', TOWER_MOUTH],
    ] as const) {
      round.step = stepIndex;
      round.left = [{ id: wanted, count: 1 }];
      for (const [screen, recorder] of [['upright', upright], ['wide', wide]] as const) {
        const shown = placed(view, recorder);
        expect(shown.beacon, `${screen} ${label}`).toHaveLength(1);
        expect(shown.beacon[0][3]).toBeCloseTo(expected[0], 2);
        expect(shown.beacon[0][11]).toBeCloseTo(expected[1], 2);
      }
    }
  });
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('hides the ball behind what is before it, and never at the flippers (upright and wide low): %s', (level) => {
  const upright = hidden(table, level, false);
  expect(upright.places).toBeGreaterThan(1000);
  expect(upright.behind, 'tower ramp and wire pass over the floor').toBeGreaterThan(5);
  expect(upright.lost).toEqual([]);
  const wide = hidden(table, level, true);
  expect(wide.places).toBeGreaterThan(1000);
  expect(wide.behind, 'tower ramp and wire pass over the floor (low)').toBeGreaterThan(5);
  expect(wide.lost.filter((entry) => Number(entry.split(' ')[2]) < 19.2)).toEqual([]);
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures: rose gates, court and told: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { flowers: 0, court: 0, told: 0 };
  let most = 0;
  for (const last of [290, 350, 410]) tell(table, solidView, (view, { step, told, since, seconds }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs } = loose(r);
    if (since < 4 || sparks < 20 || discs < 4) return;
    if (step === 1 && seconds > 1.2) full.flowers++;
    if (step === 2 && seconds > 1.2) full.court++;
    if (told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(2);
  expect(most).toBeLessThanOrEqual(38);
});
