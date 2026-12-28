import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { placeUpright } from '../../shell/placeBoard';
import { makeLayout, VIEW } from './layout';
import { N, ROUND_STAGES, stagesOfLevel, vBit } from './rules';
import { fr } from './texts';

// The phone of the checks (360 x 640) now gives the game its upright stage: 336 x 556 below the bar, message band kept.
// A tap is given in the box of the game, so a cell is its place in that box, whatever the screen around it.
const placed = placeUpright({ width: 336, height: 556 }, VIEW.width, null, true);
const layout = makeLayout(placed.shape, false);
const facileStages = stagesOfLevel('facile');

/** Plays a complete 3-sculpture facile round by reading each stage name and tapping its plinth columns. */
export default async function playFullRound(round: FullRound): Promise<void> {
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
    const stage = facileStages.find((st) => label.includes(fr.stageNames[st.nameIndex]));
    if (!stage) {
      throw new Error(`Unknown stage: ${label}`);
    }
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        let h = 0;
        for (let y = 0; y < N; y++) {
          if ((stage.witnessMask & vBit(x, y, z)) !== 0) h++;
        }
        if (h === 0) continue;
        const cell = layout.cellRects[z * N + x];
        const cx = (cell.x + cell.width / 2) / layout.width;
        const cy = (cell.y + cell.height / 2) / layout.height;
        for (let k = 0; k < h; k++) {
          await round.tap(cx, cy);
        }
      }
    }
  }
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
}
