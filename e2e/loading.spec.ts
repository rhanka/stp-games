// Loading: the catalogue without the games, one game at a time, no connection, a large game to download and to remove.
import { createHash } from 'node:crypto';
import type { BrowserContext, Page } from '@playwright/test';
import { keptMark, type PackFile, readShare, readShares, type Share } from '../src/pwa/pack';
import { gamesAsked } from './asked';
import { downloadGame, Driver, settled } from './driver';
import { expect, test } from './fixtures';
import { keepSmallGames, takenByWorker } from './kept';
import { changedPixels, decodePng } from './pixels';

/** What the lists of files say, that the page names: read from the site, not through the page. */
async function readLists(page: Page, language: 'fr' | 'en' = 'fr') {
  const site = test.info().project.use.baseURL!;
  const html = await (await page.request.get(site)).text();
  const names = readShares(/<meta name="packs" content="([^"]*)">/.exec(html)![1])!;
  const shares = await Promise.all(names.map(async ([path]) => readShare(await (await page.request.get(new URL(path, site).href)).text(), language)));
  const urls = (of: (share: Share) => PackFile[]) => [...new Set(shares.flatMap(of).map(([path]) => new URL(path, site).href))];
  return { packs: shares.flatMap(({ packs }) => packs), early: urls(({ early }) => early), scene: urls(({ scene }) => scene), own: urls(({ own }) => own) };
}
const button = (page: Page, name: string | RegExp) => page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
const racingFr = /C’est parti\s*!|Glisse pour tourner|Les flèches pour tourner/;

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

test.describe('without a worker', () => {
  test.use({ serviceWorkers: 'block' });

  test('the catalogue and its pictures load no game, and a game loads alone', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    await page.goto('./');
    await expect(page.locator('a.card').first()).toBeVisible();
    await expect(page.locator('.cover .cover-drawn').first()).toBeVisible();
    // `early` is asked for by the page itself: the 3D part, and the rest of the shell. The painter of the boxes, in `own`, can share a file with games.
    const { packs, early, own } = await readLists(page);
    const files = (list: typeof packs) => new Set(list.flatMap((pack) => pack.files.map(([path]) => new URL(path, page.url()).href)));
    const ofGames = files(packs);
    const ofGamesAlone = (urls: Iterable<string>) => [...new Set(urls)].filter((url) => ofGames.has(url) && !early.includes(url) && !own.includes(url)).sort();
    const loaded = () => ofGamesAlone(asked);
    expect(packs.length).toBeGreaterThan(10);
    expect(loaded()).toEqual([]); // not even a file that the games share
    const driver = new Driver(page, 'phone', 'serpent');
    await driver.openFromCatalogue();
    await driver.start();
    expect(gamesAsked(packs, asked.filter((url) => !own.includes(url)), page.url())).toEqual(['serpent']);
    expect(loaded()).toEqual(ofGamesAlone(files(packs.filter(({ id }) => id === 'serpent'))));
  });

  test('the parts of a game are a row that slides: all is in the screen, the next one shows its edge, the chosen one comes whole, by touch and by keys', async ({ page }) => {
    // This presentation still uses the shell's row of parts.
    await page.addInitScript(() => localStorage.setItem('stp-games.age', JSON.stringify({ version: 1, band: '3-6' })));
    await page.goto('./#/jeu/poudre-d-escampette');
    await expect(button(page, 'Jouer')).toBeEnabled();
    await settled(page);
    const cards = page.locator('.g-parts label');
    const radios = page.getByRole('group', { name: 'Départ' }).getByRole('radio');
    const count = await cards.count();
    expect(count).toBeGreaterThan(2);
    await expect(radios).toHaveCount(count);
    /** Of each part, how much of its width the player sees. */
    const seen = () => cards.evaluateAll((all) => all.map((card) => {
      const { left, right, width } = card.getBoundingClientRect();
      return Math.max(0, Math.min(right, innerWidth) - Math.max(left, 0)) / width;
    }));
    const first = await seen();
    expect(first[0]).toBe(1);
    expect(first[1]).toBe(1);
    expect(first[2]).toBeGreaterThan(0.1);
    expect(first[2]).toBeLessThan(1);
    const play = await button(page, 'Jouer').boundingBox();
    expect(play!.y + play!.height).toBeLessThanOrEqual(640);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    for (const card of await cards.all()) {
      const box = await card.boundingBox();
      expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
      expect(await card.evaluate((label) => Math.min(...[...label.querySelectorAll('.g-part > span:not(.g-view, .g-tick), small')].map((text) => parseFloat(getComputedStyle(text).fontSize))))).toBeGreaterThanOrEqual(12);
    }
    // The edge of the third one is enough to choose it.
    await cards.nth(2).tap({ position: { x: 8, y: 40 } });
    await expect(radios.nth(2)).toBeChecked();
    await expect.poll(async () => (await seen())[2]).toBe(1);
    // The phone turns, then turns back: the chosen one is still there.
    for (const [width, height] of [[640, 360], [360, 640], [320, 640], [360, 640]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(async () => (await seen())[2], `${width} x ${height}`).toBe(1);
    }
    await radios.nth(2).focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(radios.nth(0)).toBeChecked();
    await expect.poll(async () => (await seen())[0]).toBe(1);
  });

  test('pinball ignores a confirmation still loading after the player moves on', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('stp-games.view', JSON.stringify({ version: 1, views: { flipper: '2d' } })));
    const { packs } = await readLists(page);
    const part = packs.find(({ id }) => id === 'flipper/vingt-mille-lieues')!;
    const firstPack = packs.find(({ id }) => id === 'flipper')!;
    const hold = part.files.find(([path]) => !firstPack.files.some(([first]) => first === path))![0];
    let release!: () => void;
    const ready = new Promise<void>(resolve => { release = resolve; });
    let asked = false;
    await page.route(new URL(hold, test.info().project.use.baseURL!).href, async route => {
      asked = true;
      await ready;
      await route.continue();
    });
    const title = page.locator('.flipper-selection-foot h2');
    const confirm = page.locator('[data-round-confirm="table"]');
    const mark = keptMark(test.info().project.use.baseURL!, part.id);
    const partReady = () => page.evaluate(async url => Boolean(await caches.match(url)), mark);
    await page.goto('./#/jeu/flipper');
    await expect(button(page, 'Jouer')).toBeEnabled();
    await settled(page);
    await button(page, 'Jouer').tap();
    const track = page.locator('.flipper-carousel .carousel__track');
    await track.press('ArrowRight');
    await expect(title).toHaveText('Vingt mille lieues sous les mers');
    const response = page.waitForResponse(res => res.url() === new URL(hold, test.info().project.use.baseURL!).href && res.ok());
    try {
      await confirm.press('Enter');
      await expect.poll(() => asked).toBe(true);
      await expect(confirm).toBeDisabled();
      await track.press('ArrowLeft');
      await expect(title).toHaveText('L’Île au trésor');
      await expect(confirm).toBeEnabled();
    } finally {
      release();
    }
    await response;
    // The old table finishes loading without starting a round or putting an error on this title.
    await expect.poll(partReady).toBe(true);
    await settled(page);
    await expect(title).toHaveText('L’Île au trésor');
    await expect(page.locator('.stage canvas')).toHaveCount(0);
    await expect(page.locator('.flipper-selection [role=alert]')).toHaveCount(0);
    await confirm.tap();
    await expect(page.locator('.stage canvas')).toBeVisible();
  });

  test('the 3D part comes early, and a 2D game does not wait for it', async ({ page }) => {
    let arrive = () => {};
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    const asked: string[] = [];
    // The name of the bundler is that of the 2D renderer too, which draws the boxes of the shelves.
    const { scene } = await readLists(page);
    expect(scene).toHaveLength(1);
    await page.route(scene[0], async (route) => {
      asked.push(route.request().url());
      await arrived;
      await route.continue();
    });
    await page.goto('./');
    await expect.poll(() => asked).toEqual(scene); // nobody has opened a game
    const driver = new Driver(page, 'phone', 'sudoku');
    await page.goto('./#/jeu/sudoku'); // the same page: only its hash changes
    await driver.start();
    await driver.quit();
    // A 3D game waits for the request that is under way, and does not make another one.
    await page.goto('./#/jeu/dames');
    await expect(page.getByText('Le jeu se charge…')).toBeVisible();
    expect(asked).toEqual(scene);
    arrive();
    await expect(button(page, 'Jouer')).toBeVisible();
  });

  test('a large game shows its size, is downloaded once asked, and can be removed', async ({ page }) => {
    // No game is large yet: its list says that this one is, and the page has the name of that list.
    await page.route((url) => url.pathname.endsWith('/stp-games/'), async (route) => {
      const response = await route.fetch();
      let body = await response.text();
      for (const [path] of readShares(/<meta name="packs" content="([^"]*)">/.exec(body)![1])!) {
        const list = await (await page.request.get(new URL(path, response.url()).href)).text();
        if (!list.includes('"id":"serpent",')) continue;
        const large = list.replace('"id":"serpent",', '"id":"serpent","large":true,');
        const name = `assets/packs-${createHash('sha256').update(large).digest('base64url').slice(0, 8)}.json`;
        body = body.replace(path, `./${name}`);
        await page.route(`**/${name}`, (asked) => asked.fulfill({ contentType: 'application/json', body: large }));
      }
      expect(body).not.toBe(await response.text());
      await route.fulfill({ response, body });
    });
    const driver = new Driver(page, 'phone', 'serpent');
    await page.goto('./#/jeu/serpent');
    await expect(button(page, /^Télécharger \(\d/)).toBeVisible();
    await expect(button(page, 'Jouer')).toHaveCount(0);
    await driver.expectNoOverflow('large game to download');
    await page.screenshot({ path: 'e2e-output/screenshots/loading-large-phone.png', fullPage: true });
    await settled(page);
    await button(page, /^Télécharger \(\d/).tap();
    await expect(button(page, 'Jouer')).toBeFocused();
    await driver.start();
    await driver.quit();

    await settled(page);
    await page.getByText('Jeux sur cet appareil').tap();
    await driver.expectNoOverflow('games on this device');
    await page.screenshot({ path: 'e2e-output/screenshots/loading-kept-phone.png', fullPage: true });
    await button(page, 'Retirer Serpent').tap();
    await expect(page.getByText('Serpent est retiré de cet appareil.')).toBeVisible();
    await page.reload();
    await expect(page.locator('a.card[href="#/jeu/serpent"]').first()).toContainText('À télécharger');
  });

  test('par-les-cornes is listed and can be removed from the device after a download', async ({ page }) => {
    const id = 'par-les-cornes';
    await page.goto(`./#/jeu/${id}`);
    await downloadGame(page, button(page, 'Jouer'));
    await page.goto('./#/');
    await expect(page.locator('.g-row[aria-busy]')).toHaveCount(0);
    const card = `a.card[href="#/jeu/${id}"]`;
    await expect(page.getByRole('region', { name: 'Nouveautés' }).locator(card)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Courses et sports' }).locator(card)).toBeAttached();
    const summary = page.getByText('Jeux sur cet appareil', { exact: true });
    const kept = page.locator('details.kept').filter({ has: summary });
    await settled(page);
    await summary.tap();
    await expect(kept).toHaveJSProperty('open', true);
    const remove = kept.getByRole('button', { name: 'Retirer Par les cornes' });
    await expect(remove).toBeVisible();
    await remove.tap();
    await expect(kept.getByRole('status')).toHaveText('Par les cornes est retiré de cet appareil. Tes notes et tes réglages restent.');
    await expect(remove).toHaveCount(0);
    await page.goto(`./#/jeu/${id}`);
    await page.reload(); // the current document still has the game module in memory
    await expect(button(page, /^Télécharger \(\d/)).toBeVisible();
  });

  test('par-les-cornes rider carousel works by swipe, keyboard and dots', async ({ page, context }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto('./#/jeu/par-les-cornes');
    const play = button(page, 'Jouer');
    await downloadGame(page, play);
    await settled(page);
    await play.tap();
    const chooser = page.locator('.cornes-selection');
    const track = chooser.locator('.carousel__track');
    const title = chooser.locator('h2');
    const dots = chooser.locator('.carousel__dots button');
    const start = chooser.locator('[data-round-confirm]');
    await expect(title).toHaveText('Sacha');
    await expect(chooser.locator('.carousel')).toHaveCount(1);
    await expect(dots).toHaveCount(5);
    for (const dot of await dots.all()) {
      const size = await dot.boundingBox();
      expect(Math.min(size!.width, size!.height)).toBeGreaterThanOrEqual(44);
    }
    const devtools = await context.newCDPSession(page);
    try {
      const box = (await track.boundingBox())!;
      const y = box.y + box.height / 2;
      await devtools.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * .8, y }] });
      for (const fraction of [.68, .55, .42, .28, .16]) {
        await devtools.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.width * fraction, y }] });
      }
      await devtools.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(title).toHaveText('Tonnerre');
    } finally {
      await devtools.detach();
    }
    await track.press('ArrowRight');
    await expect(title).toHaveText('Plume');
    await dots.last().tap();
    await expect(title).toHaveText('Tuba');
    await expect(dots.last()).toHaveAttribute('aria-current', 'true');
    await page.setViewportSize({ width: 915, height: 412 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await button(page, 'Précédent').tap();
    await expect(title).toHaveText('Banquise');
    const confirm = (await start.boundingBox())!;
    expect(confirm.y + confirm.height).toBeLessThanOrEqual(412);
    await chooser.getByRole('radio', { name: 'Vif' }).press('Space');
    await expect(chooser.getByRole('radio', { name: 'Vif' })).toBeChecked();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Leave the track between two riders while Banquise is still announced.
    await track.evaluate(async el => {
      el.style.scrollSnapType = 'none';
      el.scrollLeft += el.clientWidth / 4;
      await new Promise(requestAnimationFrame);
    });
    await expect(title).toHaveText('Banquise');
    await start.press('Enter');
    await expect(page.getByRole('img', { name: 'Banquise sur la piste' })).toBeVisible();
  });

  test('par-les-cornes still shows each rider when WebGL2 is unavailable', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        value(this: HTMLCanvasElement, kind: string, settings?: unknown) {
          return kind === 'webgl2' && this.classList.contains('cornes-stage')
            ? null
            : Reflect.apply(original, this, [kind, settings]);
        },
      });
    });
    await page.goto('./#/jeu/par-les-cornes');
    const play = button(page, 'Jouer');
    await downloadGame(page, play);
    await settled(page);
    await play.tap();
    const picture = page.locator('.cornes-picture');
    await expect(picture).toBeVisible();
    const before = decodePng(await picture.screenshot());
    const dot = button(page, 'Tuba, 5 sur 5');
    await dot.tap();
    await expect(page.getByRole('heading', { name: 'Tuba', exact: true })).toBeVisible();
    await expect(dot).toHaveAttribute('aria-current', 'true');
    await expect.poll(async () => changedPixels(before, decodePng(await picture.screenshot()))).toBeGreaterThan(100);
    await page.screenshot({ path: 'tmp/cornes/public/repli-portrait.jpg', type: 'jpeg' });
    await page.setViewportSize({ width: 915, height: 412 });
    await expect(page.locator('[data-round-confirm]')).toBeInViewport();
    await page.screenshot({ path: 'tmp/cornes/public/repli-paysage.jpg', type: 'jpeg' });
  });

  test.describe('par-les-cornes with a rider missing', () => {
    test.use({ networkErrors: true, viewport: { width: 412, height: 915 } });

    for (const scenario of ['always fails', 'fails twice', 'offline'] as const) {
      test(scenario, async ({ page, context }) => {
        test.setTimeout(150_000);
        const english = scenario === 'always fails';
        if (english) await context.addInitScript(() => Object.defineProperty(navigator, 'languages', { get: () => ['en-CA'] }));
        // Leave the device download alone. Fail only the round's request for a rider file.
        await page.addInitScript(() => {
          const fetch = window.fetch.bind(window);
          window.fetch = (url, init) => typeof url === 'string' && /rider-board-near-.*\.car$/.test(url) && init?.cache !== 'no-cache'
            ? fetch(url, { ...init, headers: { 'x-test-rider': '1' } })
            : fetch(url, init);
        });
        let attempts = 0, restored = false;
        let cutConnection!: () => void;
        const inRound = new Promise<void>((resolve) => { cutConnection = resolve; });
        await page.route(/rider-board-near-.*\.car$/, async (route) => {
          if (!route.request().headers()['x-test-rider']) return route.continue();
          attempts++;
          if (scenario === 'offline' && attempts === 1) {
            await inRound;
            await context.setOffline(true);
          }
          if (scenario === 'offline' || restored || scenario === 'fails twice' && attempts > 2) return route.continue();
          // The first visit gets no reply at all. The second gets immediate failures.
          if (scenario === 'always fails' && attempts <= 3) return;
          return route.abort('failed');
        });
        await page.goto('./#/jeu/par-les-cornes');
        const play = button(page, english ? 'Play' : 'Jouer');
        await downloadGame(page, play);
        const choose = async () => {
          await settled(page);
          await play.tap();
          await expect(page.locator('[data-round-confirm]')).toBeVisible();
        };
        await choose();
        const startedAt = Date.now();
        await page.locator('[data-round-confirm]').tap();
        cutConnection();
        const problem = page.getByRole('dialog', { name: english ? 'The riders didn’t arrive.' : 'Les personnages ne sont pas arrivés.' });
        const go = page.locator('.play-body .status');
        const racing = english ? /Go!|Slide to turn|Arrow keys to turn/ : racingFr;
        // The countdown advances with the frames drawn: a machine that draws in software needs far more than its three seconds.
        const started = () => expect(go).toHaveText(racing, { timeout: 60_000 });
        if (scenario === 'fails twice') {
          await started();
          expect(attempts).toBe(3);
          await expect(problem).toHaveCount(0);
          return;
        }
        await expect(problem).toBeVisible({ timeout: 15_000 });
        const wait = Date.now() - startedAt;
        test.info().annotations.push({ type: 'Wait for recovery choice', description: `${wait} ms` });
        expect(wait).toBeLessThan(15_000);
        expect(attempts).toBe(3);
        const again = problem.getByRole('button', { name: english ? 'Try again' : 'Réessayer' });
        const back = problem.getByRole('button', { name: english ? 'Go back' : 'Retour' });
        await expect(again).toBeFocused();
        for (const action of [again, back]) {
          const bounds = await action.boundingBox();
          expect(bounds!.height).toBeGreaterThanOrEqual(44);
          expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(915);
        }
        if (scenario === 'always fails') {
          await back.tap();
          await expect(play).toBeVisible();
          await expect(problem).toHaveCount(0);
          expect(attempts).toBe(3);
          await choose();
          await page.locator('[data-round-confirm]').tap();
          await expect(problem).toBeVisible({ timeout: 15_000 });
          expect(attempts).toBe(6);
        }
        restored = true;
        await context.setOffline(false);
        await again.tap();
        await expect(problem).toHaveCount(0);
        await started();
      });
    }
  });
});

test.describe('with files that are refused', () => {
  test.use({ serviceWorkers: 'block', networkErrors: /_virtual_cards-fr-/ });

  test('the first page says that the other games do not come, and fills its shelves when they do', async ({ page }) => {
    let refused = true;
    await page.route(/_virtual_cards-fr-/, (route) => (refused ? route.abort() : route.continue()));
    await page.goto('./');
    await expect(page.getByText('Les autres jeux ne sont pas encore arrivés.')).toBeVisible();
    await expect(page.locator('a.card').first()).toBeVisible();
    await new Driver(page, 'phone', 'catalogue').expectNoOverflow('catalogue without the other games');
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-others-missed-phone.png' });
    await settled(page);
    await button(page, 'Réessayer').tap();
    await expect(page.getByText('Les autres jeux n’arrivent toujours pas.')).toBeVisible();
    refused = false;
    await settled(page);
    await button(page, 'Réessayer').tap();
    await expect(page.getByRole('status').filter({ hasText: 'Tous les jeux sont là' })).toBeAttached();
    await expect(button(page, 'Réessayer')).toHaveCount(0);
    await expect(page.locator('.g-row[aria-busy]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Nouveautés', exact: true })).toBeFocused();
  });
});

test.describe('with a first page whose own files are cut', () => {
  test.use({ serviceWorkers: 'block', networkErrors: /\/assets\// });

  // A page of its own: it loads itself again, which the page of the fixtures never lets pass. The documents are counted here instead.
  const open = async (context: BrowserContext, cut: RegExp, state: { isCut: boolean }, address = './') => {
    const page = await context.newPage();
    const seen = { page, documents: 0 };
    page.on('domcontentloaded', () => seen.documents++);
    await page.route(cut, (route) => (state.isCut ? route.abort() : route.continue()));
    await page.goto(address);
    return seen;
  };

  for (const file of ['index-[^/]*\\.css', 'page-[^/]*\\.css', 'index-[^/]*\\.js', 'i18n', 'main', '_virtual_language-fr']) {
    test(`the page comes by itself once ${file} is back`, async ({ context }) => {
      const state = { isCut: true };
      const seen = await open(context, new RegExp(`/assets/${file}`), state);
      state.isCut = false;
      await expect(seen.page.locator('a.card').first()).toBeVisible();
      await expect(seen.page.locator('body')).toHaveCSS('margin', '0px'); // with its style
      await expect.poll(() => seen.page.evaluate(() => [...document.styleSheets].map((sheet) => {
        try {
          return sheet.cssRules.length > 0;
        } catch {
          return false; // the one that has not come
        }
      }))).toEqual([true, true]);
      await expect(seen.page.locator('#notice')).toHaveCount(0);
      expect(seen.documents, 'one more document, or none when a style alone was missing').toBeLessThanOrEqual(2);
    });
  }

  test('the page says that it does not come, after a few tries, and one touch opens it once the network is back', async ({ context }) => {
    const state = { isCut: true };
    const seen = await open(context, /\/assets\/(?!first-load)/, state, './#/jeu/dames');
    const again = seen.page.getByRole('link', { name: 'Réessayer' });
    await expect(again).toBeVisible({ timeout: 20_000 });
    await expect(seen.page.getByText('La page a du mal à s’ouvrir.')).toBeVisible();
    await expect(seen.page.getByText('Try again')).toHaveCount(0);
    await expect(seen.page.getByText('The page has trouble opening.')).toHaveCount(0);
    expect((await again.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await seen.page.screenshot({ path: 'e2e-output/screenshots/no-page-phone.png' });
    expect(seen.documents, 'never loaded again while its files do not come').toBe(1);
    state.isCut = false;
    await again.tap();
    await expect(seen.page.getByRole('heading', { name: 'Grand damier', level: 1 })).toBeVisible();
    await expect(seen.page).toHaveURL(/#\/jeu\/dames$/);
    expect(seen.documents).toBe(2);
  });

  test('a style that never answers gives the notice after 20 s, never a page without its style', async ({ context }) => {
    const page = await context.newPage();
    await page.clock.install();
    await page.route(/\/assets\/[^/]*\.css/, () => {}); // no answer and no end
    await page.goto('./', { waitUntil: 'commit' });
    await expect(page.locator('#notice set')).toHaveCount(0); // the small script is at work
    await page.clock.fastForward(20_000);
    await expect(page.getByRole('link', { name: 'Réessayer' })).toBeVisible();
    await expect(page.locator('a.card')).toHaveCount(0);
    await page.close();
  });

  test('a fault of the page itself gives the notice at once, and the page is not loaded again by itself', async ({ browser }) => {
    const context = await browser.newContext(); // the one of the fixtures wants an empty console. Playwright gives this one the options of the config too: baseURL, fr-FR, the phone
    await context.addInitScript(() => {
      const create = Document.prototype.createElementNS;
      Document.prototype.createElementNS = function (this: Document, ...what: [string, string]) {
        if (what[1] === 'main') throw new Error('a fault while the page is drawn');
        return create.apply(this, what);
      } as typeof create;
    });
    const seen = await open(context, /nothing is cut/, { isCut: false });
    await expect(seen.page.getByRole('link', { name: 'Réessayer' })).toBeVisible();
    await expect(seen.page.locator('a.card')).toHaveCount(0);
    await seen.page.waitForTimeout(1500); // the first new try comes after 0.5 s
    expect(seen.documents).toBe(1);
    await context.close();
  });

  test('without any script nor style, the notice of index.html comes by itself, and one touch of its link opens the page, from the address of a game too', async ({ context }) => {
    const state = { isCut: true };
    const seen = await open(context, /\/assets\//, state, './#/jeu/dames');
    const { page } = seen;
    const again = page.getByRole('link', { name: /^(Réessayer|Try again)$/ }); // the language of the browser itself, which a test cannot choose
    const at = (seconds: number) => page.locator('#notice').evaluate((notice: SVGSVGElement, time) => notice.setCurrentTime(time), seconds);
    await at(9);
    await expect(again).toBeHidden();
    await at(10.5);
    await expect(again).toBeVisible();
    await page.screenshot({ path: 'e2e-output/screenshots/no-page-no-script-phone.png' });
    state.isCut = false;
    await again.tap();
    await expect(page.locator('a.card').first()).toBeVisible(); // the first page: without a script, a link cannot know the game
    expect(seen.documents).toBe(2);
  });
});

test.describe('without a connection', () => {
  test.use({ networkErrors: true });

  test('Étoile starts again after closing the kart game and reloading offline', async ({ page, context }) => {
    const play = button(page, 'Jouer');
    const race = async () => {
      await expect(play).toBeEnabled();
      await settled(page);
      await play.tap();
      await button(page, 'Choisir').tap();
      await expect(page.locator('[data-step="driver"]')).toBeVisible();
      await button(page, 'Choisir').tap();
      await expect(page.locator('[data-step="race"] .carousel__item')).toHaveCount(5);
      await button(page, 'Précédent').tap();
      await expect(page.locator('.kart-selection-info h2')).toHaveText('L’Étoile');
      const credit = page.locator('.kart-selection-info small');
      await expect(credit).toContainText('OpenStreetMap');
      await expect(credit).toBeInViewport();
      await button(page, 'Classique').tap();
      await expect(page.locator('main.play .stage canvas')).toBeVisible();
    };
    await page.goto('./');
    await keepSmallGames(page);
    await page.goto('./#/jeu/degringolade');
    await expect(play).toBeEnabled();
    await expect(button(page, /^(Télécharger|Reprendre) \(\d/)).toHaveCount(0);
    const extra = ['arc', 'facades', 'sol', 'rues0', 'rues1', 'fond0', 'fond1'].map(name =>
      keptMark(test.info().project.use.baseURL!, 'degringolade/paris-etoile-' + name));
    await expect(page.evaluate(async urls =>
      (await Promise.all(urls.map(url => caches.match(url)))).some(Boolean), extra)).resolves.toBe(false);
    await race();
    const sections = ['', '-0', '-1', '-sites'].map(suffix =>
      keptMark(test.info().project.use.baseURL!, 'degringolade/paris-etoile' + suffix));
    await expect.poll(() => page.evaluate(async urls =>
      (await Promise.all(urls.map(url => caches.match(url)))).every(Boolean), [...sections, ...extra])).toBe(true);
    await context.setOffline(true);
    await page.goto('./#/');
    await page.reload();
    await takenByWorker(page);
    await page.goto('./#/jeu/degringolade');
    await race();
  });

  test('par-les-cornes keeps its rider chooser and race offline after downloading', async ({ page, context }) => {
    test.setTimeout(150_000);
    await page.goto('./#/jeu/par-les-cornes');
    const play = button(page, 'Jouer');
    await downloadGame(page, play);
    await takenByWorker(page);
    await context.setOffline(true);
    await page.reload();
    await expect(play).toBeVisible();
    await settled(page);
    await play.tap();
    await expect(page.locator('.cornes-stage')).toBeVisible();
    await expect(page.locator('.cornes-rider-line h2')).toHaveText('Sacha');
    await page.locator('[data-round-confirm]').tap();
    // Its countdown advances with the frames drawn: see `started` above.
    await expect(page.locator('.play-body .status')).toHaveText(racingFr, { timeout: 60_000 });
  });

  test('the small games work after one visit, from the page that is open and after a reload', async ({ page, context }) => {
    const shelves = new Set<string>();
    page.on('request', (request) => {
      if (request.url().includes('_virtual_shelf-')) shelves.add(request.url());
    });
    await page.goto('./');
    // A box that a game has drawn is kept once it was near the screen: the player looks at the first shelf. The others wait for a game opened with a connection.
    await expect(page.locator('.cover canvas.cover-drawn').first()).toBeAttached();
    await keepSmallGames(page);
    expect(shelves.size).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(async (files) => (await Promise.all(files.map((file) => caches.match(file)))).every(Boolean), [...shelves])).toBe(true);
    const asked = (await Promise.all([...shelves].map(async (file) => (await page.request.get(file)).text()))).join();
    const drawn = await page.locator('.cover canvas').evaluateAll((all) => all.map((canvas) => canvas.closest('a')!.getAttribute('href')!));
    const unseen = drawn.filter((href) => !new RegExp(`\\W${href.split('/').pop()}\\W`).test(asked)); // on a shelf that nobody has asked for
    await context.setOffline(true);
    const driver = new Driver(page, 'phone', 'serpent');
    await page.goto('./#/jeu/serpent');
    await driver.start();
    await driver.quit();
    await page.reload();
    // The painted pictures are all there, those of the other light too, and all the boxes of the shelves already seen.
    for (const cover of await page.locator('.cover').all()) {
      if (unseen.includes(await cover.evaluate((element) => element.closest('a')!.getAttribute('href')!))) continue;
      await cover.scrollIntoViewIfNeeded();
      await expect(cover.locator('.cover-drawn')).toBeVisible();
    }
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const address = () => page.locator('.g-hero').evaluate((element) => /url\("([^"]+)"\)/.exec(getComputedStyle(element).backgroundImage)?.[1] ?? '');
      await expect.poll(address).toMatch(new RegExp(`/hero-[^/]*${colorScheme}-[\\w-]{8}\\.webp$`));
      expect(await page.evaluate(async (url) => (await fetch(url)).ok, await address())).toBe(true);
    }
    await page.goto('./#/jeu/reversi');
    await driver.start();
  });

  // The page tells its own language only the files of its story, and the worker keeps those of both.
  test('the escape games open in the other language, chosen without a connection after a visit in the first one', async ({ context }) => {
    // Its own page: the choice of a language loads it again, once, and the page of the test must never do that by itself.
    const page = await context.newPage();
    await page.goto('./#/jeu/bac-endormi');
    await expect(button(page, 'Jouer')).toBeEnabled();
    const lists = { fr: (await readLists(page)).packs, en: (await readLists(page, 'en')).packs };
    await takenByWorker(page);
    await page.goto('./');
    await keepSmallGames(page);
    await context.setOffline(true);
    await page.goto('./#/parents');
    await settled(page);
    await page.getByRole('radio', { name: 'English', exact: true }).tap();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const rounds = { 'bac-endormi': 'Run to the landing stage', 'gare-en-retard': 'Run to the platform' };
    for (const [id, first] of Object.entries(rounds)) {
      await page.goto(`./#/jeu/${id}`);
      await expect(button(page, 'Play')).toBeEnabled();
      await settled(page);
      await button(page, 'Play').tap();
      await page.locator('.n-panel').getByRole('button', { name: first }).tap();
      await expect(page.locator('.n-place').first()).toBeVisible();
      await page.goto('./#/');
      await expect(page.locator('a.card').first()).toBeVisible();
    }

    // This device has lost the story in English: the page says so in English, and leaves a way to try again and a way back.
    const filesOf = (packs: Share['packs']) => packs.find(({ id }) => id === 'gare-en-retard')!.files.map(([path]) => path);
    const french = filesOf(lists.fr);
    const story = filesOf(lists.en).filter((path) => !french.includes(path)).map((path) => new URL(path, page.url()).href);
    expect(story.length).toBeGreaterThan(0);
    await page.evaluate(async (urls) => {
      for (const name of await caches.keys()) for (const url of urls) await (await caches.open(name)).delete(url, { ignoreVary: true });
    }, story);
    await page.goto('./#/jeu/gare-en-retard');
    await page.reload();
    await expect(page.getByRole('alert')).toHaveText('No connection, and this game is not on this device yet. Connect again, or choose another game.');
    await settled(page);
    await button(page, 'Try again').tap();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.screenshot({ path: 'e2e-output/screenshots/loading-other-language-phone.png', fullPage: true });
    await expect(page.getByRole('link', { name: 'All games', exact: true })).toHaveAttribute('href', '#/');
    // It comes by itself with the connection, and the round begun before is still there.
    await context.setOffline(false);
    await expect(button(page, 'Resume')).toBeEnabled();
    // Once is enough.
    await context.setOffline(true);
    await page.reload();
    await expect(button(page, 'Resume')).toBeEnabled();
    await page.close();
  });

  test('the shared part chooser explains missing parts offline and downloads the selection on reconnect', async ({ page, context }) => {
    await page.addInitScript(() => localStorage.setItem('stp-games.age', JSON.stringify({ version: 1, band: '3-6' })));
    const missing = page.locator('.g-parts label', { hasText: 'La glisse libre' });
    const first = page.locator('.g-parts label', { hasText: 'La descente' });
    const play = button(page, 'Jouer');
    await page.goto('./');
    await keepSmallGames(page);
    await page.goto('./#/jeu/poudre-d-escampette');
    await expect(play).toBeEnabled();
    await context.setOffline(true);
    await page.reload();
    await expect(missing).toContainText('Connexion nécessaire');
    await settled(page);
    await missing.tap();
    await expect(page.getByText('ce choix n’est pas encore sur cet appareil')).toBeVisible();
    await expect(play).toBeDisabled();
    await first.tap();
    await expect(play).toBeEnabled();
    await missing.tap();
    await expect(play).toBeDisabled();
    await context.setOffline(false);
    await expect(play).toBeEnabled();
    await context.setOffline(true);
    await page.reload();
    await expect(missing).toContainText('À découvrir');
    await settled(page);
    await missing.tap();
    await expect(play).toBeEnabled();
    await new Driver(page, 'phone', 'poudre-d-escampette').start();
  });

  test('the pinball chooser keeps a confirmed table available offline and can retry a missing one', async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const next = page.getByRole('button', { name: /^Vingt mille lieues sous les mers, 2 sur \d+$/ });
    const first = page.getByRole('button', { name: /^L’Île au trésor, 1 sur \d+$/ });
    const preview = page.locator('.flipper-preview');
    const confirm = page.locator('[data-round-confirm="table"]');
    const title = page.locator('.flipper-selection-foot h2');
    await page.goto('./#/jeu/flipper');
    await expect(button(page, 'Jouer')).toBeEnabled();
    await takenByWorker(page);
    await page.goto('./');
    await keepSmallGames(page);
    await context.setOffline(true);
    await page.goto('./#/jeu/flipper');
    await settled(page);
    await button(page, 'Jouer').tap();
    await expect(title).toHaveText('L’Île au trésor');
    await settled(page);
    await next.tap();
    await expect(title).toHaveText('Vingt mille lieues sous les mers');
    await confirm.press('Enter');
    await expect(page.getByRole('alert')).toContainText('Cette table n’est pas prête');
    await expect(confirm).toBeFocused();
    await expect(page.locator('.stage canvas')).toHaveCount(0);
    await first.tap();
    await expect(title).toHaveText('L’Île au trésor');
    await confirm.tap();
    await expect(page.locator('.g-capsule')).toContainText('Le coffre du marin');
    await new Driver(page, 'phone', 'flipper').leaveRound();
    await page.reload();
    await expect(title).toHaveText('L’Île au trésor');
    await settled(page);
    await next.tap();
    await expect(title).toHaveText('Vingt mille lieues sous les mers');
    const missing = decodePng(await preview.screenshot());
    const unavailable = page.getByRole('alert').filter({ hasText: 'Cette table n’est pas prête' });
    await confirm.press('Enter');
    await expect(unavailable).toBeVisible();
    await context.setOffline(false);
    await expect(unavailable).toHaveCount(0);
    await expect.poll(async () => {
      const change = changedPixels(missing, decodePng(await preview.screenshot()));
      return Number.isFinite(change) ? change / (missing.width * missing.height) : 0;
    }).toBeGreaterThan(0.08);
    await expect(title).toHaveText('Vingt mille lieues sous les mers');
    await confirm.tap();
    await expect(page.locator('.g-capsule')).toContainText('Le monstre des mers');
    await context.setOffline(true);
    await page.reload();
    await expect(title).toHaveText('Vingt mille lieues sous les mers');
    await new Driver(page, 'phone', 'flipper').start();
    await expect(page.locator('.g-capsule')).toContainText('Le monstre des mers');
  });

  test.describe('nor a worker', () => {
    test.use({ serviceWorkers: 'block' });
    test('a game that is not on the device says so, then opens when the connection is back', async ({ page, context }) => {
      await page.goto('./');
      await expect(page.locator('a.card').first()).toBeVisible();
      await context.setOffline(true);
      await page.goto('./#/jeu/reversi');
      await expect(page.getByRole('alert')).toContainText('ce jeu n’est pas encore sur cet appareil');
      await page.screenshot({ path: 'e2e-output/screenshots/loading-offline-phone.png', fullPage: true });
      await context.setOffline(false);
      await expect(button(page, 'Jouer')).toBeVisible();
    });
  });
});
