// Plays every game of the built site in Chromium. A new game is covered without any change here.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Driver, type Device } from './driver';
import { expect, test } from './fixtures';
import type { PlayFullRound } from './play';

const directory = join(import.meta.dirname, '../src/games');
const ids = readdirSync(directory).filter((id) => existsSync(join(directory, id, 'index.ts'))).sort();

const fullRounds = new Map<string, PlayFullRound>();
for (const id of ids) {
  const script = join(directory, id, 'play.e2e.ts');
  if (existsSync(script)) fullRounds.set(id, (await import(pathToFileURL(script).href)).default);
}

async function playable(driver: Driver) {
  // The two checks of the inputs can take 48 s each on the phone, more than the 90 s of the configuration. The rest gets
  // 60 s: whole phone tests that passed took 21 to 34 s in CI. So a game that does not answer fails with the message of the check.
  test.setTimeout(60_000 + 2 * driver.effectLimit);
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

// Guards the tool, not a game. When a round ends on a swipe, the next touch is on "Rejouer" and has to count.
test.describe('test driver', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  test('a button answers right after a swipe', async ({ page }, testInfo) => {
    const driver = new Driver(page, 'phone', ids[0]);
    await driver.openFromCatalogue();
    await driver.start();
    await driver.swipe('right');
    expect(await driver.pauseAnswersOneTap(), 'the Pause button after a swipe that ends at rest').toBe(true);
    await driver.resume();

    // Recorded, not checked: what a player gets after a fast swipe depends on Chromium and on the shell.
    await driver.swipe('right', 'in movement');
    const answered = await driver.pauseAnswersOneTap();
    const description = answered ? 'the next tap counted' : 'the next tap only stopped the fling';
    testInfo.annotations.push({ type: 'after a swipe lifted in movement', description });
    console.log(`after a swipe lifted in movement: ${description}`);
  });
});

const devices: Record<Device, Parameters<typeof test.use>[0]> = {
  phone: { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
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
      await play({
        page,
        status: driver.status,
        choose: async (label) => {
          const choice = page.getByRole('radio', { name: label, exact: true });
          await choice.tap();
          await expect(choice).toBeChecked();
        },
        start: () => driver.start(),
        tap: (x, y) => driver.tap(x, y),
        swipe: (direction) => driver.swipe(direction),
      });
      await driver.expectEnded();
      await driver.screenshot('end');
    });
  }
});
