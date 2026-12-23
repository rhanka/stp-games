// The short check, for the games that a change cannot have touched by themselves but that stand on the file that changed: each one opens in each of its
// views, is drawn, answers to a gesture on its canvas, writes no error, and is drawn at the right size on a phone and on a tablet. Some seconds for each view.
import { played, viewsOf } from './catalogue';
import { Driver } from './driver';
import { expect, test } from './fixtures';
import { phone, sizes } from './games';
import { keyOf } from '../src/shell/image';
import { expectAnswer, holdRounds, pass, roundsOf } from './twins';

const TABLET = { width: 820, height: 1180 };

test.use(phone);
for (const id of played.short) {
  for (const view of viewsOf(id)) {
    test(view ? `${id} in ${view}` : id, async ({ page }) => {
      await holdRounds(page, keyOf(id));
      let driver = new Driver(page, 'phone', id, view);
      await expectAnswer({
        start: async () => {
          driver = new Driver(page, 'phone', id, view); // its gestures begin again
          await driver.open(new Set([id])); // by its address: the catalogue has its own tests
          await driver.start();
          await expect(page.locator('.view-news'), 'the 3D view has failed').toHaveText('');
        },
        pass: (frames, pace) => pass(page, frames, pace),
        gesture: () => driver.nextInputOfRound(),
        look: () => driver.picture(),
        rounds: () => roundsOf(page),
      });
      await driver.replayIfEnded();
      await driver.expectNoOverflow('round on a phone');
      await driver.expectBoardFits('phone', sizes.get(id)!);

      await page.setViewportSize(TABLET);
      await expect(async () => driver.expectBoardFits('tablet', sizes.get(id)!)).toPass({ timeout: 5000 });
      await driver.expectNoOverflow('round on a tablet');
      await driver.expectPartsDrawn('tablet');
    });
  }
}
