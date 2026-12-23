import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ANSWER_PLAY } from '../../../e2e/pace';
import { simulate } from '../../../e2e/simulate';
import game from './index';
import play from './play.e2e';
import { HINT_AFTER } from './rules';

vi.mock('@playwright/test', async () => (await import('../../../e2e/simulate')).playwright);
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

const seeds = [1, 2, 3, 4, 5];

it.each(seeds)('sees the touch of the hint that is lost, although the bubble opens by itself later: seed %i', async (seed) => {
  expect(ANSWER_PLAY).toBeLessThan(HINT_AFTER);
  await expect(simulate(game, play, seed, { drop: (touch) => touch === 1 })).rejects.toThrow('answer 1 of the game');
});

it.each(seeds)('sees any other touch that is lost: seed %i', async (seed) => {
  const { touches } = await simulate(game, play, seed);
  for (let lost = 2; lost <= touches; lost++) await expect(simulate(game, play, seed, { drop: (touch) => touch === lost }), `touch ${lost}`).rejects.toThrow();
});
