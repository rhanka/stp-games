import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';

const input = process.argv[2];
let site = input;
let server;
let browser;
try {
  if (!input.startsWith('https://')) {
    const root = resolve(input) + sep;
    const mime = new Map([['.html', 'text/html'], ['.js', 'text/javascript'], ['.css', 'text/css'], ['.json', 'application/json']]);
    server = createServer((request, response) => {
      const pathname = new URL(request.url, site).pathname;
      const path = resolve(root, pathname === '/' ? 'index.html' : `.${pathname}`);
      if (!path.startsWith(root) || !statSync(path, { throwIfNoEntry: false })?.isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'content-type': mime.get(extname(path)) ?? 'application/octet-stream' });
      createReadStream(path).pipe(response);
    });
    await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
    site = `http://127.0.0.1:${server.address().port}/`;
  }
  browser = await chromium.launch();
  const page = await browser.newPage({
    locale: 'fr-FR', viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const answer = await page.goto(new URL('#/jeu/sudoku', site).href);
  if (!answer?.ok()) throw new Error(`Could not load the game: HTTP ${answer?.status()}`);
  if (new URL(page.url()).origin !== new URL(site).origin) throw new Error('The game redirected to another site');
  const expected = process.env.EXPECTED_BUILD;
  if (expected) {
    const build = await page.locator('meta[name="version"]').getAttribute('content');
    if (!build || !expected.startsWith(build.split(' ')[0])) throw new Error('The browser is serving another build');
  }
  const start = page.getByRole('button', { name: 'Jouer', exact: true });
  await start.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(900);
  await start.tap();
  try {
    await page.locator('main.play canvas').first().waitFor({ timeout: 20_000 });
  } catch (error) {
    const status = (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 250);
    throw new Error(`Sudoku did not start: ${status}. ${errors.join(' | ')}`, { cause: error });
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Chromium opened Sudoku and started a round');
} finally {
  await browser?.close();
  server?.close();
  server?.closeAllConnections();
}
