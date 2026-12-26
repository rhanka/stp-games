import { expect } from '@playwright/test';
import type { Direction, FullRound } from '../../../e2e/play';

// Blind cycle that keeps larger stones toward the bottom-left without reading the board.
const PATTERN: readonly Direction[] = ['left', 'down', 'right', 'down'];
const KEYS: Record<Direction, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
// Centre of the 'Terminer' button in the upright 360 x 480 layout (see layout.ts).
const FINISH = { x: 295 / 360, y: 444 / 480 };

async function playRound(round: FullRound, move: (direction: Direction) => Promise<void>, interval: number): Promise<void> {
  await round.choose('Facile');
  await round.start();
  let step = 0;
  let triedUp = false;
  await round.untilEnd(async () => {
    const said = (await round.status.textContent()) ?? '';
    if (said.includes('atteint le rang')) {
      await round.tap(FINISH.x, FINISH.y);
      return;
    }
    const blocked = said.includes('Rien ne bouge') && !triedUp;
    const direction = blocked ? 'up' : PATTERN[step++ % PATTERN.length];
    triedUp = direction === 'up';
    await move(direction);
  }, { timeout: 90_000, interval });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Score final');
}

/** Plays an easy round to its end by swipes alone, tapping 'Terminer' if the goal is reached first. */
export default function play(round: FullRound): Promise<void> {
  // Each swipe already spans more than the 150 ms move animation, so a short pause avoids buffering.
  return playRound(round, (direction) => round.swipe(direction), 40);
}

/** Same blind easy round played with the arrow keys, tapping 'Terminer' if the goal is reached first. */
export function byKeyboard(round: FullRound): Promise<void> {
  // Wait past the 150 ms move animation so the next keypress cannot overwrite the goal message.
  return playRound(round, (direction) => round.page.keyboard.press(KEYS[direction]), 160);
}
