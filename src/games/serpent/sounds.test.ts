import { expect, it } from 'vitest';
import type { GameContext } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createEar, createTestContext, press } from '../../core/testing';
import module, { BOARD_X, BOARD_Y } from './index';
import { createGame, SPEEDS } from './rules';

/** The first fruit is in front of the snake, which only has to go. */
const seed = Array.from({ length: 500 }, (_, i) => i).find((one) => {
  const { fruit, snake } = createGame(createRandom(one), 'stop');
  return fruit!.y === snake[0].y && fruit!.x > snake[0].x;
})!;
const create = (sound: GameContext['sound']) => module.create(createTestContext({ seed, meta: module.meta, sound }));

it('is heard when a fruit is eaten, then when the snake stops, not at each square', () => {
  const ear = createEar();
  const game = create(ear.sound);
  const heard = ear.of(() => {
    press(game, 'right');
    advance(game, 10);
  });
  expect(heard).toEqual(['pickup', 'error']);
  expect(game.outcome.value?.result).toBe('lost');
});

it('waits for the head to reach the fruit, one square later', () => {
  const waits: (number | undefined)[] = [];
  const game = create((_, after) => waits.push(after));
  press(game, 'right');
  advance(game, 10);
  expect(waits[0]).toBeCloseTo(1 / SPEEDS.medium.stepsPerSecond);
});

it('knocks once on a half turn, however long the finger goes on', () => {
  const ear = createEar();
  const game = create(ear.sound);
  expect(ear.of(() => press(game, 'left'))).toEqual(['tap']);
  expect(ear.of(() => press(game, 'left')), 'asked again').toEqual(['tap']);
  const y = BOARD_Y + 100;
  expect(ear.of(() => {
    game.input({ type: 'pointer', phase: 'down', x: BOARD_X + 200, y });
    for (const x of [160, 120, 80, 40]) game.input({ type: 'pointer', phase: 'move', x: BOARD_X + x, y });
    game.input({ type: 'pointer', phase: 'up', x: BOARD_X + 40, y });
  })).toEqual(['tap']);
  expect(ear.of(() => press(game, 'up')), 'a turn is silent').toEqual([]);
});
