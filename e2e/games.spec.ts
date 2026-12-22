// Plays every game of the built site in Chromium. A new game is covered without any change here.
import { Driver, type Device } from './driver';
import { expect, test } from './fixtures';
import { fullRounds, ids, phone, roundOf } from './games';

async function playable(driver: Driver) {
  await driver.openFromCatalogue();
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
test('the catalogue lists every game', async ({ page }) => {
  await page.goto('./');
  const cards = page.locator('a.card');
  await expect(cards.first()).toBeVisible();
  const links = await cards.evaluateAll((elements) => elements.map((element) => element.getAttribute('href')));
  expect(links.sort()).toEqual(ids.map((id) => `#/jeu/${id}`));
});

const devices: Record<Device, Parameters<typeof test.use>[0]> = {
  phone,
  desktop: { viewport: { width: 1280, height: 800 } },
};

for (const device of ['phone', 'desktop'] as const) {
  test.describe(device, () => {
    test.use(devices[device]);
    for (const id of ids) {
      test(id, async ({ page }) => playable(new Driver(page, device, id)));
    }
  });
}

test.describe('full round', () => {
  test.use(devices.phone);
  for (const [id, play] of fullRounds) {
    test(id, async ({ page }) => {
      const driver = new Driver(page, 'phone', id);
      await driver.openFromCatalogue();
      await play(roundOf(page, driver));
      await driver.expectEnded();
      await driver.screenshot('end');
    });
  }
});
