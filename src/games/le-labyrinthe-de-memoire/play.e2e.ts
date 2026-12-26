import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { makeLayout, VIEW } from './layout';
import { ROUND_STAGES, solveVault, vaultsOfLevel } from './rules';
import { fr } from './texts';

const layout = makeLayout();
const facileVaults = vaultsOfLevel('facile');

/** Plays a complete 3-vault facile round by matching each vault title and tapping its shortest valid route. */
export default async function playFullRound(round: FullRound): Promise<void> {
  await round.choose('2D');
  await round.start();

  for (let s = 0; s < ROUND_STAGES; s++) {
    const tag = `${s + 1}/${ROUND_STAGES}`;
    let label = '';
    for (let wait = 0; wait < 50; wait++) {
      label = (await round.page.locator('.g-capsule-name').textContent()) ?? '';
      if (label.includes(tag)) break;
      await round.page.waitForTimeout(100);
    }
    if (!label.includes(tag)) {
      throw new Error(`Stage ${tag} did not load: ${label}`);
    }
    const vault = facileVaults.find((v) => label.includes(fr.stageNames[v.nameIndex]));
    if (!vault) {
      throw new Error(`Unknown vault: ${label}`);
    }
    const sol = solveVault(vault);
    if (!sol) {
      throw new Error(`Unsolvable vault: ${vault.index}`);
    }
    for (let i = 0; i < sol.path.length; i++) {
      const cell = layout.cellRects[sol.path[i]];
      const cx = (cell.x + cell.width / 2) / VIEW.width;
      const cy = (cell.y + cell.height / 2) / VIEW.height;
      await round.tap(cx, cy);
    }
  }
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
}
