import { afterEach, expect, it, vi } from 'vitest';
import type { FullRound } from '../../../e2e/play';
import { RoundEnded } from '../../../e2e/touch';
import play from './play.e2e';

// The script only asks whether something is visible.
vi.mock('@playwright/test', () => ({
  test: { setTimeout: () => {} },
  expect: (target: { isVisible(): Promise<boolean> }, message: string) => ({
    toBeVisible: async () => {
      if (!(await target.isVisible())) throw new Error(message);
    },
  }),
}));

afterEach(() => void vi.useRealTimers());

/** A round that ends just before the tap number `last`, which the driver then refuses. */
async function playUntil(last: number, title: string, refusal: Error = new RoundEnded()) {
  vi.useFakeTimers({ toFake: ['Date'] });
  let taps = 0;
  const ended = () => taps >= last;
  const began = Date.now();
  const page = {
    evaluateHandle: async () => ({ evaluate: async () => (Date.now() - began) / 1000 }),
    locator: () => ({ isVisible: async () => ended() }),
    getByRole: (_role: string, { name }: { name: string }) => ({ isVisible: async () => ended() && name === title }),
    waitForTimeout: async (ms: number) => void vi.advanceTimersByTime(ms),
  };
  const tap = async () => {
    taps++;
    if (ended()) throw refusal;
  };
  const error = await play({ page, choose: async () => {}, start: async () => {}, tap } as unknown as FullRound)
    .then(() => '', (thrown: Error) => thrown.message);
  return { error, taps };
}

it.each([5, 6])('wins when the round ends between the look and the tap %i', async (last) => {
  expect(await playUntil(last, 'Gagné !')).toEqual({ error: '', taps: 6 });
});

it('stops at once and fails when that round is not won, or when the tap fails for another reason', async () => {
  expect(await playUntil(5, 'Pas cette fois')).toEqual({ error: 'the round was not won', taps: 6 });
  expect(await playUntil(5, 'Gagné !', new Error('it fell on a link'))).toEqual({ error: 'it fell on a link', taps: 5 });
});

it('says that the round has no end after enough pairs, whatever the time of each one', async () => {
  expect(await playUntil(Infinity, '')).toEqual({ error: 'No end after 160 pairs', taps: 320 });
});
