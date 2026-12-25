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
  const lost: string[] = [];
  const wagons = wagonsOf(flies);
  expect(wagons.length).toBeGreaterThan(2);
  for (const { i, one } of wagons) {
    const start = createToy(level, 'normal', 1);
    const box = [0, 0, 0, 0, 0];
    do { start.steps++; placeMover(one, start.steps, box); } while (box[1] < 0 || box[0] - one.x < far || box[0] - one.x > far + 1);
    let held = 0;
    // From one end to the other and a little beyond, wherever it stands on the wagon after a step.
    for (let place = -0.3; place < one.w + 0.31; place += 0.1) {
      const state = createToy(level, 'normal', 1);
      state.steps = start.steps;
      placeHero(state, box[0] + place, box[1] + one.h);
      wait(state);
      if (state.hero.rider !== i) continue;
      held++;
      ride(state);
      const [from, { x, y, ground, rider }] = [Math.floor(one.x) + tower, state.hero];
      if (state.falls || state.down || !ground || rider >= 0 || x < from || x >= from + wide || y !== topAt(Math.floor(x))) lost.push(`wagon ${i}, ${place.toFixed(1)}: ${(x - from).toFixed(2)}, ${y.toFixed(2)}`);
    }
    // The whole wagon, and an edge of the feet at each end.
    expect(held, `wagon ${i}`).toBeGreaterThan(one.w / 0.1 + 3);
  }
  expect(lost).toEqual([]);
}, 60_000);

it('sets down on the second tower whoever waits on the first one and does nothing', () => {
  const { one } = wagonsOf(true)[0];
  const [first, edge, tower, wide, lost] = [Math.floor(one.x), 4, 26, 8, [] as string[]];
  let taken = 0;
  for (let place = edge - 4; place < edge + 0.3; place += 0.1) for (let moment = 0; moment < 360; moment += 60) {
    const state = createToy(level, 'normal', 1);
    state.steps = 1440 + moment;
    placeHero(state, first + place, 3);
    for (let n = 0; n < 800 && (n < 2 || state.hero.rider < 0) && !state.down; n++) wait(state);
    // Too far from the edge: the train comes out in front.
    if (state.hero.rider < 0 && !state.down && !state.falls) continue;
    taken++;
    ride(state);
    const { x, y } = state.hero;
    if (state.falls || state.down || x < first + tower || x >= first + tower + wide || y !== topAt(Math.floor(x))) lost.push(`${place.toFixed(1)}, moment ${moment}: ${(x - first).toFixed(2)}, ${y.toFixed(2)}`);
  }
  expect(taken).toBeGreaterThan(5);
  expect(lost).toEqual([]);
}, 60_000);
