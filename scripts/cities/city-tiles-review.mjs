/** Browser evidence for the debug-only Paris pilot. Uses the installed Playwright browser. */
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const work = 'tmp/city-tiles';
const final = process.argv.includes('--final');
const out = final ? 'docs/design/city-tiles' : work + '/review';
const spots = [
  ['avenue-opera', 2.33316, 48.86865, 343, -1],
  ['palais-garnier', 2.332155, 48.87092, 347, -8],
  ['rue-de-la-paix', 2.331251, 48.86929, 34, -3],
  ['rue-gomboust', 2.333025, 48.867308, 289, -4],
  ['rivoli-echelle', 2.333865, 48.863304, 26, -4],
];
const isRoom = () => Number(execFileSync('df', ['-BM', '/home'], { encoding: 'utf8' }).trim().split('\n').at(-1).trim().split(/\s+/)[3].replace('M', '')) >= 42 * 1024;
if (!isRoom()) throw new Error('Under 42 GiB available on /home');
await mkdir(out, { recursive: true });

const server = await createServer({ configFile: 'debug/vite.config.mjs', configLoader: 'runner', logLevel: 'error' });
await server.listen();
try {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--renderer-process-limit=2', '--num-raster-threads=2', '--disable-dev-shm-usage', '--disable-breakpad', '--disable-crash-reporter'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const base = 'http://127.0.0.1:4186/debug/city-tiles.html';
    const open = async (params) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await page.goto(base + params, { waitUntil: 'load', timeout: 30_000 });
          await page.waitForFunction(() => window.cityTiles?.ready() && window.cityTiles.stats().triangles > 100,
            undefined, { timeout: 25_000 });
          return;
        } catch (error) {
          if (attempt === 2 || errors.length) throw error;
        }
      }
    };
    await open('');
    for (const [name, lon, lat, bearing, pitch] of spots) {
      if (!isRoom()) throw new Error('Under 42 GiB available on /home');
      await page.evaluate((pose) => window.cityTiles.jump(...pose), [lon, lat, bearing, pitch]);
      await page.waitForFunction(() => window.cityTiles?.ready());
      await page.screenshot({ path: out + '/' + name + '.jpg', type: 'jpeg', quality: 90 });
      console.log(name, await page.evaluate(() => window.cityTiles.stats()));
    }

    const [, lon, lat, bearing, pitch] = spots[1];
    await page.selectOption('#theme', 'cyberpunk');
    await page.evaluate((pose) => window.cityTiles.jump(...pose), [lon, lat, bearing, pitch]);
    await page.waitForFunction(() => window.cityTiles.ready());
    await page.screenshot({ path: out + '/palais-garnier-cyberpunk.jpg', type: 'jpeg', quality: 90 });

    await page.locator('#kart').check();
    await page.waitForFunction(() => document.querySelectorAll('#deviations li').length === 12);
    await page.screenshot({ path: out + '/kart-audit.jpg', type: 'jpeg', quality: 90 });
    await page.locator('#kart').uncheck();
    if (errors.length) throw new Error(errors.join('\n'));

    if (final) {
      if (!isRoom()) throw new Error('Under 42 GiB available on /home');
      // Start a new page on the avenue each time. A repeatable small eye turn keeps
      // the scene drawing without changing its distance cells or the visible streets.
      const measurements = [];
      for (const quality of ['high', 'medium', 'low']) {
        await open('?quality=' + quality);
        const row = await page.evaluate(async ([, lon, lat, bearing, pitch]) => {
          const statistics = (values) => {
            const sorted = [...values].sort((a, b) => a - b);
            return { count: sorted.length, p50: sorted[Math.floor(sorted.length * 0.5)], p95: sorted[Math.floor(sorted.length * 0.95)] };
          };
          const frames = [], triangles = [], calls = [];
          let last = 0;
          for (let i = 0; i < 72; i++) {
            window.cityTiles.jump(lon, lat, bearing + 0.12 * Math.sin(i / 6), pitch);
            const now = await new Promise(requestAnimationFrame);
            if (i >= 12) {
              frames.push(now - last);
              const stats = window.cityTiles.stats();
              triangles.push(stats.triangles);
              calls.push(stats.drawCalls);
            }
            last = now;
          }
          const data = window.cityTiles.timings();
          return { renderer: window.cityTiles.renderer, frames: statistics(frames), triangles: Math.max(...triangles), calls: Math.max(...calls),
            meshBytes: data.meshBytes, active: data.active, fetch: statistics(data.fetch), bake: statistics(data.mesh) };
        }, spots[0]);
        measurements.push({ quality, ...row });
      }
      const cpu = execFileSync('uname', ['-m'], { encoding: 'utf8' }).trim();
      await writeFile(work + '/measurements.json', JSON.stringify({ chromium: browser.version(), cpu, viewport: [1120, 700], measurements }, null, 2) + '\n');
      console.log(JSON.stringify(measurements, null, 2));
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
