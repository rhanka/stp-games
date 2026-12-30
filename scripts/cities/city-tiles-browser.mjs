/** Shared setup for the pilot's one-browser checks. */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

export const work = process.env.CITY_TILES_WORK_DIR ?? 'tmp/city-tiles';
export const viewport = { width: 1120, height: 700 };
const software = /swiftshader|llvmpipe|softpipe|software|lavapipe/i;

export function diskCheck() {
  const available = Number(execFileSync('df', ['-B1', '--output=avail', '/home'], { encoding: 'utf8' }).trim().split('\n').at(-1));
  if (available < 40 * 1024 ** 3) throw new Error('Under 40 GiB available on /home');
}

export function statistics(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return { count: 0, p50: null, p95: null, max: null };
  const percentile = (n) => sorted[Math.ceil(n * sorted.length) - 1];
  return { count: sorted.length, p50: percentile(0.50), p95: percentile(0.95), max: sorted.at(-1) };
}

function hardwareDevice() {
  try {
    return readdirSync('/dev/dri').some((name) => name.startsWith('renderD'));
  } catch {
    return false;
  }
}

export async function withPilot(run, size = viewport, initial = '') {
  diskCheck();
  const server = await createServer({ configFile: 'debug/vite.config.mjs', configLoader: 'runner', logLevel: 'error', server: { port: 0 } });
  await server.listen();
  try {
    const { port } = server.httpServer.address();
    const base = 'http://127.0.0.1:' + port + '/debug/city-tiles.html';
    const modes = hardwareDevice() ? ['vulkan', 'gl', 'swiftshader'] : ['swiftshader'];
    let lastError;
    for (const mode of modes) {
      const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=' + mode,
        ...(mode === 'swiftshader' ? ['--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist']),
        '--renderer-process-limit=1', '--num-raster-threads=2', '--disable-breakpad', '--disable-crash-reporter'] });
      let diskFailure;
      const watchDisk = setInterval(() => {
        try {
          diskCheck();
        } catch (error) {
          diskFailure = error;
          void browser.close();
        }
      }, 10_000);
      try {
        const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
        const errors = [];
        page.on('pageerror', (error) => errors.push(String(error)));
        const open = async (params = '') => {
          await page.goto(base + params, { waitUntil: 'load', timeout: 30_000 });
          await page.waitForFunction(() => window.cityTiles?.ready(), undefined, { timeout: 50_000 });
          const failure = await page.evaluate(() => String(window.cityTiles.error ?? ''));
          if (failure || errors.length) throw new Error([failure, ...errors].filter(Boolean).join('\n'));
        };
        let renderer;
        try {
          await open(initial);
          renderer = await page.evaluate(() => window.cityTiles.renderer);
        } catch (error) {
          if (errors.length || mode === 'swiftshader') throw error;
          lastError = error;
          continue;
        }
        if (mode !== 'swiftshader' && software.test(renderer)) {
          lastError = new Error(renderer);
          continue;
        }
        console.log('Chromium ' + browser.version() + ' · ' + renderer);
        await run({ page, open, renderer, software: software.test(renderer), chromium: browser.version(), errors });
        if (errors.length) throw new Error(errors.join('\n'));
        return;
      } catch (error) {
        throw diskFailure ?? error;
      } finally {
        clearInterval(watchDisk);
        await browser.close();
      }
    }
    throw lastError ?? new Error('No Chromium renderer available');
  } finally {
    await server.close();
  }
}
