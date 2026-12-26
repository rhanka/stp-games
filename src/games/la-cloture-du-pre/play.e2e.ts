import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { edgeMidpoint, upright } from './layout';
import { dailySeed, generatePuzzle, solvePuzzle } from './rules';
import { texts } from './texts';

/** Plays today's easy puzzle by solving it with rules.ts and tapping each fence edge. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.choose('Du jour');
  await round.start();
  const puzzle = generatePuzzle('facile', dailySeed(new Date()), 0);
  const solution = solvePuzzle(puzzle);
  if (!solution) throw new Error('Could not solve daily puzzle');
  const edges: number[] = [];
  for (let e = 0; e < solution.length; e++) if (solution[e] === 1) edges.push(e);
  let idx = 0;
  await round.untilEnd(async () => {
    const line = await round.status.textContent();
    if (line === texts.preparing || idx >= edges.length) return;
    const pt = edgeMidpoint(upright.board, puzzle.size, edges[idx++]);
    await round.tap(pt.x / 360, pt.y / 556);
  }, { timeout: 60_000, interval: 180 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Bravo !');
}
