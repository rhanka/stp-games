import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { childShot } from './robot';
import { createGame, type Difficulty, shoot, STAGES, step, swap } from './rules';

/** The child sees the board for this long before moving, then drags for a while. Nothing moves meanwhile: thinking costs nothing. */
const REACTION = 0.4;
const DRAG = 0.6;
const ROUNDS = 10;

/** Rounds of five reefs won by the child, out of 60. */
function roundsWon(difficulty: Difficulty): number {
  let won = 0;
  for (let stage = 0; stage < STAGES; stage++) {
    for (let seed = 1; seed <= ROUNDS; seed++) {
      const random = createRandom(seed * 977 + stage);
      const state = createGame({ difficulty, stage, random: createRandom(seed) });
      for (let wait = 0; state.phase !== 'over'; step(state, STEP)) {
        wait = state.phase === 'aim' ? wait + STEP : 0;
        if (wait < REACTION + DRAG) continue;
        const shot = childShot(state, random);
        if (shot.swap) swap(state);
        state.angle = shot.angle;
        shoot(state);
      }
      if (state.won) won++;
    }
  }
  return won;
}

it('lets a child win the easy level, and asks for more at the next ones', () => {
  const rates = (['facile', 'moyen', 'difficile'] as const).map((difficulty) => roundsWon(difficulty) / (STAGES * ROUNDS));
  console.log(`child, rounds won: ${rates.map((rate) => `${Math.round(rate * 100)} %`).join(', ')}`);
  expect(rates[0]).toBeGreaterThanOrEqual(0.9);
  expect(rates[1]).toBeGreaterThanOrEqual(0.5);
  expect(rates[1]).toBeLessThan(rates[0]);
  expect(rates[2]).toBeLessThan(rates[1]);
}, 30_000);
