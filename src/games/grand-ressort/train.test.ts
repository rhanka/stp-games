import { expect, it } from 'vitest';
import { type Input, placeHero, placeMover, readLevel, type State, TILE, tileAt } from '../../platform';
import { LEVELS } from './levels';
import { createToy, feelOf, stepToy } from './toy';
import { isWagon, type Wagon } from './train';

const level = readLevel(LEVELS.find(({ id }) => id === 'train')!);
const topAt = (column: number) => { let row = -1; for (let y = 0; y < 40; y++) if (tileAt(level, column, y) & TILE.solid) row = y; return row + 1; };
const wagonsOf = (flies: boolean) => level.movers!.flatMap((one, i) => (isWagon(one) && one.round && !!one.flight === flies ? [{ i, one: one as Wagon }] : []));

const STILL: Input = { x: 0 };
const wait = (state: State) => stepToy(level, state, STILL, 'normal', feelOf('normal'));
/** Stays on the train without a move until it is on a floor or down. */
const ride = (state: State) => { for (let n = 0; n < 1200 && !state.falls && !state.down && (n < 2 || state.hero.rider >= 0 || !state.hero.ground); n++) wait(state); };

/** The trains, how far a wagon has gone when somebody stands on it, and the first column of the tower and its width, both from where the wagon starts. */
const RIDES = [
  { name: 'the platform where the first train ends', flies: false, far: 18, tower: 26, wide: 5 },
  { name: 'the second tower', flies: true, far: 23, tower: 26, wide: 8 },
  { name: 'the third tower', flies: true, far: 49, tower: 53, wide: 8 },
  { name: 'the last tower, from the end of the flight', flies: true, far: 81, tower: 86, wide: 11 },
  { name: 'the last tower, from the foot of the flight', flies: true, far: 66, tower: 86, wide: 11 },
] as const;
it.each(RIDES)('sets down on $name whoever stays on the train without a move, on every wagon and at every place of it', ({ flies, far, tower, wide }) => {
  const [lost, missed]: [string[], string[]] = [[], []];
  const wagons = wagonsOf(flies);
  const numbers = wagons.map(({ i }) => i);
  expect(wagons.length).toBeGreaterThan(2);
  for (const { i, one } of wagons) {
    const start = createToy(level, 'normal', 1);
    const box = [0, 0, 0, 0, 0, 0];
    do { start.steps++; placeMover(one, start.steps, box); } while (box[1] < 0 || box[0] - one.x < far || box[0] - one.x > far + 1);
    const next = [0, 0, 0, 0, 0, 0];
    placeMover(one, start.steps + 1, next);
    // Every tenth of a tile, from one end to the other and a little beyond.
    for (let tenth = -3; tenth <= one.w * 10 + 3; tenth++) {
      const place = tenth / 10;
      const state = createToy(level, 'normal', 1);
      state.steps = start.steps;
      placeHero(state, box[0] + place, box[1] + one.h);
      // On board: its feet touch the wagon once it has moved. Else, at the very end behind, it has gone from under them before they were on it.
      const [reach, gone] = [state.hero.w / 2 - 0.001, next[0] - box[0]];
      if (place + reach <= gone || place - reach >= one.w + gone) continue;
      wait(state);
      // Between two wagons the feet touch both, and either may carry.
      if (!numbers.includes(state.hero.rider)) missed.push(`wagon ${i}, ${place}`);
      ride(state);
      const [from, { x, y, ground, rider }] = [Math.floor(one.x) + tower, state.hero];
      if (state.falls || state.down || !ground || rider >= 0 || x < from || x >= from + wide || y !== topAt(Math.floor(x))) lost.push(`wagon ${i}, ${place}: ${(x - from).toFixed(2)}, ${y.toFixed(2)}`);
    }
  }
  expect(lost).toEqual([]);
  expect(missed).toEqual([]);
}, 60_000);

it('sets down on the second tower whoever waits on the first one and does nothing', () => {
  const { one } = wagonsOf(true)[0];
  const [first, edge, tower, wide, lost] = [Math.floor(one.x), 4, 26, 8, [] as string[]];
  let taken = 0;
  for (let tenth = 0; tenth <= edge * 10 + 3; tenth++) for (let moment = 0; moment < 360; moment += 60) {
    const place = tenth / 10;
    const state = createToy(level, 'normal', 1);
    state.steps = 1440 + moment;
    placeHero(state, first + place, 3);
    for (let n = 0; n < 800 && (n < 2 || state.hero.rider < 0) && !state.down; n++) wait(state);
    // Too far from the edge: the train comes out in front.
    if (state.hero.rider < 0 && !state.down && !state.falls) continue;
    taken++;
    ride(state);
    const { x, y } = state.hero;
    if (state.falls || state.down || x < first + tower || x >= first + tower + wide || y !== topAt(Math.floor(x))) lost.push(`${place}, moment ${moment}: ${(x - first).toFixed(2)}, ${y.toFixed(2)}`);
  }
  expect(taken).toBeGreaterThan(5);
  expect(lost).toEqual([]);
}, 60_000);
