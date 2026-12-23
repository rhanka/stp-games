import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { simulate } from '../../../e2e/simulate';
import game from './index';
import play from './play.e2e';

vi.mock('@playwright/test', async () => (await import('../../../e2e/simulate')).playwright);
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

it('wins on every seed, and fails when the round is not won', async () => {
  for (let seed = 1; seed <= 40; seed++) await simulate(game, play, seed);
  await expect(simulate(game, play, 1, { lost: true })).rejects.toThrow('the round was not won');
});

it('sees the touches that are lost, even in a round that could be won without them', async () => {
  // With the first five touches of every ten lost, the former script won this round after 155 pairs.
  await expect(simulate(game, play, 1804174910, { drop: (touch) => touch % 10 >= 1 && touch % 10 <= 5 })).rejects.toThrow('No answer after 8 s of play, answer 1 of the game');
});

it.each([1, 7, 1804174910])('sees a single touch that is lost, whichever it is: seed %i', async (seed) => {
  const { touches } = await simulate(game, play, seed);
  // The last one can come while the winning fall ends: the game needs it no more.
  for (let lost = 1; lost < touches; lost++) await expect(simulate(game, play, seed, { drop: (touch) => touch === lost }), `touch ${lost}`).rejects.toThrow('No answer after 8 s of play');
});
