/**
 * The four machines. Two guards, both fast:
 * - Felt: from the figures alone the four are told apart — speed after 2 s from a standstill, the radius of one
 *   tight bend (on the wheels and in a slide), the time lost one metre off the road, and the sideways push a bump gives.
 *   These measures are deterministic: one kart, one fixed road, no seed.
 * - Balance: on the five circuits, 8 think-driven karts, few seeds and wide bounds, so that the luck of the seeds
 *   cannot break them. The tight numbers (100 seeds, cut into parts) are in .h2a/runs/vibe-kart-s2c/measures.md.
 */
import { expect, it } from 'vitest';
import { addCircuit, trackOf } from './circuits';
import col from './parts/col';
import jungle from './parts/jungle';
import paris from './parts/paris';
import paris1900 from './parts/paris1900';
import plage from './parts/plage';
import { createRace, step } from './rules';
import { KARTS, LEVELS, PILOTS, type Command, type KartId, type PilotId } from './state';
import { stepContacts } from './things';
import { VERGE, type Circuit, type CircuitId } from './track';

const IDS: KartId[] = ['frelon', 'bulldog', 'lame', 'comete'];
const CIRCUITS: CircuitId[] = ['paris', 'plage', 'jungle', 'col', 'paris1900'];
const MAIN4 = ['paris', 'plage', 'jungle', 'col'];
const PILOT: PilotId = 'suie';
const OTHER: PilotId = 'remi';

// A long flat rectangle, 9 m half-width, nothing on the road: for the felt measures only.
const STRAIGHT: Circuit = {
  id: 'ville',
  knots: [[0, 0, 0, 9], [0, 0, -400, 9], [24, 0, -400, 9], [24, 0, 0, 9]],
  line: 0,
  ramps: [],
  cuts: [],
  pads: [],
  boxes: [],
  nuts: [],
  danger: 0.99,
};
for (const part of [paris, plage, jungle, col, paris1900]) addCircuit(part.circuit);
addCircuit(STRAIGHT);

/** Best mean finish time of each circuit on origin/main, measured with this same race (8 karts driven by think,
 * level fou, 50 seeds from 1000) before the machines differed. Wide bound here: the best now must not be slower. */
const MAIN_BEST: Record<string, number> = { paris: 107.19, plage: 116.76, jungle: 105.71, col: 114.17, paris1900: 104.82 };

const SEEDS = 10;

/** Mean finish time of each machine over SEEDS races of 8 think-driven karts, the grid turned by the seed. */
function means(circuit: CircuitId): Record<KartId, number> {
  const sums: Record<string, number> = { frelon: 0, bulldog: 0, lame: 0, comete: 0 };
  const counts: Record<string, number> = { frelon: 0, bulldog: 0, lame: 0, comete: 0 };
  for (let k = 0; k < SEEDS; k++) {
    const seed = 1000 + k;
    const karts = Array.from({ length: 8 }, (_, i) => ({ kart: IDS[(i + seed) % 4], pilot: PILOTS[(i * 3 + seed) % 7] }));
    const race = createRace({ circuit, level: 'fou', seed, karts });
    const commands = race.karts.map(() => null);
    while (!race.karts.every((kart) => kart.finish !== null) && race.time < 420) step(race, commands);
    race.karts.forEach((kart) => {
      if (kart.finish === null) return;
      sums[kart.kart] += kart.finish;
      counts[kart.kart]++;
    });
  }
  return Object.fromEntries(IDS.map((id) => [id, sums[id] / counts[id]])) as Record<KartId, number>;
}

const still: Command = { pull: 0, slide: false, use: false, held: false };

/** Steps the countdown through, then puts one kart where the measure wants it. */
function placed(s: number, d: number, vs: number, kart: KartId) {
  const race = createRace({ circuit: 'ville', level: 'normal', seed: 7, laps: 1, karts: [{ kart, pilot: PILOT }] });
  for (let i = 0; i < 310; i++) step(race, [still]);
  const me = race.karts[0];
  Object.assign(me, { s, d, vs, vd: 0, y: 0, vy: 0, air: false, curve: 0, slide: 0, charge: 0, deep: 0, spent: false, boost: 0, stun: 0 });
  return { race, me };
}

/** Steps while holding the kart at the same spot of the road: the pace there is what the rules give, nothing else. */
function held(race: ReturnType<typeof placed>['race'], me: ReturnType<typeof placed>['me'], s: number, d: number, steps: number): void {
  for (let i = 0; i < steps; i++) {
    Object.assign(me, { s, d, vd: 0, boost: 0, y: 0, vy: 0, air: false });
    step(race, [still]);
  }
}

const gap = (values: number[]) => Math.max(...values) - Math.min(...values);

it('tells the four machines apart: speed after 2 s, radius of one tight bend, time lost off the road, push given by a hit', () => {
  const track = trackOf('ville');
  const half = track.half[100];
  const starts: number[] = [];
  const wheels: number[] = [];
  const slides: number[] = [];
  const offRoad: number[] = [];
  const lost: number[] = [];
  const given: number[] = [];
  for (const id of IDS) {
    const road = LEVELS.normal.top * KARTS[id].top;
    const start = placed(100, 0, 0, id);
    for (let i = 0; i < 120; i++) step(start.race, [still]);
    starts.push(start.me.vs);
    const right: Command = { pull: 100, slide: false, use: false, held: false };
    const onWheels = placed(100, 0, 30, id);
    for (let i = 0; i < 30; i++) step(onWheels.race, [right]);
    wheels.push(1 / Math.abs(onWheels.me.curve));
    const sliding: Command = { pull: 100, slide: true, use: false, held: false };
    const inSlide = placed(100, 0, 30, id);
    for (let i = 0; i < 30; i++) step(inSlide.race, [sliding]);
    slides.push(1 / Math.abs(inSlide.me.curve));
    const off = placed(100, half + VERGE + 1, 20, id);
    held(off.race, off.me, 100, half + VERGE + 1, 150);
    const on = placed(100, 0, 20, id);
    held(on.race, on.me, 100, 0, 150);
    offRoad.push(off.me.vs / road);
    lost.push(100 / off.me.vs - 100 / on.me.vs);
    // The push this machine gives in a bump: side by side, closing at 6 m/s on a receiver 1 m to its right.
    const pushes = IDS.filter((r) => r !== id).map((r) => {
      const race = createRace({ circuit: 'ville', level: 'normal', seed: 7, laps: 1, karts: [{ kart: id, pilot: PILOT }, { kart: r, pilot: OTHER }] });
      const [a, b] = race.karts;
      Object.assign(a, { s: 100, d: 0, vs: 30, vd: 6, y: 0, vy: 0, air: false });
      Object.assign(b, { s: 100, d: 1, vs: 30, vd: 0, y: 0, vy: 0, air: false });
      const before = b.vd;
      stepContacts(race);
      return b.vd - before;
    });
    given.push(pushes.reduce((x, y) => x + y, 0) / pushes.length);
  }
  expect(gap(starts), 'm/s of difference in the speed after 2 s from a standstill').toBeGreaterThanOrEqual(5);
  expect(gap(wheels), 'metres of difference in the radius of one tight bend on the wheels').toBeGreaterThanOrEqual(8);
  expect(gap(slides), 'metres of difference in the radius of one tight bend in a slide').toBeGreaterThanOrEqual(4);
  expect(gap(offRoad), 'points of difference in the pace one metre off the road').toBeGreaterThanOrEqual(0.15);
  expect(gap(lost), 'seconds lost over 100 m off the road, between the best and the worst').toBeGreaterThanOrEqual(1);
  expect(Math.max(...given) / Math.min(...given), 'the hardest hitter against the lightest, in sideways m/s given').toBeGreaterThanOrEqual(1.8);
}, 30_000);

it('never rewards driving farther off the road', () => {
  const s = 100;
  const edge = trackOf('ville').half[s] + VERGE;
  for (const id of IDS) {
    const speeds = [1, 4, 7].map(depth => {
      const d = edge + depth;
      const { race, me } = placed(s, d, 20, id);
      held(race, me, s, d, 150);
      return me.vs;
    });
    expect(speeds[1], id).toBeLessThanOrEqual(speeds[0] + 1e-6);
    expect(speeds[2], id).toBeLessThanOrEqual(speeds[1] + 1e-6);
  }
});

it('keeps the four machines balanced on the five circuits, within wide bounds the seeds cannot break', () => {
  const means4: Record<string, number> = { frelon: 0, bulldog: 0, lame: 0, comete: 0 };
  const firsts: Record<string, number> = { frelon: 0, bulldog: 0, lame: 0, comete: 0 };
  for (const circuit of CIRCUITS) {
    const m = means(circuit);
    const values = IDS.map((id) => m[id]);
    const best = Math.min(...values);
    const worst = Math.max(...values);
    expect((worst - best) / best, `${circuit}: no machine more than 6 % behind the first`).toBeLessThanOrEqual(0.06);
    expect(best, `${circuit}: the best machine is not slower than the best of main`).toBeLessThanOrEqual(MAIN_BEST[circuit] * 1.03);
    firsts[IDS[values.indexOf(best)]]++;
    if (MAIN4.includes(circuit)) for (const id of IDS) means4[id] += m[id] / 4;
  }
  const vals = IDS.map((id) => means4[id]);
  const spread = (Math.max(...vals) - Math.min(...vals)) / (vals.reduce((a, b) => a + b, 0) / 4);
  expect(spread, 'the four means over the four circuits within 4 %').toBeLessThanOrEqual(0.04);
  const winners = IDS.filter((id) => firsts[id] > 0).length;
  expect(winners, 'at least two machines each first on one of the five circuits').toBeGreaterThanOrEqual(2);
}, 60_000);
