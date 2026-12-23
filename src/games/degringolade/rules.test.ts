// The reference model of docs/design/kart/model is the witness: with the same seed and the same thumbs, the game gives its times.
import { describe, expect, it } from 'vitest';
import { createThumb, think } from './rivals';
import mathsSource from './maths.ts?raw';
import rivalsSource from './rivals.ts?raw';
import rulesSource from './rules.ts?raw';
import { type CarId, CARS, type Command, createRace, isOver, type Level, type Mode, type Race, step } from './rules';
import type { HandId } from './state';
import stateSource from './state.ts?raw';
import { STREET } from './street';
import { THINGS } from './things';
import thingsSource from './things.ts?raw';

const KINDS = Object.keys(CARS) as CarId[];
type Player = HandId | 'none';
const seeds = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

/** One car alone, driven by a scripted thumb, as `solo` in measure.mjs. */
function descend(hand: Player, level: Level, seed: number, watch?: (race: Race) => void): number {
  const race = createRace({ level, mode: 'descent', cars: [{ car: KINDS[seed % 4], driver: 'flaque' }], seed });
  const thumb = createThumb(hand === 'none' ? 'careful' : hand, seed * 13 + 1);
  while (!isOver(race) && race.time < 200) {
    step(race, [hand === 'none' ? { pull: 0, use: false } : think(race, 0, thumb)]);
    watch?.(race);
  }
  return race.cars[0].finish ?? 200;
}

/** Four cars, the first one driven by a scripted thumb and the others by the computer, as `run` in measure.mjs. */
function compete(hand: Player, level: Level, seed: number, { mode = 'race', others, watch, until = 200 }: {
  mode?: Mode; others?: HandId[]; watch?: (race: Race) => void; until?: number;
} = {}): Race {
  const race = createRace({
    level, mode, seed,
    cars: seeds(4).map((_, i) => ({ car: KINDS[(i + seed) % 4], driver: 'flaque', hand: i > 0 ? others?.[i - 1] : undefined })),
  });
  const thumb = createThumb(hand === 'none' ? 'careful' : hand, seed * 131 + 3);
  while (!isOver(race) && race.time < until) {
    const mine: Command = race.cars[0].finish === null && hand !== 'none' ? think(race, 0, thumb) : { pull: 0, use: false };
    step(race, [mine, null, null, null]);
    watch?.(race);
  }
  return race;
}

describe('against the model', () => {
  it.each<[Player, Level, number[]]>([
    ['none', 'tranquille', [85.817, 85.917, 83.967, 86.833]],
    ['child', 'tranquille', [76.517, 75.15, 76.433, 77.367, 77.667, 77.717, 75.783, 76.683]],
    ['careful', 'tranquille', [76.283, 75.983, 74.8, 76.967, 76.217, 76.083, 75.083, 76.9]],
    ['none', 'normal', [79.367, 78.967, 79.183, 79.233]],
    ['careful', 'normal', [69.333, 68.55, 68.75, 68.85, 69.15, 68.45, 68.783, 68.767]],
    ['average', 'normal', [59.217, 59.25, 59.567, 62.067, 59.5, 59.767, 58.583, 62.333]],
    ['expert', 'normal', [55.367, 56.233, 56.6, 57.033, 56.817, 56.1, 55.333, 55.533]],
    ['expert', 'fou', [51.217, 51.467, 50.983, 51.083, 50.783, 51.25, 51.017, 51.033]],
  ])('goes down alone in the same time: %s, %s', (hand, level, times) => {
    times.forEach((time, i) => expect(Math.abs(descend(hand, level, i + 1) - time), `seed ${i + 1}`).toBeLessThan(0.1));
  });

  it.each<[Player, Level, HandId[], number[][]]>([
    ['child', 'tranquille', ['careful', 'careful', 'careful'], [
      [76.6, 78.483, 76.55, 76.767], [82.283, 80.483, 79.133, 83.317], [75.967, 77.617, 77.183, 77.083],
      [84.45, 77.017, 77.133, 81.917], [76.433, 76.6, 76.067, 79.533], [77.817, 76.883, 79.883, 77.75]]],
    ['average', 'normal', ['careful', 'average', 'average'], [
      [59.3, 64.25, 61.633, 59.867], [64.85, 66.683, 64.633, 64.567], [60.967, 64.65, 61.217, 60.883],
      [61.933, 63.15, 62.883, 61.1], [67.133, 67.867, 65.667, 67.467], [61.5, 64.8, 61.6, 60.2]]],
    ['expert', 'fou', ['average', 'expert', 'expert'], [
      [56.583, 57.783, 56.75, 53.533], [54.8, 58.483, 54.733, 54.867], [55.417, 56.467, 58.8, 55.333],
      [57.267, 58.717, 61.267, 60.2], [51.733, 54.667, 57.9, 56.117], [54.05, 56.7, 51.583, 53.8]]],
  ])('ends a race with every thing in the same times, with the company of the level: %s, %s', (hand, level, others, races) => {
    races.forEach((times, i) => {
      const race = compete(hand, level, i + 1);
      expect(race.thumbs.slice(1).map(({ base }) => base)).toEqual(others);
      race.cars.forEach(({ finish }, seat) => expect(Math.abs(finish! - times[seat]), `seed ${i + 1}, seat ${seat}`).toBeLessThan(0.1));
    });
  });

  it.each<[Player, Level, HandId[], number[][]]>([
    ['child', 'tranquille', ['careful', 'careful', 'child'], [[4, 6, 5, 3], [6, 5, 4, 5], [3, 4, 7, 4], [2, 8, 6, 4], [4, 5, 8, 3], [3, 8, 7, 4]]],
    ['average', 'normal', ['average', 'careful', 'careful'], [[1, 2, 8, 9], [1, 2, 7, 8], [1, 2, 9, 8], [2, 1, 6, 9], [2, 2, 6, 9], [0, 2, 0, 9]]],
  ])('brings the same number of things in a removal: %s, %s', (hand, level, others, removals) => {
    removals.forEach((brought, i) => {
      const { cars } = compete(hand, level, i + 1, { mode: 'removal', others });
      expect(cars.map(({ finish, load }) => (finish === null ? 0 : load.length)), `seed ${i + 1}`).toEqual(brought);
    });
  });
});

it('leaves the first place to nobody who does not drive: without a hand one is last in Tranquille, and a child is not', () => {
  const rank = (hand: Player, seed: number) => {
    const { cars } = compete(hand, 'tranquille', seed);
    return 1 + cars.filter(({ finish }) => finish! < cars[0].finish!).length;
  };
  expect(seeds(10).map((seed) => rank('none', seed))).toEqual(Array(10).fill(4));
  expect(seeds(20).filter((seed) => rank('child', seed) === 4).length).toBeLessThanOrEqual(7);
});

it('never stops a car for more than 1.2 s, and never has more than 28 things', () => {
  for (const [hand, level] of [['none', 'normal'], ['child', 'tranquille'], ['expert', 'fou']] as const) {
    for (const seed of seeds(5)) {
      const still = [0, 0, 0, 0];
      let most = 0;
      compete(hand, level, seed, {
        watch: ({ cars, bodies }) => {
          cars.forEach((car, i) => (still[i] = car.finish === null && Math.hypot(car.vs, car.vd) < 3 ? still[i] + 1 : 0));
          expect(Math.max(...still)).toBeLessThanOrEqual(72);
          most = Math.max(most, bodies.length);
        },
      });
      expect(most).toBeGreaterThan(5);
      expect(most).toBeLessThanOrEqual(28);
    }
  }
});

describe('for a server later', () => {
  it('gives the same race twice, step by step', () => {
    const print = () => {
      let events = 0;
      const race = compete('average', 'normal', 5, { until: 60, watch: (now) => (events += now.events.length) });
      return [events, JSON.stringify(race)];
    };
    const first = print();
    expect(first[0]).toBeGreaterThan(50);
    expect(print()).toEqual(first);
  });

  it('holds only numbers, strings and lists, so a race goes on from its own print', () => {
    const race = compete('average', 'normal', 3, { until: 30 });
    const copy = JSON.parse(JSON.stringify(race)) as Race;
    expect(copy).toEqual(race);
    for (let i = 0; i < 600; i++) {
      step(race, [null, null, null, null]);
      step(copy, [null, null, null, null]);
    }
    expect(JSON.stringify(copy)).toBe(JSON.stringify(race));
  });

  it('uses no chance, no clock, no page, no sine of the browser, and names no seat', () => {
    for (const source of [mathsSource, stateSource, rulesSource, thingsSource, rivalsSource]) {
      const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
      expect(code).not.toMatch(/Math\.(random|sin|cos|tan|atan2?|hypot)|\bDate\b|performance|document|window|cars\[0\]|commands\[0\]/);
    }
  });

  it('takes any seat for a person: the computer drives those without a command', () => {
    const race = createRace({ level: 'normal', mode: 'race', seed: 2, cars: KINDS.map((car) => ({ car, driver: 'norbert' })) });
    for (let i = 0; i < 1200; i++) step(race, [null, null, { pull: 0, use: false }, null]);
    expect(race.thumbs.map(({ past }) => past.length > 0)).toEqual([true, true, false, true]);
    expect(Math.min(...race.cars.filter((_, i) => i !== 2).map(({ s }) => s))).toBeGreaterThan(race.cars[2].s);
  });

  it('costs less than 60 microseconds a step, with four thumbs and every thing', () => {
    compete('average', 'normal', 1); // the first race pays for the compiler
    const start = performance.now();
    let steps = 0;
    for (const seed of [2, 3]) compete('average', 'normal', seed, { watch: () => steps++ });
    expect(((performance.now() - start) / steps) * 1000).toBeLessThan(60);
  });
});

it('is the street of the direction: 1,461 m long and 136 m down, with bends that one can see', () => {
  const { x, y, z } = STREET.line;
  const last = x.length - 1;
  expect(STREET.length).toBeCloseTo(1461, 0);
  expect(y[last]).toBeCloseTo(-136, 0);
  for (let i = 1; i <= last; i++) expect(Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1])).toBeCloseTo(0.5, 2);
  expect(Object.values(THINGS).every((thing) => thing!.mass > 0)).toBe(true);
});
