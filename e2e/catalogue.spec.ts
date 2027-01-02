// The catalogue itself: pictures, pins, order, search, sort and what stays on the device.
import { existsSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { GameLook } from '../src/core/look';
import { placeOf } from '../src/shell/look';
import { ids } from './catalogue';
import { downloadGame, Driver, settled } from './driver';
import { expect, test } from './fixtures';
import { decodePng, drawnShare } from './pixels';
import { titlesOf } from './titles';

/** The painted picture that the place of a game shows, in the light of the evening. */
const expectPainted = (page: Page, variable: '--g-picture' | '--g-shade', name: string) =>
  expect.poll(() => page.locator('.g-place').evaluate((element, key) => getComputedStyle(element).getPropertyValue(key), variable))
    .toMatch(new RegExp(`/${name}-[^/]*dark-[\\w-]{8}\\.webp"\\)$`));

/**
 * Waits for every box of the shelves. The page comes with a part of them, and nothing says that it is busy before the shelves are drawn. Once they are,
 * the build has given each shelf all its places, those of the boxes still to come too: none of them may be empty. To call before counting boxes.
 */
const allBoxes = async (page: Page) => {
  const places = page.locator('.shelf .g-row > li');
  await expect(places.first()).toBeAttached();
  await expect(places.filter({ hasNot: page.locator('a.card') })).toHaveCount(0);
};

const titles = (page: Page) => page.locator('a.card h3');
const pinned = (page: Page) => page.getByRole('region', { name: 'Épinglés', exact: true }).locator('a.card h3');
/** One button only: on the page of a game, or in the search, where each game has one box. */
const pin = (page: Page, title: string) => page.getByRole('button', { name: `Épingler ${title}`, exact: true });

test('the two ski games sit together for ages 7–10 and only the intended ski is recommended for the other ages', async ({ page }) => {
  await page.goto('./');
  await allBoxes(page);
  const oldSki = 'a.card[href="#/jeu/poudre-d-escampette"]';
  const newSki = 'a.card[href="#/jeu/par-les-cornes"]';
  await expect(page.locator(oldSki).first()).toBeAttached();
  await expect(page.locator(newSki).first()).toBeAttached();
  await settled(page);
  const age = page.locator('.g-age');
  await age.getByRole('radio', { name: /^7-10/ }).press('Space');
  const pair = page.getByRole('region', { name: 'De 7 à 10 ans', exact: true }).locator('a.card');
  await expect(pair.nth(0)).toHaveAttribute('href', '#/jeu/poudre-d-escampette');
  await expect(pair.nth(0)).toContainText('Ski et boule de neige');
  await expect(pair.nth(1)).toHaveAttribute('href', '#/jeu/par-les-cornes');
  await expect(pair.nth(1)).toContainText('Course à cinq');
  await pair.nth(1).press('Enter');
  const play = page.getByRole('button', { name: 'Jouer', exact: true });
  await downloadGame(page, play);
  await play.press('Enter');
  await expect(page.getByRole('radio', { name: 'Tranquille', exact: true })).toBeChecked();
  await page.goto('./#/');
  await allBoxes(page);
  await age.getByRole('radio', { name: /^3-6/ }).press('Space');
  await expect(page.locator(oldSki).first()).toBeAttached();
  await expect(page.locator(newSki)).toHaveCount(0);
  await age.getByRole('radio', { name: /^Ados/ }).press('Space');
  await expect(page.locator(newSki).first()).toBeAttached();
  await expect(page.locator(oldSki)).toHaveCount(0);
  await age.getByRole('radio', { name: /^15\+/ }).press('Space');
  await expect(page.locator(newSki).first()).toBeAttached();
  await expect(page.locator(oldSki)).toHaveCount(0);
  await page.goto('./#/recherche');
  await expect(page.locator(oldSki)).toBeAttached();
  await expect(page.locator(newSki)).toBeAttached();
});

test.describe('the bar of a round on a phone of 360 px', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  // One game with a score, and one with two players, whose tokens stand on both sides of the name.
  for (const { id, lines } of [{ id: 'serpent', lines: 1 }, { id: 'reversi', lines: 2 }]) {
    test(`shows the whole name of any game, in French and in English, as in ${id}`, async ({ page }) => {
      const names = [...new Set((await Promise.all(ids.map(titlesOf))).flatMap(({ fr, en }) => [fr, en]))];
      expect(names).toEqual(expect.arrayContaining(['Le remorqueur des comètes', 'The Comet Tug', 'Jardin des nombres', 'Minesweeper']));
      await page.goto(`./#/jeu/${id}`);
      await new Driver(page, 'phone', id).start();
      await page.evaluate(() => document.fonts.ready);
      // Written and measured at once: the game has no time to write its own score again.
      const wrong = await page.evaluate(({ names, lines }) => {
        const capsule = document.querySelector<HTMLElement>('.play-bar .g-capsule')!;
        const name = capsule.querySelector<HTMLElement>('.g-capsule-name')!;
        const score = capsule.querySelector('.score');
        const before = { name: name.textContent, letters: name.style.getPropertyValue('--g-letters'), score: score?.lastChild?.textContent };
        const place = document.querySelector('.stage')!.getBoundingClientRect().top;
        const [left, right] = [...document.querySelectorAll('.play-bar > button.g-round')].map((button) => button.getBoundingClientRect());
        if (score) score.lastChild!.textContent = '9999999';
        const wrong: string[] = [];
        for (const text of names) {
          name.textContent = text;
          name.style.setProperty('--g-letters', String(text.length));
          const say = (what: string) => wrong.push(`${text}: ${what}`);
          const box = capsule.getBoundingClientRect();
          if (box.left < left.right || box.right > right.left) say('the capsule is over a button');
          for (const element of [name, ...(score ? [score.lastChild!] : [])]) {
            const range = document.createRange();
            range.selectNodeContents(element);
            const rows = [...range.getClientRects()];
            if (rows.length < 1 || rows.length > (element === name ? lines : 1)) say(`${rows.length} lines`);
            for (const row of rows) if (row.left < box.left || row.right > box.right || row.top < box.top || row.bottom > box.bottom) say(`${element.textContent} is cut`);
          }
          for (const element of [name, capsule]) if (element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 0) say('wider than its place');
          if (parseFloat(getComputedStyle(name).fontSize) < 12) say('under 12 px');
          if (document.querySelector('.stage')!.getBoundingClientRect().top !== place) say('the board has moved');
        }
        name.textContent = before.name;
        name.style.setProperty('--g-letters', before.letters);
        if (score) score.lastChild!.textContent = before.score!;
        return wrong;
      }, { names, lines });
      expect(wrong).toEqual([]);
    });
  }
});

test.describe('catalogue on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  test('shows the first game without scrolling, and its pictures on demand', async ({ page }) => {
    await page.goto('./');
    const first = page.locator('a.card').first();
    await expect(first).toBeInViewport({ ratio: 1 });
    const before = await first.boundingBox();
    const covers = page.locator('.cover :is(img, canvas)');
    await expect(covers.first()).toBeVisible();
    await allBoxes(page);
    for (const cover of await covers.all()) {
      await cover.scrollIntoViewIfNeeded();
      await expect(cover).toHaveClass(/cover-drawn/);
      await expect.poll(async () => drawnShare(decodePng(await cover.screenshot({ animations: 'disabled' })))).toBeGreaterThan(0.02);
    }
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      for (const row of document.querySelectorAll('.g-row')) row.scrollLeft = 0;
    });
    expect(await first.boundingBox(), 'the pictures moved the page').toEqual(before);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-phone-light.png', fullPage: true });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-phone-dark.png' });

    // Whatever the first game is, its card opens its page, in its own place.
    const title = await first.locator('h3').innerText();
    const address = (await first.getAttribute('href'))!;
    await first.tap();
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    expect(new URL(page.url()).hash).toBe(address);
    const { look } = await import(`../src/games/${address.replace('#/jeu/', '')}/look.ts`) as { look: GameLook };
    await expectPainted(page, '--g-picture', `place-${placeOf({ look })}`);
    await settled(page);
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();

    // A game with three levels, from its own card: the three characters stand in its place, with their shadows.
    await new Driver(page, 'phone', 'aligne-4').openPage();
    await expectPainted(page, '--g-picture', 'place-table');
    await expectPainted(page, '--g-shade', 'shade-table-pawns');
    await expect.poll(() => page.locator('.g-level img').evaluateAll((images) => images.map((image) => (image as HTMLImageElement).naturalWidth > 0))).toEqual([true, true, true]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'e2e-output/screenshots/game-page-phone-dark.png' });
  });

  test('long titles keep the first shelf in place and its first game in view', async ({ page }) => {
    await page.goto('./');
    await allBoxes(page);
    await page.evaluate(() => document.fonts.ready);
    const shelf = page.locator('.shelf .g-niche').first();
    const first = shelf.locator('a.card').first();
    const before = await shelf.boundingBox();
    const title = first.locator('.g-box-title');
    for (const name of ['Un titre qui pourrait prendre beaucoup plus de deux lignes sur sa boîte', 'Labyrinthe'.repeat(12)]) {
      await title.evaluate((label, name) => {
        label.textContent = name;
        label.style.setProperty('--g-letters', String(name.length));
      }, name);
      await expect(first).toHaveAccessibleName(name);
      await expect(first).toBeInViewport({ ratio: 1 });
      expect(await shelf.boundingBox()).toEqual(before);
    }
  });

  test('puts the games of an age first in one touch, takes off only what is not for it, and comes back to all of them in one touch', async ({ page }) => {
    // By its source, not by what the page shows: a row that is lost must fail here.
    test.skip(!existsSync('src/shell/catalogue/AgeChoice.tsx'), 'this version has no ages');
    await page.goto('./');
    const age = (name: string) => page.getByRole('radio', { name, exact: true });
    const cards = page.locator('a.card');
    const shelf = page.getByRole('region', { name: 'De 3 à 6 ans', exact: true });
    await allBoxes(page);
    const all = await cards.count();
    const olderGames = page.locator('a.card[href="#/jeu/flipper"], a.card[href="#/jeu/par-les-cornes"]');
    const newShelf = page.getByRole('region', { name: 'Nouveautés', exact: true });
    const latest = newShelf.locator('a.card');
    const newCount = await latest.count();
    const off = await olderGames.count();
    const refilled = await newShelf.locator('a.card[href="#/jeu/flipper"], a.card[href="#/jeu/par-les-cornes"]').count();
    expect(off).toBeGreaterThan(0);
    for (const box of await page.locator('.g-age .g-choice').all()) expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await age('3-6, de 3 à 6 ans').tap();
    const fit = await shelf.locator('a.card').count();
    expect(fit).toBeGreaterThan(5);
    await expect(page.getByRole('region').first()).toHaveAccessibleName('De 3 à 6 ans');
    await expect(latest).toHaveCount(newCount);
    await expect(cards).toHaveCount(all + fit - off + refilled);
    await expect(olderGames).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: `De 3 à 6 ans : ${fit} jeux.` })).toHaveCount(1);
    const firstAgeBadge = shelf.locator('a.card').first().locator('.g-badge:not(.g-new)').first();
    await expect(firstAgeBadge).toHaveText(/^3(?:\+|-(?:6|10|14))$/);
    await new Driver(page, 'phone', 'catalogue').expectNoOverflow('catalogue with an age');
    // One entry holds it, and nothing else on the device. It is still there after a game.
    const holding = await page.evaluate(() => [localStorage, sessionStorage].flatMap((store) => Object.entries(store)).filter(([key, value]) => /age$/.test(key) || /3-6|"(age|band)"/.test(String(value))));
    expect(holding).toEqual([['stp-games.age', '{"version":1,"band":"3-6"}']]);
    await shelf.locator('a.card').first().tap();
    await expect(page.locator('.g-about-game .tag').first()).toHaveText(/^De 3 à |^À partir de 3 ans/);
    await settled(page);
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();
    await expect(age('3-6, de 3 à 6 ans')).toBeChecked();
    await settled(page);
    // The search finds every game, whatever the age.
    await page.getByRole('link', { name: 'Rechercher' }).tap();
    await page.getByRole('searchbox').fill('échecs');
    await expect(page.locator('.g-grid a.card[href="#/jeu/echecs"]')).toBeVisible();
    await settled(page);
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();
    await settled(page);
    await age('Tous, tous les âges').tap();
    await expect(shelf).toHaveCount(0);
    await expect(cards).toHaveCount(all);
  });

  test('shows the latest games first, with a mark until their first round', async ({ page }) => {
    await page.goto('./');
    const row = page.getByRole('region').first();
    await expect(row.getByRole('heading', { level: 2 })).toHaveText('Nouveautés');
    const cards = row.locator('a.card');
    await allBoxes(page);
    expect(await cards.count()).toBeGreaterThan(5);
    const [marks, count] = [row.locator('.g-new'), await cards.count()];
    await expect(marks).toHaveCount(count);
    await expect(cards.first()).toHaveAccessibleDescription(/^Nouveau\. /);
    await new Driver(page, 'phone', 'catalogue').expectNoOverflow('catalogue with the new games');
    // Played once: its mark goes, on this shelf and on its own.
    const address = (await cards.first().getAttribute('href'))!;
    await page.evaluate((id) => localStorage.setItem('stp-games.catalogue', JSON.stringify({ version: 1, pinned: [], sort: 'name', played: { [id]: 1 } })), address.replace('#/jeu/', ''));
    await page.reload();
    await expect(marks).toHaveCount(count - 1);
    await expect(page.locator(`a.card[href="${address}"] .g-new`)).toHaveCount(0);
    await expect(cards.first()).toHaveAttribute('href', address);
    // The search marks the same games.
    await page.getByRole('link', { name: 'Rechercher' }).tap();
    await expect(page.locator('.g-grid .g-new')).toHaveCount(count - 1);
    await expect(page.locator(`.g-grid a.card[href="${address}"]`)).toBeVisible();
    await expect(page.locator(`.g-grid a.card[href="${address}"] .g-new`)).toHaveCount(0);
  });

  test('an old racing game link opens the kart game and its public circuits', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('stp-games.catalogue', JSON.stringify({ version: 1, pinned: ['course'], played: { course: 1 } }));
      localStorage.setItem('stp-games.saved', JSON.stringify({
        version: 1,
        games: { course: { round: { position: 'old race', options: { vue: '3d' }, at: 1 } } },
      }));
    });
    await page.goto('./#/jeu/course');
    await expect(page.getByRole('heading', { name: 'Gomme brûlée' })).toBeVisible();
    const looks = page.getByRole('group', { name: 'Décor de Paris' });
    await expect(page.getByRole('button', { name: /^(Télécharger|Reprendre) \(\d/ })).toBeVisible();
    await downloadGame(page, page.getByRole('button', { name: 'Jouer', exact: true }));
    await expect(looks.getByRole('radio')).toHaveCount(3);
    const driver = new Driver(page, 'phone', 'degringolade');
    await driver.choose('1900');
    await expect(looks.getByText('Sens inverse et chrono à part.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Jouer', exact: true })).toBeEnabled();
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Jouer').tap();
    await button('Choisir').tap();
    await expect(page.locator('[data-step="driver"]')).toBeVisible();
    await button('Choisir').tap();
    const courses = page.locator('[data-step="race"] .carousel__item');
    await expect(courses).toHaveCount(5);
    for (const [index, label] of ['Paris', 'La plage', 'La jungle', 'Le col au couchant'].entries()) {
      await expect(courses.nth(index)).toHaveAttribute('aria-label', new RegExp(label));
    }
    await expect(courses.nth(4)).toHaveAttribute('aria-label', /L’Étoile/);
    await expect(page.locator('.kart-selection-info')).toContainText('1900');
    await button('Suivant').tap();
    await expect(page.locator('.kart-selection-info h2')).toHaveText('La plage');
  });

  test('pins by touch, on a card and on the page of a game, then erases', async ({ page }) => {
    await page.goto('./');
    // On a shelf below: the shelf of the pins comes above it, and nothing moves under the finger.
    const button = page.getByRole('region', { name: 'Adresse', exact: true }).getByRole('button', { name: 'Épingler Serpent' });
    await button.scrollIntoViewIfNeeded();
    const before = (await button.boundingBox())!;
    expect(Math.min(before.width, before.height)).toBeGreaterThanOrEqual(44);
    await button.tap();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(pinned(page).first()).toHaveText('Serpent');
    expect(Math.abs((await button.boundingBox())!.y - before.y)).toBeLessThan(2);
    // A near miss does nothing: neither the pin nor the game.
    await page.touchscreen.tap(before.x - 3, before.y + before.height + 3);
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(page.url()).hash).toBe('');
    await page.goto('./#/jeu/briques');
    await expect(page.getByRole('button', { name: 'Jouer', exact: true })).toBeVisible(); // the title is there before the game
    await settled(page);
    await pin(page, 'Briques du jardin').tap();
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();
    await expect(pinned(page).nth(1)).toHaveText('Briques du jardin');
    await settled(page);

    await page.getByRole('button', { name: 'Changer l’ordre' }).tap();
    await page.getByRole('button', { name: 'Monter Briques du jardin' }).tap();
    await page.getByRole('button', { name: 'Terminé' }).tap();
    await expect(pinned(page).first()).toHaveText('Briques du jardin');
    await page.reload();
    await expect(pinned(page).first()).toHaveText('Briques du jardin');

    await page.getByText('Tes choix restent sur cet appareil').tap();
    await page.getByRole('button', { name: 'Effacer mes choix' }).tap();
    await expect(page.locator('.pin[aria-pressed="true"]')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });
});

test.describe('without a worker', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });

  for (const [width, height] of [[360, 640], [568, 320], [740, 360]]) {
    test(`the bar of a game stays in its place and answers while the game opens, ${width} x ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      let come = () => {};
      const held = new Promise<void>((resolve) => { come = resolve; });
      await page.route(/\/briques-[\w-]+\.js$/, async (route) => {
        await held;
        await route.continue();
      });
      const places = () => page.locator('.g-bar > :is(a, button)').evaluateAll((all) => all.map((one) => {
        const { left, top } = one.getBoundingClientRect();
        return [Math.round(left), Math.round(top)];
      }));
      await page.goto('./#/jeu/briques');
      await expect(page.locator('.loading')).toBeVisible();
      await settled(page);
      const before = await places();
      expect(before, 'the link, the sound and the pin').toHaveLength(3);
      // Two presses in the very moment when the game opens, whatever the speed of the machine: the new button of the rules refuses its own, so the guard is there, and the pin answers.
      await page.evaluate(() => {
        const press = (button: Element) => {
          for (const type of ['pointerdown', 'pointerup', 'click']) button.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, detail: 1, pointerId: 9 }));
        };
        new MutationObserver((_, observer) => {
          const rules = document.querySelector('.g-start form .g-bar > button:last-child');
          if (!rules) return;
          observer.disconnect();
          press(rules);
          press(document.querySelector('.g-bar > .pin-wide')!);
        }).observe(document, { childList: true, subtree: true });
      });
      come();
      await expect(page.getByRole('button', { name: 'Jouer', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 }), 'the rules stay shut').toHaveText('Briques du jardin');
      await expect(page.getByRole('button', { name: 'Comment jouer', exact: true })).toBeVisible();
      await expect(pin(page, 'Briques du jardin')).toHaveAttribute('aria-pressed', 'true');
      expect((await places()).slice(0, 3)).toEqual(before);
    });
  }

  test('a game without a painted box shows the one that it draws itself', async ({ page }) => {
    // Every game has a box today: this one loses its own, and brings a drawing.
    const print = { view: { width: 100, height: 100 }, area: { x: 0, y: 0, size: 100 }, colors: [['204060ff', '204060ff'], ['ffd040ff', 'ffd040ff']], marks: [['c', 0], ['o', 50, 50, 30, 1]] };
    const box = { room: [0x406080, 0x203040, 0, 0.2, 2.2, 5.3, 0, 0.7, 0], shapes: [['b', 1.6, 1.6, 0.6, 0.1]], parts: [[0, 0x204060, 0.4, 0, -1, 0, 0.8, 0]], prints: [print] };
    await page.route(/\/assets\/_virtual_pictures-[\w-]+\.js$/, (route) => route.fulfill({ contentType: 'text/javascript', body: `export default { briques: () => Promise.resolve({ default: ${JSON.stringify({ briques: box })} }) }` }));
    await page.route(/\/assets\/pictures-[\w-]+\.js$/, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      expect(body).toContain('/box-briques.webp"');
      await route.fulfill({ response, body: body.replace('/box-briques.webp"', '/box-nobody.webp"') });
    });
    await page.goto('./');
    const row = page.getByRole('region', { name: 'Adresse', exact: true });
    const canvas = row.locator('a.card[href="#/jeu/briques"] .cover canvas');
    await canvas.scrollIntoViewIfNeeded();
    await expect(canvas).toHaveClass(/cover-drawn/);
    // The block, with its disc.
    await expect.poll(async () => drawnShare(decodePng(await canvas.screenshot({ animations: 'disabled' })))).toBeGreaterThan(0.15);
    await expect(row.locator('a.card[href="#/jeu/serpent"] .cover img')).toHaveCount(1);
  });
});

test.describe('the band of games last touched', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  test('is there when the site opens again, and goes with "Tous"', async ({ page }) => {
    const band = (name: string) => page.getByRole('group', { name: 'Jeux pour…', exact: true }).getByRole('radio', { name, exact: true });
    const look = () => page.evaluate(() => document.documentElement.dataset.age ?? null);
    const kept = () => page.evaluate(() => localStorage.getItem('stp-games.age'));
    await page.goto('./');
    await allBoxes(page);
    const name = page.locator('.g-age legend');
    await expect(name).toBeVisible();
    await expect(name).toHaveCSS('color', 'rgb(255, 248, 234)');
    expect(await kept()).toBeNull();
    await band('Ados, de 11 à 14 ans').check();
    expect(await look()).toBe('11-14');
    await expect(name).toHaveCSS('color', 'rgb(243, 246, 252)'); // read on the dark room too
    expect(JSON.parse((await kept())!)).toEqual({ version: 1, band: '11-14' });

    await page.reload();
    await allBoxes(page);
    await expect(band('Ados, de 11 à 14 ans')).toBeChecked();
    await expect(page.locator('.g-niche').first().getByRole('heading', { name: 'Ados', exact: true })).toBeVisible();
    await new Driver(page, 'phone', 'catalogue').expectNoOverflow('first page of a band');
    await page.screenshot({ path: 'e2e-output/screenshots/band-again-phone.png' });
    await page.goto('./#/jeu/reversi');
    await expect(page.getByRole('button', { name: 'Jouer', exact: true })).toBeVisible();
    expect(await look()).toBe('11-14');

    await page.goto('./#/');
    await settled(page);
    await band('Tous, tous les âges').check();
    expect([await look(), await kept()]).toEqual([null, null]);
    await page.reload();
    await allBoxes(page);
    await expect(band('Tous, tous les âges')).toBeChecked();
    expect(await look()).toBeNull();
  });

  test('is in no address, no header and no body of a request, over a visit with a round and a rating', async ({ page, context }) => {
    const sent: string[] = [];
    context.on('request', (request) => sent.push([request.url(), JSON.stringify(request.headers()), request.postData() ?? ''].join('\n').replace(/%([0-9A-F]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))));
    // Each band by itself, the name of the entry and its field. A name of a file can hold such numbers between dashes.
    const holds = (text: string) => /stp-games\.age|\bband\b|\bAdos\b|(?<![\w.-])(?:3-6|7-10|11-14|15\+?)(?![\w.-])/.test(text);
    for (const text of ['https://a/?x=7-10', '{"x-age":"15"}', 'band=1', '{"a":["11-14"]}', 'https://a/#15+']) expect(holds(text), text).toBe(true);
    const radio = (name: RegExp) => page.locator('.g-age').getByRole('radio', { name });
    await page.goto('./');
    for (const [name, value] of [[/^3-6,/, '3-6'], [/^7-10,/, '7-10'], [/^15\+,/, '15'], [/^Ados,/, '11-14']] as const) {
      await allBoxes(page);
      await radio(name).check();
      expect(await page.evaluate(() => localStorage.getItem('stp-games.age'))).toBe(JSON.stringify({ version: 1, band: value }));
      await page.reload();
    }
    await page.goto('./#/jeu/reversi');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    // The only word of the player about a game without an account: stars and a comment.
    await expect(button('Noter ce jeu')).toBeVisible(); // the guard of a new screen counts from there
    await settled(page);
    await button('Noter ce jeu').click();
    await page.getByRole('radio', { name: '4 étoiles sur 5', exact: true }).check();
    await page.getByRole('textbox', { name: 'Commentaire (facultatif)' }).fill('Très bien');
    await button('Enregistrer').click();
    await expect(page.locator('.rating-comment')).toHaveText('Très bien');
    await settled(page);
    await button('Jouer').click();
    await expect(page.locator('.stage .board')).toBeVisible();
    await page.reload();
    await expect(page.locator('.rating-comment')).toHaveText('Très bien');
    expect(await page.evaluate(() => Object.entries(localStorage).filter(([key, value]) => key !== 'stp-games.age' && /11-14|"band"/.test(String(value))))).toEqual([]);
    expect(sent.length).toBeGreaterThan(20);
    expect(sent.filter(holds)).toEqual([]);
  });

  test.describe('from the first frame', () => {
    test.use({ serviceWorkers: 'block' });

    for (const [scheme, house, teens] of [['light', '#2b4132', '#161b2a'], ['dark', null, '#0c101a']] as const) {
      test(`the look is there, with the first script late, in the ${scheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        // Before any script of the page: a browser calls it for the first frame that it draws.
        await page.addInitScript(() => requestAnimationFrame(() => {
          const root = document.documentElement;
          const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(({ content }) => content);
          Object.assign(window, { firstFrame: { age: root.dataset.age ?? null, shade: getComputedStyle(root).getPropertyValue('--st-semantic-game-room-shade').trim(), bars } });
        }));
        await page.route(/\/assets\/index-[^/]*\.js$/, async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 600));
          await route.continue();
        });
        const firstFrame = () => page.evaluate(() => (window as unknown as { firstFrame: { age: string | null; shade: string; bars: string[] } }).firstFrame);
        await page.goto('./');
        await allBoxes(page);
        expect(await firstFrame()).toMatchObject({ age: null, bars: ['#2b4132', '#170c07'], ...(house && { shade: house }) });
        await page.locator('.g-age').getByRole('radio', { name: /^Ados,/ }).check();
        await page.reload();
        await allBoxes(page);
        expect(await firstFrame()).toEqual({ age: '11-14', shade: teens, bars: [teens, teens] });
      });
    }
  });
});

test.describe('the shelf of an age with an order of ours', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  test('goes on in the search in the same order, until the player takes another sort', async ({ page }) => {
    await page.goto('./');
    await allBoxes(page);
    const shelf = page.getByRole('region', { name: 'Ados', exact: true });
    await page.getByRole('radio', { name: 'Ados, de 11 à 14 ans', exact: true }).check();
    const order = await shelf.locator('a.card h3').allTextContents();
    expect(order[0]).toBe('Par les cornes');
    await settled(page);
    await shelf.getByRole('link', { name: /Tout voir/ }).tap();
    const sort = (name: string) => page.getByRole('radio', { name, exact: true });
    await expect(sort('Notre choix')).toBeChecked();
    const all = await titles(page).allTextContents();
    expect(all.slice(0, order.length)).toEqual(order);
    expect(all.length).toBeGreaterThan(order.length);
    await new Driver(page, 'phone', 'catalogue').expectNoOverflow('search of an age, in our order');
    await page.screenshot({ path: 'e2e-output/screenshots/search-ados-phone.png' });
    await settled(page);
    await sort('Nom').check();
    const byName = [...all].sort((a, b) => a.localeCompare(b, 'fr'));
    await expect(titles(page)).toHaveText(byName);
    await expect(sort('Notre choix')).not.toBeChecked();
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();
    await expect(shelf.locator('a.card h3').first()).not.toHaveText('Par les cornes');
  });
});

test.describe('catalogue on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('searches without accents, sorts, and orders the pins with the keyboard', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('link', { name: 'Rechercher' }).press('Enter');
    const search = page.getByRole('searchbox', { name: 'Rechercher' });
    await expect(search).toBeFocused();
    await search.fill('MEMOIRE');
    await expect(titles(page)).toHaveText(['Écho', 'Le labyrinthe de mémoire', 'Paires']);
    await expect(page.locator('.count')).toHaveText('3 jeux');
    await search.fill('zzz');
    await expect(page.locator('.count')).toHaveText('Aucun jeu trouvé');
    await page.getByRole('button', { name: 'Voir tous les jeux' }).press('Enter');
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');

    const sort = (name: string) => page.getByRole('radio', { name, exact: true });
    await settled(page);
    await sort('Catégorie').check();
    await expect(page.getByRole('heading', { level: 2, name: 'Mémoire' })).toBeVisible();

    await sort('Nom').check();
    await pin(page, 'Reversi').press('Enter');
    await expect(pin(page, 'Reversi')).toBeFocused();
    await pin(page, 'Serpent').press('Enter');
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Changer l’ordre' }).press('Enter');
    const up = page.getByRole('button', { name: 'Monter Serpent' });
    await up.press('Enter');
    await expect(up).toBeFocused();
    await expect(page.locator('.pin-order li')).toHaveText(['Serpent', 'Reversi']);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-desktop-order.png' });
  });
});

for (const viewport of [{ width: 360, height: 640 }, { width: 412, height: 915 }, { width: 1280, height: 800 }]) {
  test.describe(`the shelves by keyboard, ${viewport.width} px wide`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('show each box whole when it has the focus, forwards and backwards', async ({ page }) => {
      // By its source, not by what the page shows: a correction that is lost must fail here.
      test.skip(!readFileSync('src/shell/catalogue/Shelf.tsx', 'utf8').includes('showWhole'), 'this version leaves boxes cut');
      test.slow();
      await page.goto('./');
      await allBoxes(page);
      const boxes = await page.locator('.g-row a.card').count();
      expect(boxes).toBeGreaterThan(40);
      /** The box with the focus once its shelf is still, and whether it goes past the sides of the shelf. Null outside the shelves. */
      const focused = () => page.evaluate(async () => {
        const element = document.activeElement!;
        const row = element.closest<HTMLElement>('.g-row');
        if (!row) return null;
        for (let still = 0, last = row.scrollLeft; still < 3; last = row.scrollLeft) {
          await new Promise(requestAnimationFrame);
          still = row.scrollLeft === last ? still + 1 : 0;
        }
        const { left, right } = element.closest('li')!.getBoundingClientRect();
        const sight = row.getBoundingClientRect();
        return { game: element.matches('a.card') ? element.getAttribute('href') : null, cut: left < sight.left - 1 || right > sight.right + 1 };
      });
      for (const key of ['Tab', 'Shift+Tab']) {
        const seen: (string | null)[] = [];
        const cut: string[] = [];
        // Past the last box first, so that going back meets it too.
        if (key === 'Shift+Tab') await page.keyboard.press('Tab');
        // Two stops for each box, and what is around the shelves.
        for (let i = 0; i < boxes * 2 + 40 && seen.length < boxes; i++) {
          await page.keyboard.press(key);
          const now = await focused();
          if (now?.game) seen.push(now.game);
          if (now?.cut) cut.push(`${key} ${i}: ${now.game ?? 'its pin'}`);
        }
        expect(cut).toEqual([]);
        expect(seen, key).toHaveLength(boxes);
      }
    });
  });
}

/** The size of text chosen in the settings of the browser: the only one that a media query in em follows. */
async function setTextSize(page: Page, size: number) {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Page.setFontSizes', { fontSizes: { standard: size, fixed: size } });
}

for (const locale of ['fr-FR', 'en-US']) {
  test.describe(`on a phone held flat, ${locale}`, () => {
    test.use({ locale });

    for (const [width, height] of [[560, 320], [568, 250], [568, 320], [640, 360], [740, 360], [844, 390], [932, 430]]) {
      test(`the first shelf shows beside the featured game, ${width} x ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto('./');
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        const [featured, play, box] = [page.locator('.g-hero'), page.locator('.g-hero .g-play'), page.locator('a.card').first()];
        await expect(box).toBeInViewport({ ratio: height < 300 ? .3 : .7 });
        await expect(play).toBeInViewport({ ratio: 1 });
        const [at, first] = [(await featured.boundingBox())!, (await box.boundingBox())!];
        expect(at.width, 'half of the width at most').toBeLessThanOrEqual(width / 2);
        expect(first.x).toBeGreaterThanOrEqual(at.x + at.width);
        // A long line about the game is above the button, never under it.
        const about = page.locator('.g-hero .g-about');
        if (height > 288) {
          await about.evaluate((line) => { line.textContent = '1 ou 2 joueurs · Jeux de plateau'; });
          const [line, button] = [(await about.boundingBox())!, (await play.boundingBox())!];
          expect(line.y + line.height).toBeLessThanOrEqual(button.y);
          await expect(play).toBeInViewport({ ratio: 1 });
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no scroll sideways').toBeLessThanOrEqual(width);
        // The second shelf has the whole width, under both.
        const second = page.locator('.g-niche').nth(1);
        await second.scrollIntoViewIfNeeded();
        expect((await second.boundingBox())!.width).toBeCloseTo(width, 0);
      });
    }

    test('the first shelf stays in sight under the last game', async ({ page }) => {
      await page.setViewportSize({ width: 740, height: 360 });
      await page.addInitScript(() => localStorage.setItem('stp-games.catalogue', JSON.stringify({ version: 1, pinned: [], sort: 'name', played: { 'poudre-d-escampette': 1 } })));
      await page.goto('./');
      await expect(page.locator('.g-last')).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => {}));
      expect((await page.locator('.g-last').boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(page.locator('a.card').first()).toBeInViewport({ ratio: .5 });
    });

    // Two columns while the width holds 35 em, one below: 568 px is 35.5 em at the normal size of text, and 17.75 at twice that size.
    for (const [width, height, size, beside] of [[568, 320, 16, true], [568, 320, 32, false], [740, 360, 32, false], [700, 360, 20, true], [699, 360, 20, false], [932, 430, 26, true]] as const) {
      test(`every word is whole at ${width} x ${height} with a text of ${size} px, in ${beside ? 'two columns' : 'one column'}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await setTextSize(page, size);
        await page.goto('./');
        await expect(page.locator('.g-to-come')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        const seen = await page.evaluate(() => {
          const [featured, shelf] = ['.g-hero', '.shelf > .g-niche'].map((place) => document.querySelector(place)!.getBoundingClientRect());
          const cut = [...document.querySelectorAll('.g-brand, .g-field, .g-title, .g-about, .g-play, .g-age .g-chip, .g-quick .g-chip')].filter((text) => {
            const box = text.closest('.g-find, .g-play, .g-chip, .g-hero')!.getBoundingClientRect();
            const [walker, words] = [document.createTreeWalker(text, NodeFilter.SHOW_TEXT), document.createRange()];
            while (walker.nextNode()) {
              if (walker.currentNode.parentElement!.closest('.visually-hidden')) continue; // for a screen reader only
              words.selectNodeContents(walker.currentNode);
              if ([...words.getClientRects()].some(({ left, right }) => left < box.left - 1 || right > Math.min(box.right, innerWidth) + 1)) return true;
            }
            return false;
          });
          return { beside: shelf.left >= featured.right - 1, cut: cut.map((text) => text.textContent), wide: document.documentElement.scrollWidth };
        });
        expect(seen).toEqual({ beside, cut: [], wide: width });
        // Higher than the screen, the featured game scrolls with the page: "Jouer" is reached whole, and never sideways.
        const play = page.locator('.g-hero .g-play');
        const { y, height: high } = (await play.boundingBox())!;
        await page.evaluate((by) => scrollBy(0, by), Math.max(0, Math.ceil(y + high - height)));
        await expect(play).toBeInViewport({ ratio: 1 });
      });
    }
  });
}

test('on a phone held flat, the featured game stays until the first shelf leaves, and leaves with it', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  // The last game makes the right side higher than the screen.
  await page.addInitScript(() => localStorage.setItem('stp-games.catalogue', JSON.stringify({ version: 1, pinned: [], sort: 'name', played: { 'poudre-d-escampette': 1 } })));
  await page.goto('./');
  await expect(page.locator('.g-to-come')).toHaveCount(0);
  await expect(page.locator('.g-last')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  const scrollTo = (past: number) => page.evaluate((more) => {
    const [featured, shelf] = ['.g-hero', '.shelf > .g-niche'].map((place) => document.querySelector(place)!);
    scrollBy(0, shelf.getBoundingClientRect().bottom - innerHeight + more);
    // + 0: never -0, which is not 0 for a test.
    const [at, foot] = [featured.getBoundingClientRect(), shelf.getBoundingClientRect().bottom];
    return { scrolled: scrollY, top: Math.round(at.top) + 0, under: Math.round(at.bottom - foot) + 0 };
  }, past);
  const held = await scrollTo(0);
  expect(held.scrolled, 'the right side is higher than the screen').toBeGreaterThan(0);
  expect(held).toMatchObject({ top: 0, under: 0 });
  expect(await scrollTo(200)).toMatchObject({ top: -200, under: 0 });
});

test('the first shelf stands beside the featured game on a phone held flat only', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.g-to-come')).toHaveCount(0);
  const isBeside = () => page.evaluate(() => {
    const [featured, shelf] = ['.g-hero', '.shelf > .g-niche'].map((place) => document.querySelector(place)!.getBoundingClientRect());
    return shelf.left >= featured.right - 1;
  });
  // An upright phone, tablets, a computer, then each side of the limits. The largest phones are on the same side with the bars of their browser and without.
  const sizes: [number, number, boolean][] = [
    [390, 844, false], [820, 1180, false], [1133, 744, false], [1280, 800, false],
    [559, 320, false], [560, 320, true], [740, 480, true], [740, 481, false], [932, 370, true], [932, 430, true], [1027, 480, true],
  ];
  for (const [width, height, beside] of sizes) {
    await page.setViewportSize({ width, height });
    expect(await isBeside(), `${width} x ${height}`).toBe(beside);
  }
});

test('on a phone held flat, a page loaded again by a new version finds its place in the shelves', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto('./');
  await expect(page.locator('.g-to-come')).toHaveCount(0); // with all the cards
  // As keepPlace writes it, with the first shelf 600 px above the screen.
  await page.evaluate(() => sessionStorage.setItem('stp-games.place', JSON.stringify({ search: '', educational: false, top: -600, rows: [] })));
  await page.goto('./?again'); // not a reload, where the browser itself brings the scroll back
  await expect.poll(() => page.locator('.shelf > .g-niche').first().evaluate((shelf) => Math.round(shelf.getBoundingClientRect().top))).toBe(-600);
});
