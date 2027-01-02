import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';

const [, , folder, game] = process.argv;
if (!folder || !/^[a-z0-9-]+$/.test(game ?? '')) throw new Error('Usage: new-game.mjs <site folder> <game id>');
const root = resolve(folder) + sep;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.woff2': 'font/woff2',
};
let site;
const server = createServer((request, response) => {
  const path = new URL(request.url, site).pathname;
  const file = resolve(root, path === '/' ? 'index.html' : `.${decodeURIComponent(path)}`);
  if (!file.startsWith(root) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
});
const screens = [
  { name: 'phone', width: 360, height: 640, colorScheme: 'light' },
  { name: 'landscape', width: 740, height: 360, colorScheme: 'light' },
  { name: 'tablet', width: 1280, height: 800, colorScheme: 'dark' },
];
let browser;
const failures = [];
try {
  await new Promise((ready, fail) => server.once('error', fail).listen(0, '127.0.0.1', ready));
  site = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
  for (const { name, width, height, colorScheme } of screens) {
    const small = width < 1000;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: small ? 2 : 1,
      hasTouch: true, isMobile: small, locale: 'fr-FR', colorScheme, serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => failures.push(`${name}: ${error.message}`));
      page.on('console', (line) => {
        if (line.type() === 'error') console.log(`${name} browser console: ${line.text().slice(0, 200)}`);
      });
      const shot = (phase) => page.screenshot({
        path: `deploy-shots/${game}-${name}-${phase}.png`, timeout: 15_000,
      });
      await page.goto(`${site}#/jeu/${game}`);
      const play = page.locator('button.g-play');
      const download = page.getByRole('button', { name: /^(Télécharger|Reprendre) \(/ });
      await play.or(download).first().waitFor({ timeout: 12_000 });
      if (await download.isVisible()) await download.press('Enter');
      await play.waitFor({ timeout: 12_000 });
      await page.waitForTimeout(700);
      await shot('game-page');
      await play.click();
      const canvas = page.locator('.stage canvas').first();
      const confirm = page.locator('[data-round-confirm]');
      for (let step = 0; step < 5; step++) {
        await canvas.or(confirm).first().waitFor({ timeout: 8_000 });
        if (!(await confirm.isVisible())) break;
        const choice = await confirm.getAttribute('data-round-confirm');
        await confirm.click();
        await page.locator(`[data-round-confirm="${choice}"]`).waitFor({ state: 'hidden' });
      }
      await canvas.waitFor({ timeout: 8_000 });
      await page.waitForTimeout(2_200);
      await shot('round-start');
      const box = await canvas.boundingBox();
      if (!box || (await canvas.screenshot({ timeout: 15_000 })).length < 4_000) throw new Error('Empty game canvas');
      const point = (x, y) => [box.x + box.width * x, box.y + box.height * y];
      for (const [x, y] of [[0.5, 0.5], [0.3, 0.45], [0.7, 0.6], [0.5, 0.3]]) {
        await page.touchscreen.tap(...point(x, y));
        await page.waitForTimeout(450);
      }
      await shot('after-taps');
      for (const [from, to] of [[[0.35, 0.5], [0.65, 0.5]], [[0.5, 0.35], [0.5, 0.65]], [[0.65, 0.4], [0.35, 0.6]]]) {
        await page.mouse.move(...point(...from));
        await page.mouse.down();
        await page.mouse.move(...point(...to), { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(400);
      }
      for (const key of ['ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter', 'ArrowLeft', 'Space']) {
        await page.keyboard.press(key);
        await page.waitForTimeout(250);
      }
      await page.waitForTimeout(900);
      await shot('after-drags-and-keys');
      const status = await page.locator('[role=status]').first().textContent({ timeout: 8_000 });
      console.log(`${game} on ${name} (${Math.round(box.width)}x${Math.round(box.height)}) | ${status?.slice(0, 140)}`);
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    } finally {
      await context.close();
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
