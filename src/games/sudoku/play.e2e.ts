import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { drawPuzzle } from './grids';
import { cellBox, type KeyId, PLAY_KEYS, VIEW } from './layout';
import { texts } from './texts';

/** The choices that the game opens with. */
const SIZE = 4;
const MODE = 'shapes';

/** Fills the empty cells one after the other with their right shape: the grid is drawn again with the rules of the game. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  // Written by e2e/fixtures.ts, which gives this seed to the first round.
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  const { givens, solution } = drawPuzzle(createRandom(Number(seed)), SIZE, 'easy');
  const at = (x: number, y: number) => tap(x / VIEW.width, y / VIEW.height);
  const press = (id: KeyId) => {
    const key = PLAY_KEYS[SIZE].find((one) => one.id === id)!;
    return at(key.x + key.width / 2, key.y + key.height / 2);
  };
  const empty = givens.flatMap((value, cell) => (value ? [] : [cell]));

  await start();
  await expect(status).toHaveText(texts.status.start[MODE]);
  for (const cell of empty) {
    const { x, y, pitch } = cellBox(SIZE, cell);
    await at(x + pitch / 2, y + pitch / 2);
    await expect(status).toHaveText(texts.status.cellChosen[MODE]);
    await press(solution[cell]);
    await expect(status).toHaveText(cell === empty.at(-1) ? texts.status.won : texts.status.placed(texts.symbol(MODE, solution[cell])));
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};

export default play;
