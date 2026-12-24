import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { simulate } from '../../../e2e/simulate';
import game from './index';
import part from './parts/apprendre';
import play from './play.e2e';
import { store } from './store';

vi.mock('@playwright/test', async () => (await import('../../../e2e/simulate')).playwright);
/** As in a new browser: the school keeps the step that a lesson has reached. */
const round = (accidents: { busy?: number; drop?: (touch: number) => boolean }) => {
  store.keep('tour', 0);
  return simulate(game, play, 1, { ...accidents, part });
};

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

/** Six steps, four moves of two touches, then the button that ends the lesson. */
const TOUCHES = 6 + 4 * 2 + 1;

it('gives each touch once, however long it takes', async () => {
  for (const busy of [20, 250, 1100, 4000]) expect((await round({ busy })).touches).toBe(TOUCHES);
});

it('sees any touch that is lost', async () => {
  for (let lost = 1; lost <= TOUCHES; lost++) await expect(round({ drop: (touch) => touch === lost }), `touch ${lost}`).rejects.toThrow('No answer after 8 s of play');
});
