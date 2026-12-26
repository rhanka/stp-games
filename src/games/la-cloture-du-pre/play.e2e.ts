import { expect, test } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { edgeMidpoint, layoutOf, upright, WIDE } from './layout';
import { generatePuzzle, PUZZLES_PER_ROUND, solvePuzzle } from './rules';
import { texts } from './texts';

/** Reads the board layout matching the current screen shape (upright in simulate.ts or portrait, wide on desktop). */
async function currentLayout(round: FullRound) {
  const board = round.page.locator('.stage .board');
  const box = 'boundingBox' in board && typeof board.boundingBox === 'function' ? await board.boundingBox() : null;
  if (!box || box.height <= 0 || box.width / box.height < 1.2) return upright;
  const width = (box.width / box.height) * WIDE.height;
  return layoutOf({ width, height: WIDE.height, wide: true, over: { left: 0, right: 0 } });
}

/** Plays a full Free easy round using the seed recorded by the test runner (never depends on UTC midnight). */
export default async function play(round: FullRound): Promise<void> {
  const rawSeed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!rawSeed) throw new Error('The seed of the round is not known');
  const roundSeed = Math.floor(createRandom(Number(rawSeed))() * 0x7ffffffe) + 1;

  await round.choose('Facile');
  await round.choose('Libre');
  await round.start();
  const layout = await currentLayout(round);

  const queues = Array.from({ length: PUZZLES_PER_ROUND }, (_, i) => {
    const puzzle = generatePuzzle('facile', roundSeed, i);
    const solution = solvePuzzle(puzzle);
    if (!solution) throw new Error(`Could not solve puzzle ${i + 1}`);
    const edges: number[] = [];
    for (let e = 0; e < solution.length; e++) if (solution[e] === 1) edges.push(e);
    return { size: puzzle.size, edges };
  });

  const wonPrefix = `${texts.puzzleLabel} `;
  let pIdx = 0;
  let eIdx = 0;
  let waitingNext = false;
  await round.untilEnd(async () => {
    const line = await round.status.textContent();
    if (!line || line === texts.preparing) return;
    if (line.startsWith(wonPrefix)) {
      if (!waitingNext) {
        waitingNext = true;
        pIdx++;
        eIdx = 0;
      }
      return;
    }
    waitingNext = false;
    if (pIdx >= queues.length) return;
    if (eIdx >= queues[pIdx].edges.length) {
      if (pIdx + 1 < queues.length) {
        pIdx++;
        eIdx = 0;
      } else {
        return;
      }
    }
    const cur = queues[pIdx];
    const pt = edgeMidpoint(layout.board, cur.size, cur.edges[eIdx++]);
    await round.tap(pt.x / layout.width, pt.y / layout.height);
  }, { timeout: 60_000, interval: 60 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Bravo !');
}
