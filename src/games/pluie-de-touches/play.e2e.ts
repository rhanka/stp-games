import { expect } from '@playwright/test';
import { frameClock } from '../../../e2e/frameClock';
import { LONGEST_FRAME } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { STEP } from '../../core/loop';
import { highwayLayout, PORTRAIT } from '../../note-highway/layout';
import { APPROACH, LEVELS } from '../../note-highway/rules';
import { tunes } from '../../note-highway/scores';
import { piano } from './piano';

const layout = highwayLayout(PORTRAIT);
const { bpm, tones } = tunes.fifth;
const instrument = piano(tones);
const { notes } = instrument.arrange(tones);
const STEPS_PER_FRAME = Math.round(LONGEST_FRAME / STEP);
const key = (lane: number, keyboard = instrument) => ({
  x: keyboard.position(layout, lane) / PORTRAIT.width,
  y: (layout.line + 24) / PORTRAIT.height,
});

const opening = piano(tunes.ode.tones);
export const shortHold = { ...key(opening.arrange(tunes.ode.tones).notes[0].lane, opening), before: 25 };

const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  await choose('Cinquième symphonie');
  await choose('Apprendre');
  await choose('Tranquille');
  const clock = await page.evaluateHandle(frameClock);
  const advance = (seconds: number) => clock.evaluate((held, { steps, perFrame, stepMs }) => {
    for (let left = steps; left > 0; left -= perFrame) held.advance(Math.min(left, perFrame) * stepMs);
  }, { steps: Math.ceil(seconds / STEP) + 1, perFrame: STEPS_PER_FRAME, stepMs: STEP * 1000 });
  try {
    await start();
    await clock.evaluate((held) => held.advance(0));
    for (const [index, note] of notes.entries()) {
      const wait = index === 0 ? APPROACH : (tones[index].beat - tones[index - 1].beat) * 60 / (bpm * LEVELS[0].speed);
      await advance(wait);
      const { x, y } = key(note.lane);
      await tap(x, y);
      await expect(status).toHaveText(`Justes ${index + 1}`);
    }
    await advance(0.65);
  } finally {
    await clock.evaluate((held) => held.restore());
    await clock.dispose();
  }
  await expect(page.getByRole('heading', { name: 'Partie terminée', exact: true })).toBeVisible();
  await expect(page.locator('#end-message')).toHaveText(
    new RegExp(`^${notes.length} notes justes sur ${notes.length}\\.(?: Score\\s: ${notes.length}\\.(?: .*)?)?$`),
  );
};

export default play;
