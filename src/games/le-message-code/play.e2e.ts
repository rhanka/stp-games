import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { upright, VIEW } from './layout';
import { SENTENCES_FR } from './words';

const toFrac = (x: number, y: number) => ({ x: x / VIEW.width, y: y / VIEW.height });
const HINT_PT = toFrac(upright.buttons.hint.x + upright.buttons.hint.width / 2, upright.buttons.hint.y + upright.buttons.hint.height / 2);
const NEXT_PT = toFrac(upright.nextBtn.x + upright.nextBtn.width / 2, upright.nextBtn.y + upright.nextBtn.height / 2);
const KEY_PTS = upright.keys.map((k) => toFrac(k.x + k.width / 2, k.y + k.height / 2));

/** Plays a full 3-line Easy French round by touch, using hints and trying letters against live Easy feedback. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.choose('Français');
  await round.start();

  let hintsUsed = 0;
  let tryIdx = 0;
  const known = new Set<number>();

  await round.untilEnd(async () => {
    const msg = (await round.status.textContent()) ?? '';
    if (msg.includes('déchiffrée')) {
      hintsUsed = 0;
      tryIdx = 0;
      known.clear();
      await round.tap(NEXT_PT.x, NEXT_PT.y);
      return;
    }
    if (hintsUsed < 3) {
      hintsUsed++;
      await round.tap(HINT_PT.x, HINT_PT.y);
      const after = (await round.status.textContent()) ?? '';
      const m = /Indice : ([A-Z])/.exec(after);
      if (m) known.add(m[1].charCodeAt(0) - 65);
      return;
    }
    while (tryIdx < 26 && known.has(tryIdx)) tryIdx++;
    if (tryIdx >= 26) {
      known.clear();
      tryIdx = 0;
    }
    const letter = tryIdx++;
    await round.tap(KEY_PTS[letter].x, KEY_PTS[letter].y);
    const after = (await round.status.textContent()) ?? '';
    if (after.startsWith('Oui') || after.includes('fixé')) {
      known.add(letter);
      tryIdx = 0;
    }
  }, { timeout: 55_000, interval: 60 });

  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  const endText = (await round.page.locator('.end').textContent()) ?? '';
  const hasSentence = SENTENCES_FR.some((entry) => {
    const firstWord = entry.text.split(' ')[0];
    return endText.includes(entry.text) && endText.includes(firstWord);
  });
  if (!hasSentence) throw new Error(`Expected a known French sentence in end message, got: ${endText}`);
}
