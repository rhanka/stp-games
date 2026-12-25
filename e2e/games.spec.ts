// Plays every game of the built site in Chromium. A new game is covered without any change here.
import type { Page } from '@playwright/test';
import { keyOf, STEPS } from '../src/gl3d/fluidMeter';
import { keyOf as imageKey } from '../src/shell/image';
import { ids, KEPT, played as lists } from './catalogue';
import { DRAWN_LIMIT, Driver, type Device } from './driver';
import { expect, test } from './fixtures';
import { drafts, fullRounds, keyRounds, otherViews, phone, roundOf } from './games';
import { TEST_LIMIT } from './pace';
import { drawnShare } from './pixels';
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

/** The share of the canvas that is drawn, in a round at this step of src/gl3d/fluidMeter.ts. */
async function shareAt(page: Page, id: string, step: number): Promise<number> {
  // The step kept by the round before, without a try of the one above. « Belle » for the first one: a slow runner would leave it at once.
  const kept = { [keyOf(id)]: JSON.stringify({ step, wait: 9, next: 9, room: false }), [imageKey(id)]: step === 0 ? 'belle' : 'auto' };
  await page.goto('./');
  await page.evaluate((entries) => { for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value); }, kept);
  await page.goto('about:blank'); // the pages of the site keep what they have read
  const driver = new Driver(page, 'phone', id, '3D');
  await driver.open(drafts);
  await driver.start();
  await driver.expectDrawn();
  const share = drawnShare(await driver.picture());
  await driver.screenshot(`step-${step}`);
  return share;
}
/** An empty still picture left 0.24 of the canvas, for what moves; a good one 0.95. */
const DRAWN = 0.55;

// A slow device shows what never moves from a picture that it keeps. A test of the calls saw nothing when this picture came out empty: this one reads the screen.
test.describe('a still picture reaches the screen', () => {
  test.use(devices.phone);
  for (const id of played.filter((id) => KEPT[id])) {
    test(id, async ({ page }) => {
      test.setTimeout(2 * TEST_LIMIT);
      for (const step of STEPS.keys()) if (step > 0) expect(await shareAt(page, id, step), `step ${step}`).toBeGreaterThan(DRAWN);
    });
  }
});

// « Belle » draws everything at each frame: all the others have to show nearly as much on the same screen. A quarter of the pixels of the phone: a
// runner has no graphics card, and could not finish step 0 with all of them.
test.describe('every step shows as much as the most beautiful one', () => {
  test.use({ ...devices.phone, deviceScaleFactor: 1 });
  for (const id of played.filter((id) => KEPT[id])) {
    test(id, async ({ page }) => {
      test.setTimeout(2 * TEST_LIMIT);
      const shares: number[] = [];
      for (const step of STEPS.keys()) shares.push(await shareAt(page, id, step));
      expect(shares[0]).toBeGreaterThan(DRAWN);
      for (const [step, share] of shares.entries()) expect(share, `step ${step}: ${shares.map((one) => one.toFixed(2)).join(', ')}`).toBeGreaterThan(Math.max(DRAWN, 0.6 * shares[0]));
    });
  }
});

test.describe('full round', () => {
  test.use(devices.phone);
  for (const [id, play] of fullRounds) {
    if (!played.includes(id)) continue;
    test(id, async ({ page }) => {
      test.setTimeout(TEST_LIMIT); // each script limits the time of play by itself
      const driver = new Driver(page, 'phone', id);
      await page.addInitScript(() => {
        const own = window.requestAnimationFrame.bind(window); const all: number[] = []; const gaps: number[] = []; let last = 0;
        (window as any).handFrames = { all, gaps };
        window.requestAnimationFrame = (call) => own((at) => { const from = performance.now(); call(at); all.push(performance.now() - from); if (last && at > last) gaps.push(at - last); last = at; });
      });
      const began = Date.now();
      try { await driver.open(drafts); await play(roundOf(page, driver)); await driver.expectEnded(); } finally {
        const f = await Promise.race([page.evaluate(() => (window as any).handFrames), new Promise((done) => setTimeout(() => done(null), 8000))]) as { all: number[]; gaps: number[] } | null;
        const m = (list: number[], share: number) => list.sort((x, y) => x - y)[Math.floor(list.length * share)]?.toFixed(1);
        console.log('ROUND ' + process.env.SIDE + ' ' + ((Date.now() - began) / 1000).toFixed(1) + ' s' + (f ? ', ' + f.all.length + ' frames, script per frame median ' + m(f.all, 0.5) + ' p95 ' + m(f.all, 0.95) + ' ms, between frames median ' + m(f.gaps, 0.5) + ' p95 ' + m(f.gaps, 0.95) + ' ms' : ', no answer of the page'));
      }
    });
  }
});

// A round of its own: the finger proves the arrows on the screen, and this one the keys.
test.describe('full round by keys', () => {
  test.use(devices.phone);
  for (const [id, play] of keyRounds) {
    if (!played.includes(id)) continue;
    test(id, async ({ page }) => {
      test.setTimeout(TEST_LIMIT);
      const driver = new Driver(page, 'phone', id);
      await driver.open(drafts);
      await play(roundOf(page, driver));
      await driver.expectEnded();
    });
  }
});
