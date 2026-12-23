// The sound of a round, measured at the loudspeakers: soft music, silence in a pause, and nothing before the player asks for a round.
import { Driver, settled } from './driver';
import { hear, listen } from './ear';
import { expect, test } from './fixtures';
import { phone } from './games';

test.use({ ...phone, networkErrors: true });

/** Decibels under full scale: music is heard above the first one, a quiet room is under the second one. */
const [MUSIC, QUIET] = [-50, -100];

test('a hidden page and a call pause the round in silence until "Reprendre", and the music needs no answer to start', async ({ page }) => {
  await listen(page);
  await page.addInitScript(() => {
    // The choice of a player who wants the sound: the other test looks at a first visit.
    localStorage.setItem('stp-games.sound', JSON.stringify({ version: 1, muted: false, music: true, effects: true }));
    // As on an iPhone: the context starts, and the promise never says so.
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      void resume.call(this);
      return new Promise(() => {});
    };
  });
  const driver = new Driver(page, 'phone', 'echecs', '2D');
  await driver.openFromCatalogue();
  await driver.start();
  const heard = () => expect.poll(async () => (await hear(page, 0.5)).level, { message: 'no music', timeout: 20_000 }).toBeGreaterThan(MUSIC);
  await heard();
  const waits = async (what: string, leave: () => Promise<void>, back: () => Promise<void>) => {
    await leave();
    await expect(page.getByRole('dialog', { name: 'Pause' }), what).toBeVisible();
    await back();
    await settled(page);
    await page.touchscreen.tap(180, 60); // a touch, but not on "Reprendre"
    await page.waitForTimeout(450);
    const rest = await hear(page, 1.5);
    expect(rest.level, what).toBeLessThan(QUIET);
    expect(rest.states, what).toEqual(['suspended']);
    await driver.resume();
    await heard();
  };
  const show = (hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await waits('hidden', () => show(true), () => show(false));
  await waits('call', () => page.evaluate(() => window.ear.contexts[0].suspend()), () => page.evaluate(() => void window.ear.contexts[0].resume()));
});

test('a round has its music, which stops with the pause and goes on after a change of view, without a connection too', async ({ page, context }) => {
  test.setTimeout(120_000); // a 3D scene drawn without a graphics card
  const engines: string[] = [];
  page.on('request', (request) => {
    if (/\/assets\/engine-/.test(request.url()) && !request.serviceWorker()) engines.push(request.url());
  });
  await listen(page);
  const contexts = () => page.evaluate(() => window.ear.contexts.length);
  const driver = new Driver(page, 'phone', 'dames', '3D');
  await driver.openFromCatalogue();
  // The whole site is kept at the first visit: the engine must be part of it.
  await expect.poll(() => page.evaluate(async () => {
    const names = (await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))).flat().map(({ url }) => url);
    return names.some((url) => /\/assets\/engine-/.test(url));
  }), { timeout: 30_000 }).toBe(true);
  await context.setOffline(true);

  await settled(page);
  await page.getByRole('button', { name: 'Couper le son', exact: true }).tap();
  await page.getByRole('button', { name: 'Remettre le son', exact: true }).tap();
  await expect(page.getByRole('checkbox', { name: 'Musique', exact: true })).toBeChecked();
  expect(await contexts(), 'a context before any round').toBe(0);
  expect(engines, 'the engine before any round').toEqual([]);

  await driver.start();
  await expect.poll(async () => (await hear(page, 0.5)).level, { message: 'no music', timeout: 20_000 }).toBeGreaterThan(MUSIC);
  const before = await hear(page, 6);

  await driver.pressView('switch');
  const flat = await hear(page, 6);
  expect(Math.abs(flat.level - before.level), 'the music is cut or doubled by the change of view').toBeLessThan(6);

  await driver.pause();
  await page.waitForTimeout(450); // 0.24 s for the fade, 0.1 s of samples in each measure
  const paused = await hear(page, 2);
  expect(paused.level, 'sound during a pause').toBeLessThan(QUIET);
  expect(paused.states).toEqual(['suspended']);
  await driver.expectNoOverflow('pause with the choices of the sound');
  await page.screenshot({ path: 'e2e-output/screenshots/sound-pause-phone.png' });

  const music = page.getByRole('checkbox', { name: 'Musique', exact: true });
  await settled(page);
  await music.tap();
  await expect(music).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Bruitages', exact: true })).toBeChecked();
  await driver.resume();
  expect((await hear(page, 2)).level, 'music that is off').toBeLessThan(QUIET);
  await driver.pause();
  await settled(page);
  await music.tap();
  await driver.resume();
  await expect.poll(async () => (await hear(page, 0.5)).level, { message: 'the music has not come back' }).toBeGreaterThan(MUSIC);

  expect(await contexts()).toBe(1);
  expect(new Set(engines).size).toBe(1);
  for (const { level, peak } of [before, flat]) {
    console.log(`  sound of a round: ${level.toFixed(1)} dB, peak ${peak.toFixed(2)}`);
    expect(level).toBeLessThan(-22); // soft
    expect(peak).toBeLessThan(0.9); // nothing clipped
  }
});
