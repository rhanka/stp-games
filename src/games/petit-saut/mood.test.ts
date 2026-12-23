import { expect, it } from 'vitest';
import { createMood } from './mood';
import type { Flight, Giant, World } from './rules';

const STEP = 0.1;

/** Two meadows, then two paths, and so on. The path of row 30 has a jet: it spouts for one second out of eight, and warns for one second before. Chapters: calm, effort, calm. */
function setUp() {
  const rows = Array.from({ length: 60 }, (_, i) => ({ kind: i % 4 < 2 ? 'meadow' : 'path', ...(i === 30 && { trap: { kind: 'jets', strikes: true, period: 8, hot: 1, warn: 1, cells: [{ column: 2, at: 4 }] } }) }));
  const chapter = (idea: string, from: number, length: number) => ({ idea, also: null, from, length, first: false });
  const world = {
    rows, time: 0, hog: { row: 0 }, flight: null, giant: null, end: null,
    outline: { chapters: [chapter('calm', 0, 9), chapter('road', 9, 11), chapter('calm', 20, 40)] },
  } as unknown as World;
  const step = createMood(world);
  const stay = (seconds: number) => {
    let mood = 0;
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      world.time += STEP;
      mood = step();
    }
    return mood;
  };
  const go = (row: number, seconds = STEP) => {
    world.hog.row = row;
    return stay(seconds);
  };
  return { world, stay, go };
}

it('rises for a series of rows, and comes down two seconds after a stop or at a step back', () => {
  const { stay, go } = setUp();
  for (let row = 1; row < 6; row++) expect(go(row, 0.3)).toBe(0);
  go(7, 0.3);
  expect(go(8)).toBeCloseTo(0.15);
  expect(stay(1.7)).toBeCloseTo(0.15);
  expect(stay(0.5)).toBe(0);
  for (let row = 9; row < 17; row++) go(row);
  expect(stay(0.5)).toBeCloseTo(0.15);
  expect(go(15)).toBe(0);
});

it('rises when an obstacle warns or acts here or on the next row, and for a moment after', () => {
  const { go, stay } = setUp();
  expect(go(29, 2.5)).toBeCloseTo(-0.2); // the breath alone: nothing before the third second
  expect(stay(1)).toBeCloseTo(-0.1);
  expect(stay(1.5)).toBeCloseTo(-0.1); // it has just stopped
  expect(stay(1.8)).toBeCloseTo(-0.2);
});

it('leaves alone a hero that is far from the obstacle, and one that waits on a plain path', () => {
  const { go } = setUp();
  expect(go(28, 8)).toBeCloseTo(-0.2);
  expect(go(18, 8)).toBe(0);
});

it('comes down for the breath after an effort, but not for the first rows', () => {
  const { go } = setUp();
  expect(go(1, 3)).toBe(0);
  expect(go(17, 3)).toBe(0);
  expect(go(20, 3)).toBeCloseTo(-0.2);
});

it('goes on as it was under a kite, and gives its drums to a giant until it is small again', () => {
  const { world, go, stay } = setUp();
  const before = go(20, 3);
  world.flight = {} as Flight;
  expect(go(35, 5)).toBe(before);
  world.flight = null;
  expect(go(36)).toBe(before); // the rows of the flight are no series
  world.giant = {} as Giant;
  expect(stay(1)).toBeCloseTo(0.35);
  world.giant = { leaving: true } as Giant;
  expect(stay(1)).toBe(0);
});
