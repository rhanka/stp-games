// Films a whole race driven by the simulated drivers from rules.test.ts, from the track state
// the game exposes as window.wakeRace (see index.ts): braking is keyed to the distance to the
// next bend, steering to the driver's line and gaps to rivals, never to a wall clock. A film
// driven by elapsed-time key patterns is not a good (or weak) driver's film and must not be
// named one. Usage: node scripts/cars/film.mjs [good|weak] [output-dir]
// Needs the dev server (vite, so window.wakeRace is exposed) and a Chromium from Playwright; run it only with disk to spare.
import { mkdir, rename } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from '../../node_modules/playwright/index.mjs';

const style = process.argv[2] === 'weak' ? 'weak' : 'good';
const out = process.argv[3] ?? 'tmp/racefair-film';
const port = 4331;
await mkdir(`${out}/video`, { recursive: true });

// Track geometry from track.ts: two 298.94 m straights joined by semicircles of radius 64 m.
const STRAIGHT = 500 - Math.PI * 64;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const metresToBend = (s) => Math.max(0, STRAIGHT - (((s % 1000) + 1000) % 1000 % 500));

// The "good" and "weak" drivers of rules.test.ts, at the middle draw of their seeded ranges.
const drivers = {
  good: { corner: 35.49, decel: 11.3, line: 0.25, overtakeGap: 13 },
  weak: { corner: 37.49, decel: 16.5, line: 0, overtakeGap: 14 },
};
const driver = drivers[style];

function command(state) {
  const { player } = state;
  const d = metresToBend(player.s);
  const boost = style === 'weak'
    ? d > 150 && player.speed > 45 && state.nitrous > 0.6
    : d > 125 && player.speed > 37 && state.nitrous > 0.025;
  let steerLine = driver.line;
  if (style === 'weak') {
    steerLine = clamp(Math.sin(state.time * 0.5 + 1.7) * 5.2, -5.2, 5.2);
    if (state.rivals.some((rival) => Math.abs(rival.s - player.s) < 14)) steerLine = player.lane;
  }
  for (const rival of state.rivals) {
    const gap = rival.s - player.s;
    if (gap > 0 && gap < driver.overtakeGap && Math.abs(rival.lane - player.lane) < 2.1) {
      const sides = player.lane >= rival.lane ? [2.9, -2.9] : [-2.9, 2.9];
      for (const side of sides) {
        const target = clamp(rival.lane + side, -4.2, 4.2);
        const clear = Math.abs(target - rival.lane) >= 2.5 && state.rivals.every((other) => other === rival ||
          Math.abs(other.s - player.s) > 11 || Math.abs(other.lane - target) > 2.5);
        if (clear) { steerLine = target; break; }
      }
    }
  }
  return {
    brake: player.speed > Math.sqrt(driver.corner ** 2 + 2 * driver.decel * d),
    boost,
    left: steerLine < player.lane - 0.25,
    right: steerLine > player.lane + 0.25,
  };
}

const server = spawn('npx', ['vite', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
  cwd: new URL('../..', import.meta.url).pathname,
  env: { ...process.env, PATH: '/home/antoinefa/.nvm/versions/node/v24.18.0/bin:' + process.env.PATH },
  stdio: ['ignore', 'pipe', 'pipe'],
});
console.log('dev-pid', server.pid);
server.stderr.on('data', (chunk) => process.stderr.write(String(chunk)));

let browser;
try {
  for (let i = 0; i < 60; i++) {
    try { const reply = await fetch(`http://127.0.0.1:${port}/`); if (reply.ok) break; } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const exe = process.env.PLAYWRIGHT_BROWSERS_PATH
    ? process.env.PLAYWRIGHT_BROWSERS_PATH + '/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell'
    : undefined;
  browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 700 }, hasTouch: true, locale: 'en-CA',
    recordVideo: { dir: `${out}/video`, size: { width: 390, height: 700 } },
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log(style, 'pageerror', error.message.slice(0, 140)));
  await page.goto(`http://127.0.0.1:${port}/#/jeu/quai-sillage`);
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Play', exact: true }).tap();
  const held = new Set();
  const setKey = async (name, down) => {
    if (down && !held.has(name)) { held.add(name); await page.keyboard.down(name); }
    if (!down && held.has(name)) { held.delete(name); await page.keyboard.up(name); }
  };
  const readState = () => page.evaluate(() => {
    const race = window.wakeRace;
    if (!race) return null;
    return {
      time: race.time, nitrous: race.nitrous,
      player: { s: race.player.s, lane: race.player.lane, speed: race.player.speed, finish: race.player.finish },
      rivals: race.rivals.map((rival) => ({ s: rival.s, lane: rival.lane })),
    };
  });
  let state = null;
  for (let i = 0; i < 200 && !state; i++) { state = await readState(); if (!state) await page.waitForTimeout(100); }
  if (!state) throw new Error('the game exposed no race state to film from');
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline && state.player.finish === null) {
    const keys = command(state);
    await setKey('ArrowDown', keys.brake);
    await setKey('Space', keys.boost && !keys.brake);
    await setKey('ArrowLeft', keys.left);
    await setKey('ArrowRight', keys.right);
    await page.waitForTimeout(100);
    state = await readState();
    if (!state) break;
  }
  for (const name of [...held]) await setKey(name, false);
  console.log(style, 'finished =', state?.player.finish !== null && state?.player.finish !== undefined,
    '| status:', (await page.locator('.status').innerText().catch(() => '')).slice(0, 160));
  const videoPath = await page.video()?.path();
  await context.close();
  if (videoPath) await rename(videoPath, `${out}/film-${style}.webm`);
  console.log('film:', `${out}/film-${style}.webm`);
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
