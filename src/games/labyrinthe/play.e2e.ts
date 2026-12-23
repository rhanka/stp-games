import { test } from '@playwright/test';
import { decodePng } from '../../../e2e/pixels';
import type { PlayFullRound } from '../../../e2e/play';
import { unlessEnded } from '../../../e2e/touch';
import { testTheme } from '../../core/testing';
import { createEyes } from './eyes';
import { padButton, VIEW } from './layout';
import { PERSON, plan } from './person';
import type { Dir, Walker } from './rules';

/** Milliseconds for the whole round: 24 simulated ones took 49 to 88 s at the pace measured on a CI runner, one second per look. */
const LIMIT = 100_000;
/** Limit of the whole test, no shorter than those of the film and of the ergonomics checker, which run this script too. */
const TEST_LIMIT = 180_000;
/** Milliseconds without the firefly in the pictures after which the round is given up: another view was chosen, or the drawing is wrong. */
const LOST_SIGHT = 20_000;
/** Milliseconds between two looks, when the browser answers faster than that. */
const RHYTHM = 120;
/** Longest wait for the right moment of a touch, in milliseconds. */
const PATIENCE = 600;
/** Milliseconds without a new light before the plans change, and by how much they then take the delay of a touch. */
const BORED = 4000;
const LAGS = [1, 0.6, 1.3];

/**
 * Lights that a loss needs to be accepted. With a dead control, a firefly that goes straight on until the moths have caught it
 * three times took 2 lights in the middle of 1000 rounds of Facile and 6 at most; 8 at most when every touch gave the same way.
 * This is twice that. A garden has 34 lights, and the losses of a slow machine came after 25 or more.
 */
export const PLAYED = 17;
/** Lights by which the pictures and the end panel can differ: the last ones can go out after the last picture. */
const UNSEEN = 4;

/** Throws unless a lost round was really played: its lights were gathered by touches, in the pictures as on the end panel. */
function expectPlayedLoss(panel: string | null, bar: string | null, gathered: number) {
  const [, lights, points, score] = /^Tu as ramassé (\d+) lucioles? pour (\d+) points?.* Score : (\d+)\.$/.exec(panel ?? '') ?? [];
  if (!lights) throw new Error(`The round was not won, and its end panel is not the one of a loss: “${panel}”`);
  if (points !== score || bar !== `Score : ${score}` || Number(score) < Number(lights)) {
    throw new Error(`The round was lost, and its scores do not agree: “${panel}”, and “${bar}” above the garden`);
  }
  if (Math.abs(Number(lights) - gathered) > UNSEEN) {
    throw new Error(`The round was lost, and its end panel tells ${lights} lights where the pictures showed ${gathered} go out`);
  }
  if (Math.min(Number(lights), gathered) < PLAYED) {
    throw new Error(`The round was lost with ${lights} lights, fewer than ${PLAYED}: the touches may do nothing`);
  }
}

/**
 * A full round at the easiest level, in the 2D view, by looking at the canvas and touching the arrows.
 *
 * It proves that a real round is played with real touches, goes on, and ends on the right panel. It does not prove that the level
 * can be won: a shared runner took one second per look, and a loss there tells about the machine. That proof is in
 * `rules.test.ts`, with the robot of `person.ts`, also at a slow pace. So a loss is accepted here, but only a played one: see PLAYED.
 *
 * Each turn of the loop starts from a new picture, and nothing of the game is copied here: there is no state to repair, so the
 * script cannot stop playing. It ends in three ways only: "Gagné", "Perdu", or LIMIT, which is a failure.
 * `play.test.ts` runs this very file against the real rules at several rhythms.
 */
const play: PlayFullRound = async ({ page, choose, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('Facile');
  await choose('2D');
  await start();
  const canvas = page.locator('.stage canvas');
  const end = page.locator('.end');
  const look = createEyes(testTheme, 'facile');

  const began = Date.now();
  const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
  let wish: Dir | null = null;
  let last: { x: number; y: number } | null = null;
  let left = 0;
  /** Lights that went out in the pictures since the start, over both gardens. */
  let gathered = 0;
  /** The light the firefly goes to, and since when no other one was gathered. */
  let aim = -1;
  let before = 0;
  let since = began;
  /** When the firefly was seen for the last time. */
  let sighted = began;
  /** Milliseconds of a touch, and from a picture to the moment the page takes the touch that it leads to: both are smoothed. */
  let touch = 100;
  let delay = 200;
  while (!(await end.isVisible())) {
    if (Date.now() - began > LIMIT) throw new Error(`No end after ${seconds()} s, with ${left} lights left on the canvas`);
    const asked = Date.now();
    // CSS pixels are enough, and four times fewer to read.
    const sight = look(decodePng(await canvas.screenshot({ scale: 'css' })), asked);
    const seen = (asked + Date.now()) / 2;
    const shown = sight.lights.filter(Boolean).length;
    gathered += Math.max(0, left - shown);
    left = shown;
    if (sight.firefly) sighted = seen;
    else if (seen - sighted > LOST_SIGHT) throw new Error(`The firefly was not seen for ${LOST_SIGHT / 1000} s`);
    // No light left: the next garden is coming, or the end, whose buttons would take the touch.
    if (sight.firefly && left > 0) {
      const { x, y, heading } = sight.firefly;
      const still: boolean = last !== null && Math.hypot(x - last.x, y - last.y) < 0.05;
      last = { x, y };
      // A touch that got lost is made again: the firefly then stands still, or goes on the old way.
      const firefly: Walker = { x, y, heading, facing: heading, desired: still ? heading : wish ?? heading };
      if (left !== before) [before, since] = [left, seen];
      // The same plan again and again can go round in circles: without a new light, the next ones differ.
      const bored = Math.floor((seen - since) / BORED);
      // Heedless of the moths, which are slow at this level: the round has to end, and a detour costs several slow looks.
      const thought = plan({ ...sight, firefly }, [], aim, null, 0, { lag: (delay / 1000) * LAGS[bored % LAGS.length], between: Math.max(PERSON.between, touch / 1000) });
      aim = thought.aim;
      const arrival = seen + delay;
      // A round waits for a first touch, even when the firefly already looks the right way.
      const presses = thought.presses.length === 0 && still ? [{ way: heading, wait: 0 }] : thought.presses.slice(0, bored % 2 ? 1 : 2);
      for (const { way, wait } of presses) {
        const early = arrival + wait * 1000 - touch / 2 - Date.now();
        // Another picture tells more than a long wait.
        if (early > PATIENCE) break;
        const waited = Math.max(0, Math.round(early));
        if (wait > 0 && waited > 0) await page.waitForTimeout(waited);
        const button = padButton(way);
        const pressed = Date.now();
        // The round can end between the picture and the touch: the loop then stops at its next look, and the result is judged below.
        await unlessEnded(tap((button.x + button.width / 2) / VIEW.width, (button.y + button.height / 2) / VIEW.height));
        wish = way;
        // The page takes the touch in the middle of the command: the rest of it checks where the touch fell.
        touch += (Date.now() - pressed - touch) * 0.3;
        if (wait === 0) delay += ((pressed + Date.now()) / 2 - seen - delay) * 0.3;
      }
    }
    await page.waitForTimeout(Math.max(0, RHYTHM - (Date.now() - asked)));
  }
  if (!(await page.getByRole('heading', { name: 'Gagné', exact: true }).isVisible())) {
    expectPlayedLoss(await page.locator('#end-message').textContent(), await page.locator('.score').textContent(), gathered);
  }
};

export default play;
