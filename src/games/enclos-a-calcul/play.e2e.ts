import { expect, test } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { cellRect, layoutOf, upright, WIDE } from './layout';
import { generatePuzzle, puzzlesPerRound, solvePuzzle } from './rules';
import { texts } from './texts';

async function currentLayout(round: FullRound) {
  const board = round.page.locator('.stage .board');
  const box = 'boundingBox' in board && typeof board.boundingBox === 'function' ? await board.boundingBox() : null;
  if (!box || box.height <= 0 || box.width / box.height < 1.2) return upright;
  const width = (box.width / box.height) * WIDE.height;
  return layoutOf({ width, height: WIDE.height, wide: true, over: { left: 0, right: 0 } });
}

export default async function play(round: FullRound): Promise<void> {
  const rawSeed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!rawSeed) throw new Error('The seed of the round is not known');
  const roundSeed = Math.floor(createRandom(Number(rawSeed))() * 0x7ffffffe) + 1;

  await round.choose('Facile');
  await round.choose('Libre');
  await round.start();
  const layout = await currentLayout(round);

  const count = puzzlesPerRound('facile');
  const queues = Array.from({ length: count }, (_, i) => {
    const puzzle = generatePuzzle('facile', roundSeed, i);
    const solution = solvePuzzle(puzzle);
    if (!solution) throw new Error(`Could not solve puzzle ${i + 1}`);
    return { size: puzzle.size, solution };
  });

  const won = (n: number) => texts.puzzleWon(n, count, 3);
  let pIdx = 0;
  let cIdx = 0;
  let pickedCell = -1;
  let waitingNext = false;
  await round.untilEnd(async () => {
    // The shell keeps French punctuation with the word before it.
    const line = (await round.status.textContent())?.replace(/\s+/g, ' ').trim();
    if (!line || line === texts.preparing) return;
    if (waitingNext) {
      if (line === won(pIdx)) return;
      waitingNext = false;
    }
    if (pIdx >= queues.length) return;
    if (line === won(pIdx + 1)) {
      waitingNext = true;
      pIdx++;
      cIdx = 0;
      pickedCell = -1;
      return;
    }
    const cur = queues[pIdx];
    if (cIdx >= cur.size * cur.size) return;
    if (pickedCell !== cIdx) {
      const cr = cellRect(layout.board, cur.size, cIdx);
      await round.tap((cr.x + cr.width / 2) / layout.width, (cr.y + cr.height / 2) / layout.height);
      pickedCell = cIdx;
    } else {
      const digit = cur.solution[cIdx];
      const dr = layout.digits(cur.size)[digit - 1];
      await round.tap((dr.x + dr.width / 2) / layout.width, (dr.y + dr.height / 2) / layout.height);
      pickedCell = -1;
      cIdx++;
    }
  }, { timeout: 60_000, interval: 60 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Bravo !');
}
