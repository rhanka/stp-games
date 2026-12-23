import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ANSWER_PLAY } from '../../../e2e/pace';
import { simulate } from '../../../e2e/simulate';
import { withParts } from '../../core/parts';
import { fullRound } from './fullRound';
import alone from './index';
import book from './parts/histoires';
import play from './play.e2e';
import { HINT_AFTER } from './rules';

vi.mock('@playwright/test', async () => (await import('../../../e2e/simulate')).playwright);
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

/** With its stories, as the page gives them. */
const game = withParts(alone, () => book);
const seeds = [1, 2, 3, 4, 5];

it.each(seeds)('sees the touch of the hint that is lost, although the bubble opens by itself later: seed %i', async (seed) => {
  expect(ANSWER_PLAY).toBeLessThan(HINT_AFTER);
  await expect(simulate(game, play, seed, { drop: (touch) => touch === 1 })).rejects.toThrow('answer 1 of the game');
});

it.each(seeds)('sees any other touch that is lost, but those that only pass the end of a story, which goes on by itself: seed %i', async (seed) => {
  const { touches } = await simulate(game, play, seed);
  const taps = fullRound(seed, 'libre', 'fr', book);
  expect(touches).toBe(taps.length);
  for (let lost = 2; lost <= touches; lost++) {
    const round = simulate(game, play, seed, { drop: (touch) => touch === lost });
    // Over the landscape: see SKY in fullRound.ts.
    if (taps[lost - 1].y < 0.1) await expect(round, `touch ${lost}`).resolves.toBeDefined();
    else await expect(round, `touch ${lost}`).rejects.toThrow();
  }
});
