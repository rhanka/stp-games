import { expect, it } from 'vitest';
import { placeHero, placeMover, readLevel, TILE, tileAt } from '../../platform';
import { LEVELS } from './levels';
import { createToy, feelOf, stepToy } from './toy';
import { isWagon } from './train';

const level = readLevel(LEVELS.find(({ id }) => id === 'train')!);
const topAt = (column: number) => { let row = -1; for (let y = 0; y < 40; y++) if (tileAt(level, column, y) & TILE.solid) row = y; return row + 1; };

/** The wagons of the last train, those that fly. */
const wagons = level.movers!.flatMap((one, i) => (isWagon(one) && one.flight ? [i] : []));

// How far the wagon has gone when the child stands on it: after the hammers, and at the foot of the flight.
it.each([['the tower before', 49], ['the last tower, after the flight', 66]] as const)('sets down on top of %s whoever stays on the train without a move, whichever wagon it is', (_, far) => {
  expect(wagons.length).toBeGreaterThan(0);
  for (const i of wagons) {
    const one = level.movers![i];
    const state = createToy(level, 'normal', 1);
    const box = [0, 0, 0, 0, 0];
    do { state.steps++; placeMover(one, state.steps, box); } while (box[1] < 0 || box[0] - one.x < far || box[0] - one.x > far + 1);
    placeHero(state, box[0] + one.w / 2, box[1] + one.h);
    const start = state.hero.x;
    // Until the wagon that carried it has gone into the tower.
    for (let n = 0; n < 900 && (n < 30 || state.hero.rider === i); n++) stepToy(level, state, { x: 0 }, 'normal', feelOf('normal'));
    expect(state.falls + state.down, `wagon ${i}`).toBe(0);
    expect(state.hero.x).toBeGreaterThan(start + 2);
    expect(state.hero.ground).toBe(true);
    expect(state.hero.y, `wagon ${i}`).toBe(topAt(Math.floor(state.hero.x)));
  }
});
