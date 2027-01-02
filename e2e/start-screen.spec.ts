import type { Locator } from '@playwright/test';
import { ids } from './catalogue';
import { expect, test } from './fixtures';

test.use({ hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce' });

const screens = [
  { width: 640, height: 360, bottomInset: 24 },
  { width: 1280, height: 770, bottomInset: 42 },
  { width: 800, height: 1210, bottomInset: 0 },
  { width: 412, height: 700, bottomInset: 0 },
];

async function checkAction(action: Locator, game: string, bottomInset = 0) {
  const box = await action.evaluate((button, inset) => {
    const rect = button.getBoundingClientRect();
    const viewport = window.visualViewport!;
    const { offsetLeft, offsetTop, width, height } = viewport;
    const visibleBottom = Math.min(offsetTop + height, document.documentElement.clientHeight - inset);
    const inside = rect.width > 0 && rect.height > 0
      && rect.left >= offsetLeft && rect.right <= offsetLeft + width
      && rect.top >= offsetTop && rect.bottom <= visibleBottom;
    const samples = [0.2, 0.5, 0.8];
    const uncovered = samples.every(x => samples.every(y => button.contains(
      document.elementFromPoint(rect.left + x * rect.width, rect.top + y * rect.height),
    )));
    const choices = document.querySelectorAll('.g-scene label.g-choice, .g-display label.g-choice');
    const dock = button.closest('.g-dock');
    const actions = dock ? [...dock.children].map(element => element.getBoundingClientRect()) : [rect];
    const scrollport = document.querySelector('[data-scrollable] > .g-opening-view')?.getBoundingClientRect();
    const coversChoice = [...choices].some(choice => {
      const other = choice.getBoundingClientRect();
      const bottom = Math.min(other.bottom, scrollport?.bottom ?? other.bottom);
      return actions.some(target => other.left < target.right && other.right > target.left
        && other.top < Math.min(target.bottom, bottom) && bottom > target.top);
    });
    return { inside, uncovered, coversChoice, scrollY, button: rect.toJSON(), visibleBottom };
  }, bottomInset);
  expect.soft(box, `${game}: ${await action.textContent()}`).toMatchObject({
    inside: true, uncovered: true, coversChoice: false, scrollY: 0,
  });
}

test('every game opens with its main action in reach on tablets and phones', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  // Model the tablet's shorter visual viewport while keeping layout and viewport units at their original height.
  await page.addInitScript(() => {
    const viewport = window.visualViewport!;
    const height = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(viewport), 'height')!.get!.bind(viewport);
    Object.defineProperty(viewport, 'height', { get: () => height() - (innerWidth === 1280 ? 80 : 0) });
  });
  const play = page.locator('.g-start button[type=submit]');
  const download = page.getByRole('button', { name: /^(Télécharger|Reprendre) \(/ });
  for (const { width, height, bottomInset } of screens) {
    await page.setViewportSize({ width, height });
    // Android may retain a system bar even when the page extends to the screen edge.
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: bottomInset } });
    for (const id of ids) {
      const game = `${id} ${width}×${height}`;
      await test.step(game, async () => {
        await page.goto(`./#/jeu/${id}`);
        await expect(play.or(download).first()).toBeVisible();
        if (await download.isVisible()) {
          await checkAction(download, game, bottomInset);
          await download.press('Enter');
        }
        await expect(play).toBeVisible();
        await checkAction(play, game, bottomInset);
      });
    }
  }
});
