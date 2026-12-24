// The ergonomics debugger itself, on the witness. These tests always count: a broken tool would report nothing. See docs/ERGONOMICS.md.
import type { FrameReport } from '../src/ergo/ergo';
import { Driver, frameReport } from './driver';
import { expect, test } from './fixtures';
import { phone } from './games';
import { WITNESS } from './selection';

test.use({ ...phone, contextOptions: { reducedMotion: 'reduce' } });

test.describe('ergonomics debugger', () => {
  const id = WITNESS;
  const debuggerChunk = /\/ergo-[^/]*\.js$/;

  test('is not loaded without the address parameter', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (request) => scripts.push(new URL(request.url()).pathname));
    const driver = new Driver(page, 'phone', id);
    await driver.openFromCatalogue();
    await driver.start();
    expect(scripts.filter((path) => debuggerChunk.test(path))).toEqual([]);
    expect(await page.evaluate(() => 'stpErgo' in window)).toBe(false);
    // Nor does the service worker download it for offline play.
    const stored = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const files = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
      return files.flat().map((request) => new URL(request.url).pathname);
    });
    expect(stored.some((path) => path.endsWith('.js'))).toBe(true);
    expect(stored.filter((path) => debuggerChunk.test(path))).toEqual([]);
  });

  test('shows the overlay, copies the report and knows the size of the phone stage', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const chunk = page.waitForRequest(debuggerChunk);
    const driver = new Driver(page, 'phone', id);
    await driver.openFromCatalogue('./?debug=ergo');
    await chunk; // the same pattern proves nothing in the first test unless it matches here
    await driver.start();
    await expect(page.locator('.ergo-marks')).toBeVisible();
    const report = await frameReport(page);
    expect(report.game).toBe(id);
    // PHONE_STAGE in src/ergo/check.ts must follow the layout of the shell.
    expect(Math.abs(report.scale / report.phoneScale - 1), 'scale on the page against PHONE_STAGE').toBeLessThan(0.02);

    const panel = page.locator('.ergo-panel');
    await expect(panel.locator('summary')).toContainText(/^Ergo : \d+ défaut/);
    await panel.locator('summary').tap();
    await panel.getByRole('button', { name: 'Copier le rapport' }).tap();
    await expect(panel.getByRole('button')).toHaveText('Rapport copié');
    const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as FrameReport;
    expect(copied.game).toBe(id);
    await driver.screenshot('overlay');
    // The panel leaves the focus to the game.
    await expect(page.locator('.stage canvas')).toBeFocused();
  });

  test('measures the pace of a round, says it on one card, and sends nothing', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const asked: string[] = [];
    page.on('request', (request) => asked.push(`${request.method()} ${request.url()}`));
    const driver = new Driver(page, 'phone', id);
    await driver.openFromCatalogue('./?mesure');
    const line = page.locator('.pace-line');
    await expect(line).toBeHidden();
    await driver.start();
    await expect(line).toContainText(/images\/s · .* · arrêt \d+ ms/);
    await page.waitForTimeout(1500);
    const touch = line.locator('span');
    await touch.tap();
    const card = page.locator('.pace-card');
    await expect(card.locator('li')).toHaveCount(9);
    await expect(card.locator('li').first()).toContainText(id);
    await expect(card).toContainText('Rien ne quitte cet appareil');
    const small = await card.locator('li').evaluateAll((all) => all.filter((one) => parseFloat(getComputedStyle(one).fontSize) < 12).length);
    expect(small).toBe(0);
    await card.getByRole('button', { name: 'Copier' }).tap();
    await expect(card.getByRole('button').first()).toHaveText('Copié');
    expect((await page.evaluate(() => navigator.clipboard.readText())).split('\n')).toHaveLength(9);
    expect(asked.filter((one) => !one.startsWith('GET ') || new URL(one.slice(4)).origin !== new URL(page.url()).origin)).toEqual([]);
    expect(asked.length).toBeGreaterThan(0);
    await card.getByRole('button', { name: 'Fermer' }).tap();
    await expect(card).toHaveCount(0);
    await touch.tap();
    await expect(card).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(line).toBeFocused();
  });
});
