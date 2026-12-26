import { expect, test } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { cellRect, layoutOf, upright, WIDE } from './layout';
import { decodeSave, generatePuzzle, puzzlesPerRound, solvePuzzle } from './rules';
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

  let pickedPuzzle = -1;
  let pickedCell = -1;
  let lastPosition = '';
  let lastDecoded: ReturnType<typeof decodeSave> = null;
  await round.untilEnd(async () => {
    const line = await round.status.textContent();
    if (!line || line === texts.preparing) return;
    const position = await round.page.evaluate(() => {
      try {
        const raw = window.localStorage.getItem('stp-games.saved');
        const data: unknown = raw ? JSON.parse(raw) : null;
        if (!data || typeof data !== 'object') return '';
        const games = (data as Record<string, unknown>).games;
        if (!games || typeof games !== 'object') return '';
        const entry = (games as Record<string, unknown>)['enclos-a-calcul'];
        if (!entry || typeof entry !== 'object') return '';
        const kept = (entry as Record<string, unknown>).round;
        if (!kept || typeof kept !== 'object') return '';
        const pos = (kept as Record<string, unknown>).position;
        return typeof pos === 'string' ? pos : '';
      } catch {
        return '';
      }
    });
    if (position !== lastPosition) {
      lastPosition = position;
      lastDecoded = decodeSave(position);
    }
    const decoded = lastDecoded;
    const pIdx = decoded ? decoded.saved.puzzleIndex : 0;
    if (pIdx >= queues.length) return;
    const cur = queues[pIdx];
    const cIdx = decoded
      ? decoded.saved.values.findIndex((v, i) => v !== cur.solution[i])
      : 0;
    if (cIdx < 0) return;
    if (pickedPuzzle !== pIdx || pickedCell !== cIdx) {
      const cr = cellRect(layout.board, cur.size, cIdx);
      await round.tap((cr.x + cr.width / 2) / layout.width, (cr.y + cr.height / 2) / layout.height);
      pickedPuzzle = pIdx;
      pickedCell = cIdx;
    } else {
      const digit = cur.solution[cIdx];
      const dr = layout.digits(cur.size)[digit - 1];
      await round.tap((dr.x + dr.width / 2) / layout.width, (dr.y + dr.height / 2) / layout.height);
      pickedCell = -1;
    }
  }, { timeout: 60_000, interval: 60 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Bravo !');
}
