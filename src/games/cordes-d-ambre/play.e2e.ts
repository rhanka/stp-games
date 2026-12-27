import { expect, test, type Page } from '@playwright/test';
import { frameClock } from '../../../e2e/frameClock';
import { LONGEST_FRAME } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { STEP } from '../../core/loop';
import { highwayLayout, PORTRAIT } from '../../note-highway/layout';
import { APPROACH, LEVELS } from '../../note-highway/rules';
import { tunes } from '../../note-highway/scores';
import { expectGuitarAudio } from './audio.e2e';
import { guitar } from './guitar';

export async function afterRound(page: Page) {
  await expectGuitarAudio(page);
  await test.step('shows credits with 44 px links that open in a new tab', async () => {
    await page.reload();
    for (const name of ['Geoff’s Guitar DI', 'GuitarSet', 'CC BY 4.0']) {
      const credit = page.getByRole('link', { name, exact: true });
      await expect(credit).toHaveAttribute('target', '_blank');
      await expect(credit).toHaveAttribute('rel', 'noopener noreferrer');
      const bounds = await credit.boundingBox();
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
      expect(bounds?.width).toBeGreaterThanOrEqual(44);
    }
  });
}

const layout = highwayLayout(PORTRAIT);
const { bpm, tones } = tunes.ode;
const instrument = guitar(tones, false);
const { notes } = instrument.arrange(tones);
const secondsPerBeat = 60 / (bpm * LEVELS[0].speed);
const STEPS_PER_FRAME = Math.round(LONGEST_FRAME / STEP);
const string = (lane: number) => ({
  x: instrument.position(layout, lane) / PORTRAIT.width,
  y: (layout.line + 50) / PORTRAIT.height,
});

export const shortHold = { ...string(notes[0].lane), before: 25, frames: 14 };

const play: PlayFullRound = async ({ page, status, choose, start, tap, hold }) => {
  await choose('Ode à la joie');
  await choose('Apprendre');
  await choose('Tranquille');
  const clock = await page.evaluateHandle(frameClock);
  const advance = (seconds: number) => clock.evaluate((held, { steps, perFrame, stepMs }) => {
    for (let left = steps; left > 0; left -= perFrame) held.advance(Math.min(left, perFrame) * stepMs);
  }, { steps: Math.ceil(seconds / STEP) + 1, perFrame: STEPS_PER_FRAME, stepMs: STEP * 1000 });
  try {
    await start();
    await clock.evaluate((held) => held.advance(0));
    let playedFor = 0;
    for (const [index, note] of notes.entries()) {
      const tone = tones[index];
      const wait = index === 0 ? APPROACH : (tone.beat - tones[index - 1].beat) * secondsPerBeat - playedFor;
      await advance(wait);
      const { x, y } = string(note.lane);
      playedFor = tone.beats >= 1.5 ? tone.beats * secondsPerBeat * 0.76 : 0;
      if (playedFor) await hold(x, y, () => advance(playedFor));
      else await tap(x, y);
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
