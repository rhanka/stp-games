import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { simulate } from '../../../e2e/simulate';
import game from './index';
import play from './play.e2e';

vi.mock('@playwright/test', async () => (await import('../../../e2e/simulate')).playwright);
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

/** The round of the release 51447746820: each touch took about a second of its runner, and the 61 s that the whole round had were over at the last one. */
const SEED = 4233162063;

it('ends on any runner, however long a touch takes', async () => {
  for (const busy of [20, 250, 1100, 4000]) expect((await simulate(game, play, SEED, { busy })).touches).toBe(53);
  expect((await simulate(game, play, SEED, { busy: 1100 })).seconds).toBeGreaterThan(61);
});

it('sees any touch that is lost', async () => {
  for (let lost = 1; lost <= 53; lost++) await expect(simulate(game, play, SEED, { drop: (touch) => touch === lost }), `touch ${lost}`).rejects.toThrow('No answer after 8 s of play');
}, 60_000);
