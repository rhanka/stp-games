// The paper of the voice in a real browser, on a tablet: the words are whole, beside or above all that is touched.
import { Driver } from './driver';
import { expect, test } from './fixtures';

test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

/** In units of the game, from layout.ts: the thought with its arrow, then the rail, the pieces and the buttons. */
const TOUCHED = [{ x: 47, y: 57, width: 129, height: 102 }, { x: 0, y: 262, width: 336, height: 232 }];
const SCREENS = [[1180, 820], [1920, 1080], [1024, 768], [800, 1280]] as const;

test('the paper of the voice is readable on a tablet, over nothing that is touched', async ({ page }) => {
  const driver = new Driver(page, 'phone', 'ecris-et-hop', '2D');
  await driver.openFromCatalogue();
  await driver.start();
  const paper = page.locator('.g-paper');
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    const look = () => page.evaluate((touched) => {
      const element = document.querySelector('.g-paper')!;
      const { left, top, right, bottom, width } = element.getBoundingClientRect();
      const board = document.querySelector('.board')!.getBoundingClientRect();
      const unit = board.width / 336;
      const over = touched.filter(({ x, y, width, height }) => left < board.left + (x + width) * unit && right > board.left + x * unit
        && top < board.top + (y + height) * unit && bottom + 4 > board.top + y * unit).length;
      const whole = left >= 0 && right <= innerWidth && bottom <= innerHeight && element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight;
      return { over, whole, wide: width >= 200 };
    }, TOUCHED);
    await expect.poll(look, { message: `${width} x ${height}` }).toEqual({ over: 0, whole: true, wide: true });
  }
  await paper.tap();
  await expect(paper).toBeHidden();
});
