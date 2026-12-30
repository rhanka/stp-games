// Takes the phone pictures of the store listings: the games in play, in the app of one game, on a
// portrait phone, in both languages. Run on the runner (the Android workflow) after `npm run build`
// and `bash scripts/chromium.sh`: the script serves the built site, drives each game with the
// browser of the tests and writes android/store/<id>/phone-<n>-<lang>.png (1080 x 1920).
//
// The compositions of scripts/android-store.mjs stay for the feature picture only; these are real
// captures of the running games, which no artwork can replace.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGames } from './android-games.mjs';

const root = join(import.meta.dirname, '..');
const STORE = 'android/store';

/** The phone of the captures: a portrait screen whose pixels are 1080 x 1920 (360 x 640 at 3x). */
export const PHONE = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
/** The size of a capture in pixels. */
export const pixelSize = (device) => ({
  width: device.viewport.width * device.deviceScaleFactor,
  height: device.viewport.height * device.deviceScaleFactor,
});
/** The languages of the listings, and the browser locale that selects each. */
export const LANGUAGES = [['fr', 'fr-FR'], ['en', 'en-GB']];
/** How many pictures a game gives, in each language: the start screen, then five moments of a round. */
export const SHOTS = 6;
/** Generic touches on the canvas, as fractions of its box: the same spread the browser tests use. */
const TAPS = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.35, 0.65], [0.65, 0.65], [0.2, 0.8], [0.5, 0.8], [0.8, 0.8]];

/** The pictures to take for the games of games.json: six per game, in both languages. */
export function plan(games) {
  return games.flatMap((game) => LANGUAGES.flatMap(([language]) =>
    Array.from({ length: SHOTS }, (_, index) => ({
      id: game.id,
      language,
      file: join(STORE, game.id, `phone-${index + 1}-${language}.png`),
    }))));
}

/** The size written in a PNG header (IHDR), to check a capture before it goes to the store. */
export function pngSize(bytes) {
  if (bytes.length < 24 || bytes.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

if (process.argv[1] === import.meta.filename) {
  const { chromium } = await import('@playwright/test');
  const { games } = readGames(readFileSync(join(root, 'android/games.json'), 'utf8'));
  const expected = pixelSize(PHONE);
  const port = 4174;
  const base = `http://127.0.0.1:${port}/`;
  // Serve the built site, as the browser tests do.
  const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'inherit' });
  const stop = () => server.kill();
  process.on('exit', stop);
  try {
    let up = false;
    for (let attempt = 0; attempt < 60 && !up; attempt++) {
      try {
        up = (await fetch(base)).ok;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    if (!up) throw new Error(`the preview of the built site does not answer on ${base}`);
    const browser = await chromium.launch();
    try {
      for (const game of games) {
        for (const [language, locale] of LANGUAGES) {
          const context = await browser.newContext({ ...PHONE, locale });
          const page = await context.newPage();
          // The start address of the app: the mark and the game, as the launcher opens it.
          await page.goto(`${base}?app=${game.id}#/jeu/${game.id}`);
          const play = page.locator('button.g-play');
          await play.waitFor({ state: 'visible', timeout: 60_000 });
          await page.waitForFunction(() => {
            const button = document.querySelector('button.g-play');
            return button instanceof HTMLButtonElement && !button.disabled;
          }, null, { timeout: 60_000 });
          await page.screenshot({ path: join(root, STORE, game.id, `phone-1-${language}.png`) });
          // A round, with generic touches on the canvas; a picture every moment.
          await play.tap();
          const canvas = page.locator('.stage canvas');
          await canvas.waitFor({ state: 'visible', timeout: 60_000 });
          for (let shot = 2; shot <= SHOTS; shot++) {
            const box = await canvas.boundingBox();
            if (box) {
              const [fx, fy] = TAPS[(shot - 2) % TAPS.length];
              await page.touchscreen.tap(box.x + box.width * fx, box.y + box.height * fy);
            }
            await page.waitForTimeout(1200);
            await page.screenshot({ path: join(root, STORE, game.id, `phone-${shot}-${language}.png`) });
          }
          await context.close();
          console.log(`${game.id} (${language}): ${SHOTS} pictures`);
        }
      }
    } finally {
      await browser.close();
    }
  } finally {
    stop();
  }
  // Every capture must be the portrait phone size, or it does not go to the store.
  for (const shot of plan(games)) {
    const got = pngSize(readFileSync(join(root, shot.file)));
    if (got.width !== expected.width || got.height !== expected.height) {
      throw new Error(`${shot.file}: ${got.width}x${got.height}, expected ${expected.width}x${expected.height}`);
    }
    console.log(`${shot.file} ${got.width}x${got.height}`);
  }
}
