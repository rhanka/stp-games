import { expect, test } from '@playwright/test';
import type { CDPSession, Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';

let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    publicDir: false,
    cacheDir: 'tmp/carousel/vite',
    oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  });
  await server.listen();
  url = new URL('debug/carousel.html', server.resolvedUrls!.local[0]).href;
});

test.afterAll(async () => {
  await server?.close();
});

async function flick(cdp: CDPSession, x: number, y: number, dx: number, dy = 0) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const ratio of [0.12, 0.38, 0.68, 1]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + dx * ratio, y: y + dy * ratio }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function open(page: Page, query: string) {
  await page.goto(`${url}?${query}`);
  await expect(page.locator('main')).toHaveAttribute('data-index', '1');
  await expect(page.locator('canvas')).toHaveCount(1);
}

async function picture(page: Page, name: string) {
  await page.locator('.carousel').screenshot({ path: `tmp/carousel/pictures/${name}.png` });
}

for (const width of [320, 390, 768, 1440]) {
  test(`${width}px takes 30 quick touch flicks one item at a time`, async ({ page, context }) => {
    const height = width < 768 ? 640 : 800;
    await page.setViewportSize({ width, height });
    await open(page, 'items=8');
    const main = page.locator('main');
    const track = page.locator('.carousel__track');
    const canvas = page.locator('canvas');
    await expect(page.getByText('2 / 8')).toBeVisible();

    const box = (await track.boundingBox())!;
    const peeks = await track.evaluate((element) => {
      const left = element.getBoundingClientRect().left;
      const right = element.getBoundingClientRect().right;
      return [
        element.children[0].getBoundingClientRect().right - left,
        right - element.children[2].getBoundingClientRect().left,
      ];
    });
    expect(Math.min(...peeks)).toBeGreaterThan(12);
    await picture(page, `light-${width}`);

    const cdp = await context.newCDPSession(page);
    let index = 1;
    let direction = 1;
    const settled = [index];
    for (let gesture = 0; gesture < 30; gesture++) {
      if (index === 0 || index === 7) direction = index === 0 ? 1 : -1;
      const start = direction > 0 ? 0.88 : 0.12;
      await flick(cdp, box.x + start * box.width, box.y + 64, -direction * box.width * 0.76);
      index += direction;
      settled.push(index);
      await expect(main, `flick ${gesture + 1}`).toHaveAttribute('data-index', String(index), { timeout: 1_500 });
      await expect.poll(async () => Number(await canvas.getAttribute('data-position'))).toBeCloseTo(index, 2);
    }
    expect((await main.getAttribute('data-settled'))?.split(',').map(Number)).toEqual(settled);
    await expect(main).not.toHaveAttribute('data-confirmed');

    await flick(cdp, box.x + box.width / 2, box.y + 200, 0, -150);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
    await expect(main).toHaveAttribute('data-index', String(index));

    await page.setViewportSize({ width: height, height: width });
    await expect.poll(() => track.evaluate((element, item) => {
      const trackBox = element.getBoundingClientRect();
      const itemBox = element.children[item].getBoundingClientRect();
      return Math.abs(itemBox.x + itemBox.width / 2 - trackBox.x - trackBox.width / 2);
    }, index)).toBeLessThan(1);
    await expect(main).toHaveAttribute('data-index', String(index));
    if (width === 390) await picture(page, 'rotated-390');

    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: 'dark' });
    await open(page, 'items=8&theme=dark');
    await expect(page.locator('html')).toHaveCSS('background-color', 'oklch(0.15 0.012 250)');
    await picture(page, `dark-${width}`);
  });
}

test('keyboard, locked item, controls, RTL and reduced motion', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'items=5');
  const main = page.locator('main');
  const track = page.locator('.carousel__track');
  const slide = page.locator('.carousel__item');
  const live = page.locator('[aria-live="polite"]');
  await expect(page.locator('.carousel__dot')).toHaveCount(5);
  await expect(slide.nth(2)).toContainText('Accès réservé');
  await expect(slide.nth(2).locator('button')).toBeDisabled();
  await expect(slide.nth(2)).toHaveAttribute('inert', '');
  await expect(slide.nth(1)).not.toHaveAttribute('inert');
  await expect(slide.nth(1)).toHaveAttribute('aria-label', 'Aurore, 2 sur 5');

  await page.keyboard.press('Tab');
  await expect(track).toBeFocused();
  await expect(track).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowRight');
  await expect(main).toHaveAttribute('data-index', '2');
  await expect(live).toHaveText('Brume, 3 sur 5');
  await expect(slide.nth(2)).toHaveAttribute('aria-disabled', 'true');
  await expect(slide.nth(2)).not.toHaveAttribute('inert');
  await picture(page, 'locked-five');
  await page.keyboard.press('End');
  await expect(main).toHaveAttribute('data-index', '4');
  const next = page.getByRole('button', { name: 'Suivant' });
  await expect(next).toBeDisabled();
  expect((await next.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Home');
  await expect(main).toHaveAttribute('data-index', '0');
  await expect(page.getByRole('button', { name: 'Précédent' })).toBeDisabled();
  await next.click();
  await expect(main).toHaveAttribute('data-index', '1');
  await expect(main).not.toHaveAttribute('data-confirmed');
  await slide.nth(1).getByRole('button', { name: 'Valider' }).tap();
  await expect(main).toHaveAttribute('data-confirmed', 'Aurore');

  await open(page, 'items=2&dir=rtl&theme=dark');
  await expect(page.locator('.carousel__dot')).toHaveCount(2);
  await expect.poll(() => track.evaluate((element) => element.scrollLeft)).toBeLessThan(0);
  await picture(page, 'rtl-two');
  await track.focus();
  await page.keyboard.press('ArrowRight');
  await expect(main).toHaveAttribute('data-index', '0');
  await page.keyboard.press('ArrowLeft');
  await expect(main).toHaveAttribute('data-index', '1');

  const cdp = await context.newCDPSession(page);
  const box = (await track.boundingBox())!;
  await flick(cdp, box.x + box.width * 0.88, box.y + 64, -box.width * 0.76);
  await expect(main).toHaveAttribute('data-index', '0');
  await flick(cdp, box.x + box.width * 0.12, box.y + 64, box.width * 0.76);
  await expect(main).toHaveAttribute('data-index', '1');

  await open(page, 'items=2&loop');
  await flick(cdp, box.x + box.width * 0.88, box.y + 64, -box.width * 0.76);
  await expect(main).toHaveAttribute('data-index', '0');
  await flick(cdp, box.x + box.width * 0.12, box.y + 64, box.width * 0.76);
  await expect(main).toHaveAttribute('data-index', '1');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 'items=8');
  await track.focus();
  await page.keyboard.press('End');
  await expect(main).toHaveAttribute('data-index', '7');
  await page.keyboard.press('Home');
  await expect(main).toHaveAttribute('data-index', '0');
});
