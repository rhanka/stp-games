// Takes the phone pictures of the store listings: the games in play, in the app of one game, on a
// portrait phone, in both languages. Run on the runner (the Android workflow) after `npm run build`
// and `bash scripts/chromium.sh`: the script serves the built site, drives each game with the
// browser of the tests and writes android/store/<id>/phone-<n>-<lang>.png (1080 x 1920).
//
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { upright, VIEW } from '../src/tiles/layout.ts';
import { join } from 'node:path';
import { readGames } from './android-games.mjs';
import { FEATURE, makeStore } from './android-store.mjs';
import { startKartCarousel } from './kart-choices.mjs';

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
const TABLES = ['ile-au-tresor', 'vingt-mille-lieues', 'livre-de-la-jungle', 'belle-au-bois-dormant', 'thesee-et-le-minotaure'];

/** Each frame comes from a new round, with its own table, scenery, view or puzzle. */
/** @type {Record<string, { options: Record<string, string>, level?: number, win?: boolean }[]>} */
const SCENES = {
  flipper: [
    ...TABLES.map((table) => ({ options: { table, vue: '3d' } })),
    { options: { table: 'ile-au-tresor', vue: '2d' } },
  ],
  degringolade: [
    { bolide: 'frelon', circuit: 'paris', aspect: 'paris' },
    { bolide: 'bulldog', circuit: 'plage' },
    { bolide: 'lame', circuit: 'jungle' },
    { bolide: 'comete', circuit: 'col' },
    { bolide: 'frelon', circuit: 'paris', aspect: 'cartoon' },
    { bolide: 'comete', circuit: 'paris', aspect: 'paris1900' },
  ].map((track) => ({ options: { ...track, tours: '1', vitesse: 'fou' } })),
  'la-barque-coincee': [
    { level: 0, options: { vue: '3d' } },
    { level: 10, options: { vue: '3d' } },
    { level: 25, options: { vue: '3d' } },
    { level: 49, options: { vue: '3d' } },
    { level: 49, options: { vue: '2d' } },
    { level: 0, options: { vue: '2d' }, win: true },
  ].map(({ options, ...scene }) => ({ ...scene, options: { ...options, decor: 'plaisance' } })),
};

export const SHOTS = 6;

/** The pictures to take for the games of games.json: six per game, in both languages.
 * @param {{ id: string }[]} games
 */
export function plan(games) {
  return games.flatMap((game) => {
    const scenes = SCENES[game.id];
    if (scenes?.length !== SHOTS) throw new Error(`${game.id}: expected ${SHOTS} capture scenes`);
    return LANGUAGES.flatMap(([language, locale]) => scenes.map((scene, index) => ({
      ...scene, id: game.id, language, locale,
      file: join(STORE, game.id, `phone-${index + 1}-${language}.png`),
    })));
  });
}

/** The size written in a PNG header (IHDR), to check a capture before it goes to the store. */
export function pngSize(bytes) {
  if (bytes.length < 24 || bytes.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

async function startRound(page, base, id, options) {
  await page.goto(`${base}?app=${id}#/jeu/${id}`);
  await page.waitForFunction(() => {
    const button = document.querySelector('form button.g-play');
    return button instanceof HTMLButtonElement && !button.disabled;
  }, null, { timeout: 60_000 });
  const form = page.locator('form').filter({ has: page.locator('button.g-play') });
  for (const [name, value] of Object.entries(options)) {
    if (id === 'flipper' && name === 'table') continue;
    if (id === 'degringolade' && ['bolide', 'pilote', 'circuit'].includes(name)) continue;
    const group = form;
    const radioSelector = `input[name="${name}"][value="${value}"]`;
    const radio = group.locator(radioSelector);
    if (!(await radio.isChecked())) {
      const label = group.locator('label').filter({ has: page.locator(radioSelector) });
      // A choice can sit under the sticky Play dock until the page is scrolled.
      await label.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await label.tap();
    }
    if (!(await radio.isChecked())) throw new Error(`${id}: could not choose ${name}=${value}`);
  }
  await form.locator('button.g-play').tap({ timeout: 60_000 });
  if (id === 'degringolade') await startKartCarousel(page, options);
  if (id === 'flipper') {
    const chooser = page.locator('.flipper-selection');
    const index = await chooser.locator(`[data-table-choice="${options.table}"]`).evaluate(element =>
      [...element.parentElement.children].indexOf(element));
    await chooser.locator('.carousel__dots button').nth(index).tap();
    await page.locator(`.flipper-selection[data-table="${options.table}"] [data-round-confirm="table"]`).tap();
  }
  await page.locator('.stage canvas').waitFor({ state: 'visible', timeout: 30_000 });
}

async function featureScene(browser, base, id, language) {
  const [, locale] = LANGUAGES.find(([key]) => key === language);
  const context = await browser.newContext({ bypassCSP: true, viewport: FEATURE, locale, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    const scene = SCENES[id][id === 'la-barque-coincee' ? 3 : 0];
    await prepareBoard(page, scene.level);
    await page.addInitScript(() => {
      const sceneOnly = () => document.documentElement.setAttribute('data-store-scene', '');
      if (document.documentElement) sceneOnly();
      else document.addEventListener('DOMContentLoaded', sceneOnly, { once: true });
    });
    // Croc takes the player's Bras-en-l’Air, leaving all four machines on the starting grid.
    const options = id === 'degringolade' ? { ...scene.options, pilote: 'croc' } : scene.options;
    await startRound(page, base, id, options);
    // A canvas screenshot also includes DOM elements painted in front of it.
    await page.addStyleTag({ content: `
      .play-body > :not(.stage), .stage > :not(canvas), .play > :not(.play-body):not(.play-ground) {
        visibility: hidden;
      }
    ` });
    await page.locator('.stage-solid canvas').waitFor({ state: 'visible', timeout: 30_000 });
    if (id === 'degringolade') await race(page);
    else if (id === 'flipper') await flippers(page);
    return await page.locator('.stage canvas').screenshot({ timeout: 30_000 });
  } finally {
    await context.close();
  }
}

async function flippers(page) {
  // Same launch and flippers as the game's keyboard round.
  await page.keyboard.press('Space', { delay: 400 });
  for (const side of ['ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
    await page.keyboard.press(side, { delay: 160 });
    await page.waitForTimeout(300);
  }
}

async function race(page) {
  // Wait for the countdown, then use the steering, drift and gadget keys from play.e2e.ts.
  await page.waitForFunction(() => /(?:Tour|Lap)\s+1/i.test(document.querySelector('.status')?.textContent ?? ''), null, { timeout: 30_000 });
  for (const key of ['ArrowLeft', 'Space', 'ArrowRight', 'KeyX']) {
    await page.keyboard.press(key, { delay: 220 });
    await page.waitForTimeout(240);
  }
}

async function harbour(page, { language, win }) {
  const { x, y, width, height } = upright.buttons.hint;
  const board = await page.locator('.stage .board').boundingBox();
  if (!board) throw new Error('The harbour board is missing');
  const tap = () => page.touchscreen.tap(board.x + (x + width / 2) * board.width / VIEW.width,
    board.y + (y + height / 2) * board.height / VIEW.height);
  const status = page.locator('.status');
  const won = language === 'fr' ? /Réussi|Bien joué|Parfait/ : /Done!|Well played!|Perfect!/;
  const moved = language === 'fr' ? /Coups\s*:/ : /Moves\s*:/;
  for (let attempt = 0; attempt < 20; attempt++) {
    // The first tap shows a hint. The second plays it after the solver has found it.
    await tap();
    await page.waitForTimeout(600);
    const text = await status.textContent();
    if (won.test(text ?? '') || (!win && moved.test(text ?? ''))) return;
  }
  throw new Error(win ? 'The harbour did not reach a win' : 'The harbour did not register a move');
}

async function prepareBoard(page, level) {
  if (!level) return;
  // An isolated player's progress opens the requested board via the same path as a returning player.
  await page.addInitScript((level) => localStorage.setItem('stp-games.la-barque-coincee',
    JSON.stringify({ version: 1, stars: '1'.repeat(level) })), level);
}

async function capture(browser, base, shot) {
  const context = await browser.newContext({ ...PHONE, locale: shot.locale, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await prepareBoard(page, shot.level);
    await startRound(page, base, shot.id, shot.options);
    const canvas = page.locator('.stage canvas');
    const before = await canvas.screenshot({ timeout: 30_000 });
    if (shot.id === 'flipper') await flippers(page);
    else if (shot.id === 'degringolade') await race(page);
    else await harbour(page, shot);
    if (await page.locator('.play-ended').count()) throw new Error(`${shot.file}: the round already ended`);
    const after = await canvas.screenshot({ timeout: 30_000 });
    if (before.equals(after)) throw new Error(`${shot.file}: gameplay did not change the canvas`);
    const bytes = await page.screenshot();
    const { width, height } = pngSize(bytes);
    const expected = pixelSize(PHONE);
    if (width !== expected.width || height !== expected.height) {
      throw new Error(`${shot.file}: ${width}x${height}, expected ${expected.width}x${expected.height}`);
    }
    mkdirSync(join(root, STORE, shot.id), { recursive: true });
    writeFileSync(join(root, shot.file), bytes);
    console.log(`${shot.file} ${width}x${height}`);
    return bytes;
  } finally {
    await context.close();
  }
}

if (process.argv[1] === import.meta.filename) {
  const { chromium } = await import('@playwright/test');
  const { games } = readGames(readFileSync(join(root, 'android/games.json'), 'utf8'));
  const port = 4174;
  const base = `http://127.0.0.1:${port}/`;
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'inherit' });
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
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const previous = new Map();
      for (const shot of plan(games)) {
        const bytes = await capture(browser, base, shot);
        const key = `${shot.id}/${shot.language}`;
        if (previous.get(key)?.equals(bytes)) throw new Error(`${shot.file}: same picture as the previous capture`);
        previous.set(key, bytes);
      }
      await makeStore(browser, games, (id, language) => featureScene(browser, base, id, language));
    } finally {
      await browser.close();
    }
  } finally {
    stop();
  }
}
