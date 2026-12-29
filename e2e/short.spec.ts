// The short check, for the games that a change cannot have touched by themselves but that stand on the file that changed: each one opens in each of its
// views, is drawn, answers to a gesture on its canvas, writes no error, and is drawn at the right size on a phone and on a tablet. Some seconds for each view.
// A story has a picture and, under it, texts and buttons: there the gesture is on a button, and the answer is in the texts.
import type { Page } from '@playwright/test';
import { played, viewsOf } from './catalogue';
import { DRAWN_LIMIT, Driver } from './driver';
import { expect, test } from './fixtures';
import { metas, phone, shortHolds, sizes } from './games';
import { type Kind, kindOf } from './kinds';
import { expectAnswer, holdRounds, pass, roundsOf } from './twins';

const TABLET = { width: 820, height: 1180 };
/**
 * Milliseconds for the page to take a new size and to be drawn. In run 51463414294 one question to a page drawn in software took 5.4 s and one picture 4.5 s:
 * the limits of 5 and 10 s that were here cut the first look before it had an answer.
 */
const SIZED = { timeout: DRAWN_LIMIT };
/** Milliseconds of a test: twice the 90 s of the configuration. The slowest one of that run took 78 s, and nothing was wrong. */
const TEST_LIMIT = 180_000;

/** How each kind of game is checked: a new kind does not compile without its own check. */
const checks: Readonly<Record<Kind, (page: Page, id: string, view: ReturnType<typeof viewsOf>[number]) => Promise<void>>> = {
  async canvas(page, id, view) {
    await holdRounds(page, id);
    let driver = new Driver(page, 'phone', id, view);
    const held = shortHolds.get(id);
    await expectAnswer({
      before: held?.before,
      firstGesture: held?.frames,
      start: async () => {
        driver = new Driver(page, 'phone', id, view); // its gestures begin again
        await driver.open(new Set([id])); // by its address: the catalogue has its own tests
        await driver.start();
        await expect(page.locator('.view-news'), 'the 3D view has failed').toHaveText('');
      },
      pass: (frames, pace) => pass(page, frames, pace),
      gesture: (advance) => driver.nextInputOfRound(advance, held),
      look: () => driver.picture(),
      rounds: () => roundsOf(page),
    });
    await driver.replayIfEnded();
    await driver.expectNoOverflow('round on a phone');
    await driver.expectBoardFits('phone', metas.get(id)!);

    await page.setViewportSize(TABLET);
    await expect(async () => driver.expectBoardFits('tablet', metas.get(id)!)).toPass(SIZED);
    await driver.expectNoOverflow('round on a tablet');
    await driver.expectPartsDrawn('tablet');
  },

  async story(page, id, view) {
    const driver = new Driver(page, 'phone', id, view);
    const size = sizes.get(id)!;
    /** The page has just taken its size, and the picture is drawn a little later. */
    const expectScene = async (where: string) => {
      await expect(async () => driver.expectStoryFits(where, size)).toPass(SIZED);
      await driver.expectNoOverflow(where);
      await expect(async () => driver.expectSceneDrawn(where)).toPass(SIZED);
    };
    await driver.open(new Set([id]));
    await driver.start();
    await expectScene('first scene on a phone');
    await page.setViewportSize(TABLET);
    await expectScene('first scene on a tablet');
    await page.setViewportSize(phone.viewport);
    await driver.expectStoryAnswers();
    await driver.expectNoOverflow('answer on a phone');
  },
};

test.use(phone);
for (const id of played.short) {
  for (const view of viewsOf(id)) {
    test(view ? `${id} in ${view}` : id, async ({ page }) => {
      test.setTimeout(TEST_LIMIT);
      await checks[kindOf(id)](page, id, view);
    });
  }
}
