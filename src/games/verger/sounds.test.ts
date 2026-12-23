import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { advance, createEar, createTestContext, press, tap } from '../../core/testing';
import module from './index';
import { boardGeom, buttonRects, centreX, centreY } from './layout';
import { FREE_LEVEL } from './levels';
import { colOf, createRun, neighbours, peekSwap, rowOf } from './rules';

const { meta } = module;
const geom = boardGeom(FREE_LEVEL.cols, FREE_LEVEL.rows);

function start(seed: number) {
  const ear = createEar();
  const game = module.create(createTestContext({ seed, meta, options: { mode: 'libre', vue: '2d' }, sound: ear.sound }));
  /** The same board, to know the moves. */
  const state = createRun(FREE_LEVEL, createRandom(seed));
  const swaps = state.fruit.flatMap((_, a) => neighbours(state, a).map((b) => ({ a, b })));
  const touch = (cell: number) => ear.of(() => tap(game, centreX(geom, colOf(state, cell)), centreY(geom, rowOf(state, cell))));
  return { ear, game, touch, good: swaps.find((swap) => peekSwap(state, swap))!, bad: swaps.find((swap) => !peekSwap(state, swap))! };
}

it('is heard when a fruit is chosen, and when a swap is refused', () => {
  const { touch, bad } = start(3);
  expect(touch(bad.a)).toEqual(['tap']);
  expect(touch(bad.a), 'put back').toEqual(['tap']);
  expect(touch(bad.a)).toEqual(['tap']);
  expect(touch(bad.b)).toEqual(['error']);
});

it('is heard when the fruits are gathered, and once more for the chain that follows', () => {
  const rounds = Array.from({ length: 12 }, (_, seed) => {
    const { ear, game, touch, good } = start(seed);
    touch(good.a);
    expect(touch(good.b), 'the fruits are still on their way').toEqual([]);
    return ear.of(() => advance(game, 8)).filter((effect) => effect !== 'card').join(' ');
  });
  expect(new Set(rounds)).toEqual(new Set(['pop', 'pop step']));
});

it('is heard when the fruits are mixed, and at the edge of the orchard', () => {
  const { ear, game } = start(3);
  const { x, y, width, height } = buttonRects('libre').shuffle;
  expect(ear.of(() => { tap(game, x + width / 2, y + height / 2); advance(game, 1); })).toEqual(['card']);
  // The cursor begins in the corner. Without a chosen fruit, an arrow only walks.
  tap(game, centreX(geom, 0), centreY(geom, 0));
  press(game, 'primary');
  press(game, 'primary');
  expect(ear.of(() => press(game, 'up'))).toEqual(['error']);
});
