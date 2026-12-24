// Plays every game of the built site in Chromium. A new game is covered without any change here.
import { ids, played as lists } from './catalogue';
import { DRAWN_LIMIT, Driver, type Device } from './driver';
import { expect, test } from './fixtures';
import { drafts, fullRounds, otherViews, phone, roundOf } from './games';
import { TEST_LIMIT } from './pace';
import { runsOnce, WITNESS } from './selection';

const played = lists.games;

async function playable(driver: Driver) {
  // The two checks of the inputs can take 48 s each on the phone, and the two looks at the canvas 24 s each: more than the 90 s of the
  // configuration. The rest gets 60 s: whole phone tests that passed took 21 to 34 s in CI. So a game that does not answer, or that
  // draws nothing, fails with the message of the check.
  test.setTimeout(60_000 + 2 * driver.effectLimit + 2 * DRAWN_LIMIT);
  await driver.open(drafts);
  await driver.start();
  await driver.expectDrawn();
  await driver.expectNoOverflow('round');
  await driver.expectInputHasEffect();
  await driver.playFor(4);

  await driver.screenshotInPlay('light');
  await driver.useColourMode('dark');
  await driver.screenshotInPlay('dark');
  await driver.expectDrawn();

  await driver.pause();
  await driver.expectPaused();
  await driver.resume();
  await driver.expectInputHasEffect();
  await driver.quit();
}

// Tests need their names before a page can be opened, so they come from the directories. This one reads the
// catalogue of the built site: a game missing from it, or one without a test, fails here.
// `@archive`, here and below: the short check of the archive of every release, `npm run e2e:archive`.
test('the catalogue lists every game', { tag: '@archive' }, async ({ page }) => {
  test.skip(!runsOnce(played), 'Needed once: another job runs it.');
  // The shelves of the first page can show a game several times, and only the first ones of a large category. The search shows each one once.
  await page.goto('./#/recherche');
  const cards = page.locator('a.card');
  await expect(cards.first()).toBeVisible();
  const links = await cards.evaluateAll((elements) => elements.map((element) => element.getAttribute('href')));
  expect(links.sort()).toEqual(ids.filter((id) => !drafts.has(id)).map((id) => `#/jeu/${id}`));
});

// When a round ends on a swipe, the next touch is on "Rejouer" and has to count.
test.describe('after a swipe', () => {
  test.use(phone);
  test.skip(!runsOnce(played), 'Needed once: the job that plays this game runs it.');
  test('a button answers to the first tap', { tag: '@archive' }, async ({ page }) => {
    const driver = new Driver(page, 'phone', WITNESS);
    await driver.openFromCatalogue();
    await driver.start();
    await driver.swipe('right');
    expect(await driver.pauseAnswersOneTap(), 'the Pause button after a swipe that ends at rest').toBe(true);
    await driver.resume();

    // What a player does. Without the `touchmove` listener of src/core/input.ts, Chromium starts a fling that takes this tap.
    await driver.swipe('right', 'in movement');
    expect(await driver.pauseAnswersOneTap(), 'the Pause button after a swipe lifted in movement').toBe(true);
  });
});

const devices: Record<Device, Parameters<typeof test.use>[0]> = {
  phone,
  desktop: { viewport: { width: 1280, height: 800 } },
};

for (const device of ['phone', 'desktop'] as const) {
  test.describe(device, () => {
    test.use(devices[device]);
    for (const id of played) {
      test(id, async ({ page }) => playable(new Driver(page, device, id)));
    }
    for (const id of played) {
      for (const label of otherViews.get(id) ?? []) {
        test(`${id} in ${label}`, async ({ page }) => playable(new Driver(page, device, id, label)));
      }
    }
  });
}

test.describe('full round', () => {
  test.use(devices.phone);
  for (const [id, play] of fullRounds) {
    if (!played.includes(id)) continue;
    test(id, async ({ page }) => {
      test.setTimeout(TEST_LIMIT); // each script limits the time of play by itself
      const driver = new Driver(page, 'phone', id);
      await driver.open(drafts);
      await play(roundOf(page, driver));
      await driver.expectEnded();
      await driver.screenshot('end');
    });
  }
});
