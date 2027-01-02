import type { Locator, Page } from '@playwright/test';
import { ids } from './catalogue';
import { expect, test } from './fixtures';

test.use({ hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce' });

const screens = [
  { width: 640, height: 360, bottomInset: 24 },
  { width: 1280, height: 720, bottomInset: 0, systemBar: 84 },
  { width: 1280, height: 800, bottomInset: 0, systemBar: 84 },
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
    const scrollport = document.querySelector('[data-scrollable] > .g-opening-view')?.getBoundingClientRect();
    const coversChoice = [...choices].some(choice => {
      const other = choice.getBoundingClientRect();
      const bottom = Math.min(other.bottom, scrollport?.bottom ?? other.bottom);
      return other.left < rect.right && other.right > rect.left
        && other.top < Math.min(rect.bottom, bottom) && bottom > rect.top;
    });
    return { inside, uncovered, coversChoice, scrollY, button: rect.toJSON(), visibleBottom };
  }, bottomInset);
  expect.soft(box, `${game}: ${await action.textContent()}`).toMatchObject({
    inside: true, uncovered: true, coversChoice: false, scrollY: 0,
  });
}

test('every game opens with its main action in reach on tablets and phones', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  const play = page.locator('.g-start button[type=submit]');
  const download = page.getByRole('button', { name: /^(Télécharger|Reprendre) \(/ });
  for (const { width, height, bottomInset, systemBar = 0 } of screens) {
    await page.setViewportSize({ width, height });
    // Android may retain a system bar even when the page extends to the screen edge.
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: bottomInset } });
    for (const id of ids) {
      const game = `${id} ${width}×${height}`;
      await test.step(game, async () => {
        await page.goto(`./#/jeu/${id}`);
        await expect(play.or(download).first()).toBeVisible();
        if (await download.isVisible()) {
          await checkAction(download, game, Math.max(bottomInset, systemBar));
          await download.press('Enter');
        }
        await expect(play).toBeVisible();
        const actions = play.locator('..').getByRole('button');
        for (const action of await actions.all()) {
          await checkAction(action, game, Math.max(bottomInset, systemBar ? 96 : 0));
        }
      });
    }
  }
});

test('an unreported Android bar covers neither dock button at either tablet height', async ({ page }) => {
  await page.goto('./#/jeu/aligne-4');
  const dock = page.locator('.g-dock');
  await expect(dock.getByRole('button', { name: 'Jouer' })).toBeVisible();
  await expect(dock.getByRole('button', { name: 'Réglages' })).toBeVisible();
  await page.evaluate(() => {
    const bar = document.createElement('div');
    bar.setAttribute('aria-hidden', 'true');
    Object.assign(bar.style, { position: 'fixed', inset: 'auto 0 0', height: '84px', background: '#242832', zIndex: '10000' });
    document.body.append(bar);
  });
  for (const height of [720, 800]) {
    await page.setViewportSize({ width: 1280, height });
    await afterFrames(page);
    expect(await page.evaluate(() => visualViewport!.height)).toBe(height);
    for (const action of await dock.getByRole('button').all()) await checkAction(action, `1280×${height} with Android bar`, 96);
    const opponent = page.getByRole('group', { name: 'Adversaire' });
    const lastChoice = await opponent.getByRole('radio').last().boundingBox();
    const view = await page.locator('.g-opening-view').boundingBox();
    const dockBox = await dock.boundingBox();
    expect(lastChoice!.y + lastChoice!.height).toBeLessThanOrEqual(Math.min(view!.y + view!.height, dockBox!.y));
  }
});

async function afterFrames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

test('the dock keeps its opening arrangement while the browser bar folds', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 616 });
  await page.addInitScript(() => {
    Object.defineProperty(visualViewport!, 'height', { configurable: true, value: 560 });
    const opening = new MutationObserver(() => {
      const dock = document.querySelector('.g-dock');
      if (!dock) return;
      document.documentElement.dataset.openingDock = getComputedStyle(dock).position;
      opening.disconnect();
    });
    opening.observe(document, { childList: true, subtree: true });
  });
  await page.goto('./#/jeu/aligne-4');
  const dock = page.locator('.g-dock');
  await expect(dock).toBeVisible();
  await expect.soft(page.locator('html')).toHaveAttribute('data-opening-dock', 'fixed', { timeout: 1000 });
  for (const [height, position] of [[616, 'fixed'], [680, 'fixed'], [681, 'relative'], [560, 'relative']] as const) {
    await page.evaluate(value => {
      Object.defineProperty(visualViewport!, 'height', { configurable: true, value });
      visualViewport!.dispatchEvent(new Event('resize'));
    }, height);
    await afterFrames(page);
    expect.soft(await dock.evaluate(element => getComputedStyle(element).position), `${height}px tall`).toBe(position);
  }
  await page.setViewportSize({ width: 430, height: 560 });
  await afterFrames(page);
  expect(await dock.evaluate(element => getComputedStyle(element).position)).toBe('fixed');
});

test('pinch zoom and the keyboard leave the scene in place, and a rotation fits it again', async ({ page, context }) => {
  await page.setViewportSize({ width: 412, height: 700 });
  await page.goto('./#/jeu/aligne-4');
  const play = page.getByRole('button', { name: 'Jouer', exact: true });
  await expect(play).toBeVisible();
  const scene = page.locator('.g-scene');
  const size = () => scene.evaluate(element => element.getBoundingClientRect().height);
  const initial = await size();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await afterFrames(page);
  expect(await page.evaluate(() => visualViewport!.scale)).toBeGreaterThan(1.01);
  expect.soft(await size()).toBe(initial);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await afterFrames(page);

  await page.evaluate(() => {
    const field = document.createElement('input');
    field.id = 'test-keyboard-field';
    field.style.position = 'fixed';
    field.style.top = '0';
    document.body.append(field);
    field.focus({ preventScroll: true });
    Object.defineProperty(visualViewport!, 'height', { configurable: true, value: 280 });
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  await afterFrames(page);
  expect.soft(await size()).toBe(initial);
  await page.setViewportSize({ width: 412, height: 300 });
  await afterFrames(page);
  expect.soft(await size()).toBe(initial);
  await page.setViewportSize({ width: 412, height: 730 });
  await page.evaluate(() => {
    Object.defineProperty(visualViewport!, 'height', { configurable: true, value: 720 });
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  await afterFrames(page);
  expect.soft(await scene.evaluate(element => element.closest<HTMLElement>('main')!.style.getPropertyValue('--g-visible-height').trim())).toBe('720px');
  await expect(page.locator('#test-keyboard-field')).toBeFocused();

  await page.evaluate(() => { Reflect.deleteProperty(visualViewport!, 'height'); });
  await page.setViewportSize({ width: 700, height: 412 });
  await expect.poll(size).toBe(412);
  await expect(page.locator('#test-keyboard-field')).toBeFocused();
  await page.evaluate(() => { document.getElementById('test-keyboard-field')!.remove(); });
  await checkAction(play, 'after rotating the phone');
  await page.evaluate(() => {
    visualViewport!.dispatchEvent(new Event('resize'));
    // The engine finishes updating its viewport one frame after the resize notification.
    requestAnimationFrame(() => Object.defineProperty(visualViewport!, 'height', { configurable: true, value: 380 }));
  });
  await expect.poll(size).toBe(380);
  await checkAction(play, 'after the system reports a shorter viewport');
  await page.evaluate(() => {
    Object.defineProperty(visualViewport!, 'height', { configurable: true, value: 381 });
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  await afterFrames(page);
  expect.soft(await size()).toBe(380);
  await play.focus();
  await page.keyboard.press('Tab');
  await expect.soft(page.locator('.g-settings :focus')).toHaveCount(1);
});

test('a focused choice stays above the dock and a swipe can leave a dense scene', async ({ page, context }) => {
  await page.setViewportSize({ width: 412, height: 360 });
  await page.goto('./#/jeu/aligne-4');
  const scrollport = page.locator('.g-opening[data-scrollable] .g-opening-view');
  await expect(scrollport).toBeVisible();
  const choice = scrollport.getByRole('radio').last();
  await choice.focus();
  const label = await choice.boundingBox();
  const view = await scrollport.boundingBox();
  const dock = await page.locator('.g-dock').boundingBox();
  await checkAction(page.getByRole('button', { name: 'Jouer', exact: true }), '360px browser tab without a safe-area inset', 24);
  expect(label!.y).toBeGreaterThanOrEqual(view!.y);
  expect(label!.y + label!.height).toBeLessThanOrEqual(Math.min(view!.y + view!.height, dock!.y));

  await page.evaluate(() => scrollTo(0, 0));
  const cdp = await context.newCDPSession(page);
  // Swipe on the page beside the inner scroll region, with that region still away from its end.
  await scrollport.evaluate(element => { element.scrollTop = 0; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 5, y: 245 }] });
  for (const y of [225, 195, 165, 135, 105]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 5, y }] });
    await afterFrames(page);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});
