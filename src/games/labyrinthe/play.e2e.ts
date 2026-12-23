import { decodePng } from '../../../e2e/pixels';
import type { PlayFullRound } from '../../../e2e/play';
import { unlessEnded } from '../../../e2e/touch';
import { testTheme } from '../../core/testing';
import { decide } from './bot';
import { createEyes } from './eyes';
import { padButton, VIEW } from './layout';
import { walk, type Dir, type Walker } from './rules';

/** Milliseconds for the whole round, won in 30 to 45 s at an ordinary rhythm. The test itself stops at 90 s, opening included. */
const LIMIT = 70_000;
/** Milliseconds between two looks, when the browser answers faster than that. */
const RHYTHM = 120;

/**
 * A full round won at the easiest level, in the 2D view, by looking at the canvas and touching the arrows.
 *
 * Each turn of the loop starts from a new picture, and nothing of the game is copied here: there is no state to repair, so the
 * script cannot stop playing. It ends in three ways only: "Gagné", "Perdu", which is a failure, or LIMIT, which is another one.
 * `play.test.ts` runs this very file against the real rules at several rhythms.
 */
const play: PlayFullRound = async ({ page, choose, start, tap }) => {
  await choose('Facile');
  await choose('2D');
  await start();
  const canvas = page.locator('.stage canvas');
  const end = page.locator('.end');
  const look = createEyes(testTheme, 'facile');

  const began = Date.now();
  const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
  let wish: Dir | null = null;
  let last: Walker | null = null;
  let left = 0;
  let lookedAt = began;
  /** Milliseconds of a turn of the loop, and from a picture to the touch that it leads to: both are smoothed. */
  let turn = 200;
  /** Milliseconds spent before the last touch, waiting for its moment. */
  let waited = 0;
  let delay = 100;
  while (!(await end.isVisible())) {
    if (Date.now() - began > LIMIT) throw new Error(`No end after ${seconds()} s, with ${left} lights left on the canvas`);
    const asked = Date.now();
    // CSS pixels are enough, and four times fewer to read.
    const sight = look(decodePng(await canvas.screenshot({ scale: 'css' })), asked);
    const seen = (asked + Date.now()) / 2;
    turn += (seen - lookedAt - waited - turn) * 0.2;
    waited = 0;
    lookedAt = seen;
    left = sight.lights.filter(Boolean).length;
    // No light left: the next garden is coming, or the end, whose buttons would take the touch.
    if (sight.firefly && left > 0) {
      const { x, y, heading } = sight.firefly;
      const firefly: Walker = { x, y, heading, facing: heading, desired: wish ?? heading };
      const still: boolean = last !== null && Math.hypot(x - last.x, y - last.y) < 0.05;
      last = { ...firefly };
      // Where it will be when the touch arrives.
      if (!still) walk(sight.maze, firefly, (sight.speed * delay) / 1000);
      const press = decide({ ...sight, firefly }, turn / 1000, 0.1, 0.5);
      const next = press.way;
      // A touch that got lost is made again: the firefly then stands still, or goes on the old way.
      if (next !== wish || still) {
        wish = next;
        waited = press.wait * 1000;
        await page.waitForTimeout(waited);
        const button = padButton(next);
        // The round can end between the picture and the touch: the loop then stops at its next look, and the result is judged below.
        await unlessEnded(tap((button.x + button.width / 2) / VIEW.width, (button.y + button.height / 2) / VIEW.height));
        delay += (Date.now() - waited - seen - delay) * 0.2;
      }
    }
    await page.waitForTimeout(Math.max(0, RHYTHM - (Date.now() - asked)));
  }
  if (!(await page.getByRole('heading', { name: 'Gagné', exact: true }).isVisible())) {
    throw new Error(`The round ended after ${seconds()} s, but it was not won`);
  }
};

export default play;
