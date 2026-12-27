import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { highwayLayout, PORTRAIT } from '../../note-highway/layout';
import { tunes } from '../../note-highway/scores';
import { piano } from './piano';

const layout = highwayLayout(PORTRAIT);
const { tones } = tunes.fifth;
const instrument = piano(tones);
const { notes } = instrument.arrange(tones);
const key = (lane: number) => ({
  x: instrument.position(layout, lane) / PORTRAIT.width,
  y: (layout.line + 24) / PORTRAIT.height,
});

export const shortHold = key(notes[0].lane);

const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  await choose('Cinquième symphonie');
  await choose('Apprendre');
  await start();
  for (const [index, note] of notes.entries()) {
    const { x, y } = key(note.lane);
    const expected = `Justes ${index + 1}`;
    await expect.poll(async () => {
      const progress = await status.textContent();
      if (progress !== expected) await tap(x, y);
      return progress;
    }).toBe(expected);
  }
  await expect(page.getByText(`${notes.length} notes justes sur ${notes.length}.`, { exact: true })).toBeVisible();
};

export default play;
