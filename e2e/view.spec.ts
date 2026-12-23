// The view of a board that turns, and goes from 3D to 2D: with the real buttons, inside one round. Chess stands for both games.
import { Driver } from './driver';
import { expect, test } from './fixtures';
import { phone } from './games';
import { changedPixels, type Pixels } from './pixels';

/** The table above the arc, with the whole board. The arc and the line of help under it fade for good after the first turn. */
const ABOVE_THE_ARC = 0.74;
const boardOf = ({ width, height, channels, data }: Pixels): Pixels => {
  const rows = Math.floor(height * ABOVE_THE_ARC);
  return { width, height: rows, channels, data: data.subarray(0, rows * width * channels) };
};
const share = (a: Pixels, b: Pixels) => changedPixels(a, b) / (a.width * a.height);

test.use(phone);

test('the board turns, comes back, and goes from 3D to 2D and back inside a round', async ({ page }) => {
  test.setTimeout(120_000); // many pictures of a 3D scene drawn without a graphics card
  const driver = new Driver(page, 'phone', 'echecs', '3D');
  await driver.openFromCatalogue();
  await driver.start();
  await expect(page.locator('.view-news'), 'the 3D view has failed').toHaveText('');
  const status = await driver.status.textContent();
  const [base, change] = [driver.viewButton('base'), driver.viewButton('switch')];
  await expect(base).toBeHidden();
  await expect(change).toHaveAttribute('aria-pressed', 'true');

  // The camera sits down at the start of a round: the first picture is the one that no longer changes.
  const picture = async () => boardOf(await driver.picture());
  let seated = await picture();
  await expect.poll(async () => {
    const last = seated;
    seated = await picture();
    return share(last, seated);
  }, { message: 'the camera does not come to rest' }).toBeLessThan(0.002);

  await driver.pressView('right');
  await expect(base).toBeVisible();
  await expect.poll(async () => share(seated, await picture()), { message: 'the board has not turned' }).toBeGreaterThan(0.05);
  await driver.screenshot('turned');
  await driver.pressView('base');
  await expect(base).toBeHidden();
  await expect.poll(async () => share(seated, await picture()), { message: 'the board has not come back' }).toBeLessThan(0.01);

  await driver.pressView('switch');
  await expect(change).toHaveAttribute('aria-pressed', 'false');
  for (const button of ['left', 'right', 'base'] as const) await expect(driver.viewButton(button)).toBeHidden();
  await expect.poll(async () => share(seated, await picture()), { message: 'the 2D board is not shown' }).toBeGreaterThan(0.2);
  await driver.screenshot('flat');
  await driver.expectNoOverflow('2D board with the buttons of the view');
  await driver.pressView('switch');
  await expect(change).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => share(seated, await picture()), { message: 'the 3D board has not come back' }).toBeLessThan(0.01);

  // The same round all along, and no input of the game.
  expect(await driver.status.textContent()).toBe(status);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
