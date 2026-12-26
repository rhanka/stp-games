import { expect, test } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { makeLayout, VIEW } from './layout';
import { generateStage, ROUND_STAGES } from './rules';
import { fr } from './texts';

/** Plays a complete 3-grid facile round by tapping each white cell and its solution digit. */
export default async function playFullRound(round: FullRound): Promise<void> {
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  const roundSeed = (Math.floor(createRandom(Number(seed))() * 0x100000000) >>> 0);

  await round.choose('2D');
  await round.start();

  for (let s = 0; s < ROUND_STAGES; s++) {
    let label = '';
    const tag = `${s + 1}/${ROUND_STAGES}`;
    for (let tries = 0; tries < 20; tries++) {
      label = (await round.page.locator('.g-capsule-name').textContent()) ?? '';
      if (label.includes(tag)) break;
      await round.page.waitForTimeout(200);
    }
    if (!label.includes(tag)) {
      throw new Error(`Stage ${tag} did not load: ${label}`);
    }
    const puzzle = generateStage('facile', roundSeed, s);
    if (!label.includes(fr.stageNames[puzzle.nameIndex])) {
      throw new Error(`Unexpected stage: ${label} (expected ${fr.stageNames[puzzle.nameIndex]})`);
    }
    const layout = makeLayout(undefined, puzzle.size);
    for (let k = 0; k < puzzle.whiteCells.length; k++) {
      const idx = puzzle.whiteCells[k];
      const digit = puzzle.solution[idx] + 1;
      const cell = layout.cellRects[idx];
      await round.tap((cell.x + cell.width / 2) / VIEW.width, (cell.y + cell.height / 2) / VIEW.height);
      const btn = layout.buttons[`d${digit}` as 'd1'];
      await round.tap((btn.x + btn.width / 2) / VIEW.width, (btn.y + btn.height / 2) / VIEW.height);
    }
  }
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
}
