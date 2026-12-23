// The full-round scripts of the educational games and of the witness, played without a browser: the real game, the real script, and a clock that
// jumps. It shows that they end in the time they say, and that a round that ends badly fails them.
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { GameModule } from '../src/core/contract';
import { withParts } from '../src/core/parts';
import { ids, LONG_ROUNDS, scriptOf, tested } from './catalogue';
import { COST } from './cost';
import type { PlayFullRound } from './play';
import { WITNESS } from './selection';
import { simulate } from './simulate';

vi.mock('@playwright/test', async () => (await import('./simulate')).playwright);

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

/** The scripts of the educational games and of the witness, whose round every pull request plays: they know the round from its seed, and never wait for anything that moves by itself. */
const known: [id: string, game: GameModule, script: PlayFullRound][] = [];
for (const id of tested.filter((one) => existsSync(scriptOf(one)))) {
  const { default: alone } = (await import(`../src/games/${id}/index.ts`)) as { default: GameModule };
  // With its first part, as the page gives it.
  const part = alone.meta.parts?.first && ((await import(`../src/games/${id}/parts/${alone.meta.parts.first}.ts`)) as { default: unknown }).default;
  const game = withParts(alone, () => part);
  if (game.meta.educational || id === WITNESS) known.push([id, game, ((await import(`../src/games/${id}/play.e2e.ts`)) as { default: PlayFullRound }).default]);
}

test('every script to play is here, unless only some games are tested', () => {
  expect(known.length > 0 || tested.length < ids.length).toBe(true);
});

test.each(known)('the script of %s', async (id, game, script) => {
  let longest = 0;
  for (let seed = 1; seed <= 25; seed++) {
    longest = Math.max(longest, (await simulate(game, script, seed)).seconds);
    // Its result counts: a round that ends badly fails the script.
    await expect(simulate(game, script, seed, { lost: true })).rejects.toThrow('Never seen');
  }
  console.log(`${id}: the script lasts ${longest.toFixed(0)} s at most`);
  expect(LONG_ROUNDS[id] ?? COST.check.script).toBeGreaterThan(longest + 5);
});
