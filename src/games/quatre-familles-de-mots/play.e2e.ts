import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { slotRect, upright, VIEW } from './layout';
import { BOARDS_FR } from './words';

const toFrac = (x: number, y: number) => ({ x: x / VIEW.width, y: y / VIEW.height });
const SUBMIT_PT = toFrac(
  upright.buttons.submit.x + upright.buttons.submit.width / 2,
  upright.buttons.submit.y + upright.buttons.submit.height / 2,
);
const NEXT_PT = toFrac(
  upright.nextBtn.x + upright.nextBtn.width / 2,
  upright.nextBtn.y + upright.nextBtn.height / 2,
);
const SLOT_PT = (solvedRows: number, pos: number) => {
  const r = slotRect(upright, solvedRows, pos);
  return toFrac(r.x + r.width / 2, r.y + r.height / 2);
};

const easyBoards = BOARDS_FR.filter((b) => b.level === 'facile');

function findBoard(words: readonly string[]) {
  const set = new Set(words);
  return easyBoards.find((b) => b.families.every((f) => f.words.every((w) => set.has(w.text)))) ?? null;
}

/** Plays a full two-board Easy French round purely by touches and aria-live plaque announcements. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.choose('Français');
  await round.start();

  for (let boardIdx = 0; boardIdx < 2; boardIdx++) {
    // Read all 16 plaque words by tapping each once to hear it in status, then untapping it.
    const remaining: string[] = [];
    for (let i = 0; i < 16; i++) {
      const pt = SLOT_PT(0, i);
      await round.tap(pt.x, pt.y);
      const msg = (await round.status.textContent()) ?? '';
      const m = /^(.+) choisi \(\d\/4\)\.$/.exec(msg);
      if (!m) throw new Error(`Expected word announcement at slot ${i}, got: ${msg}`);
      remaining.push(m[1]);
      await round.tap(pt.x, pt.y);
    }

    const board = findBoard(remaining);
    if (!board) throw new Error(`No matching Easy French board for: ${remaining.join(', ')}`);

    // Solve 3 families; the 4th clasps automatically.
    for (let solved = 0; solved < 3; solved++) {
      const famWords = board.families[solved].words.map((w) => w.text);
      for (const word of famWords) {
        const pos = remaining.indexOf(word);
        if (pos < 0) throw new Error(`Word ${word} missing from remaining list`);
        const pt = SLOT_PT(solved, pos);
        await round.tap(pt.x, pt.y);
      }
      await round.tap(SUBMIT_PT.x, SUBMIT_PT.y);
      const famSet = new Set(famWords);
      for (let i = remaining.length - 1; i >= 0; i--) {
        if (famSet.has(remaining[i])) remaining.splice(i, 1);
      }
    }

    if (boardIdx === 0) {
      await round.tap(NEXT_PT.x, NEXT_PT.y);
    }
  }

  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  const endText = (await round.page.locator('.end').textContent()) ?? '';
  const hasFamilyTitle = easyBoards.some((b) => b.families.some((f) => endText.includes(f.title)));
  if (!hasFamilyTitle) throw new Error(`Expected a known French family title in end message, got: ${endText}`);
}
