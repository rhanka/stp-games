// The first words of a round of each game, in both languages, on the smallest screen. Every job runs it for the games that it plays, whole or by the short
// check: together they are all those of the run. Then, for a story, what its foot leaves free on a small phone on its side.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { Scenario } from '../src/narrative/format';
import { directory, placesOf, played } from './catalogue';
import { type Language, LANGUAGES } from './cost';
import { downloadGame, settled } from './driver';
import { expect, test } from './fixtures';
import { fullBags } from './fullBag';
import { keepSmallGames, takenByWorker } from './kept';
import { cut, smallest } from './places';

test.use(smallest);

for (const [language, locale, play] of [['fr', 'fr-CA', 'Jouer'], ['en', 'en-CA', 'Play']] as const) {
  test.describe(language, () => {
    test.use({ locale });
    for (const id of [...played.games, ...played.short]) test(`holds the first words of a round of ${id}`, async ({ page }) => {
      await page.goto(`./#/jeu/${id}`);
      const start = page.getByRole('button', { name: play, exact: true });
      await downloadGame(page, start);
      await expect(start).toBeEnabled();
      await settled(page); // a press that comes too soon after the page is not one
      await start.tap();
      if (id === 'par-les-cornes') {
        await page.locator('[data-round-confirm]').tap();
        await expect(page.locator('.play-body canvas').first()).toBeVisible();
      } else await expect(page.locator('canvas').first()).toBeVisible();
      await settled(page);
      expect(await cut(page)).toEqual([]);
    });
  });
}

/** The first change is one of height alone, as when the bar of the browser comes back, the next ones turn the phone. */
const SIZES = [{ width: 740, height: 412 }, { width: 740, height: 360 }, { width: 360, height: 640 }, { width: 568, height: 320 }];

/** What a finger would not meet, of all the controls of the page: in the middle of each, near its sides, and between: a place can be round. A row or a text that slides is moved to it first. */
const covered = (page: Page) => page.evaluate(() => [...[...document.querySelectorAll('.n-spots .n-label')].flatMap((name) =>
  (innerWidth > innerHeight && name.getBoundingClientRect().right > document.querySelector('.n-body')!.getBoundingClientRect().left + 1 ? [`the name "${name.textContent}" lies over the texts`] : [])), ...[...document.querySelectorAll<HTMLElement>('.play-bar button, .n-body button, .n-foot button')].flatMap((button) => {
  button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  const { left, top, right, bottom } = button.getBoundingClientRect();
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  const [wide, high] = [right - left, bottom - top];
  const aside = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [x + a * wide * 0.34, y + b * high * 0.34]);
  return [[x, y], [left + 4, y], [right - 4, y], [x, top + 4], [x, bottom - 4], ...aside].flatMap(([px, py]) => {
    const met = document.elementFromPoint(px, py);
    return met && button.contains(met) ? [] : [`${button.dataset.id ?? button.textContent} at ${Math.round(px)}, ${Math.round(py)}: ${met?.closest('button')?.textContent ?? met?.className ?? 'outside the screen'}`];
  });
})]);

/** Before the page opens: it keeps every touch for itself and says what it has met, so that the story stays where it is, and finds the round of its address. */
async function prepare(page: Page, id: string) {
  await page.addInitScript(() => document.addEventListener('click', (event) => {
    if (!document.querySelector('.n-panel')) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    const met = event.target as Element;
    document.documentElement.dataset.met = met.closest<HTMLElement>('.n-step')?.dataset.id ?? `nothing but ${met.closest('[class]')?.className}`;
  }, true));
  // With its clock: the bar is at its fullest too.
  await page.addInitScript((game) => {
    const position = new URLSearchParams(location.search).get('saved');
    if (position) localStorage.setItem('stp-games.saved', JSON.stringify({ version: 1, games: { [game]: { round: { position, options: { chrono: 'oui', niveau: 'moyen' }, at: Date.now() } } } }));
  }, id);
}
async function resume(page: Page, id: string, position: string) {
  await page.goto(`./?saved=${encodeURIComponent(position)}#/jeu/${id}`); // another address each time: the page starts again
  const button = page.locator('.g-play').last();
  await expect(button).toBeEnabled();
  await settled(page);
  await button.tap();
  await expect(page.locator('.n-panel .n-tool').first()).toBeVisible();
}
/** The steps after which a story needs its second file. */
const afterOf = (id: string) => (JSON.parse(readFileSync(join(directory, id, 'scenario.json'), 'utf8')) as Scenario).play?.after ?? [];
/** The stories whose places this job touches in this language: a story has a job for each. */
const storiesIn = (language: Language) => played.told.filter((one) => one.language === language).map(({ id }) => id);
const LOCALES = { fr: 'fr-CA', en: 'en-CA' };

/** The bag slides in its own row. It once pushed the button of the help, beside it, out of the screen. */
for (const language of LANGUAGES) {
  const locale = LOCALES[language];
  test.describe(`upright, ${locale}`, () => {
    test.use({ deviceScaleFactor: 1, serviceWorkers: 'block', locale, contextOptions: { reducedMotion: 'reduce' } });
    for (const id of storiesIn(language)) test(`keeps the notebook and the help of ${id} in sight beside a full bag`, async ({ page }) => {
      await prepare(page, id);
      const { position, things } = (await fullBags(id)).reduce((most, next) => (next.things > most.things ? next : most));
      expect(things).toBeGreaterThan(1); // Le bac endormi never has more than two
      await resume(page, id, position);
      for (const size of [{ width: 360, height: 640 }, { width: 320, height: 568 }]) {
        await page.setViewportSize(size);
        await settled(page);
        await expect(page.locator('.n-bag button')).toHaveCount(things);
        // As the page stands: nothing is moved first.
        const tools = await page.locator('.n-tool').evaluateAll((all) => all.map((tool) => {
          const { left, top, right, bottom } = tool.getBoundingClientRect();
          return { name: tool.textContent, inside: left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight, touched: tool.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)) };
        }));
        expect(tools, `${size.width} x ${size.height}`).toEqual(tools.map(({ name }) => ({ name, inside: true, touched: true })));
        expect(tools).toHaveLength(2);
      }
    });
  });
}

/** A story keeps its places and its bag at the foot of its picture. On a small phone on its side, they once lay over what has to be touched. One test for each place, so that those of a story share the job. */
for (const language of LANGUAGES) {
  const locale = LOCALES[language];
  test.describe(`on its side and upright, ${locale}`, () => {
    test.use({ viewport: SIZES[0], deviceScaleFactor: 1, serviceWorkers: 'block', locale, contextOptions: { reducedMotion: 'reduce' } });
    for (const id of storiesIn(language)) {
      for (const place of placesOf(id)) test(`leaves every spot of ${id} free with a full bag: ${place}`, async ({ page }) => {
        await prepare(page, id);
        const wrong = new Set<string>();
        for (const { position, steps } of (await fullBags(id)).filter((round) => round.place === place)) {
          await page.setViewportSize(SIZES[0]);
          await resume(page, id, position);
          for (const size of SIZES) {
            await page.setViewportSize(size);
            await settled(page);
            for (const fault of await covered(page)) wrong.add(`${size.width} x ${size.height}, ${fault}`);
          }
          // True touches at the smallest size.
          for (const step of steps) {
            const button = page.locator(`.n-panel [data-id="${step}"]`);
            await expect(button, `${id}: ${step} is on the page`).toHaveCount(1);
            await button.evaluate((one) => {
              delete document.documentElement.dataset.met;
              one.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            });
            const { x, y, width, height } = (await button.boundingBox())!;
            await page.touchscreen.tap(x + width / 2, y + height / 2);
            const met = await page.waitForFunction(() => document.documentElement.dataset.met, undefined, { timeout: 5000 }).then((found) => found.jsonValue(), () => 'no touch');
            if (met !== step) wrong.add(`a touch on ${step} meets ${met}`);
          }
        }
        expect([...wrong]).toEqual([]);
      });
    }
  });
}

/** The later texts of a story are in a second file: a round taken up again past the step that needs them waits for it, and finds it on the device without a connection. */
for (const language of LANGUAGES) {
  test.describe(`its second file, ${language}`, () => {
    test.use({ locale: LOCALES[language], contextOptions: { reducedMotion: 'reduce' } });
    const further = async (id: string) => (await fullBags(id)).map(({ position }) => position).filter((position) => afterOf(id).some((step) => (JSON.parse(position) as { log: string[] }).log.includes(step))).sort((a, b) => b.length - a.length)[0];
    /** The page of the round: its place has a name, and no text is the number of one that has not come. */
    const isWhole = async (page: Page) => {
      await expect(page.locator('.n-told h2')).toHaveText(/\p{L}/u, { timeout: 15_000 });
      expect(await page.locator('.n-panel :is(p, h2, .n-label, .n-place, .n-thing span)').evaluateAll((all) => all.map((one) => one.textContent!.trim()).filter((text) => /^\d*$/.test(text)))).toEqual([]);
    };
    for (const id of storiesIn(language).filter((one) => afterOf(one).length > 0)) {
      test(`says that it is on its way: ${id}`, async ({ page }) => {
        await prepare(page, id);
        let end = () => {};
        const coming = new Promise<void>((resolve) => { end = resolve; });
        await page.route(/\/later-[^/]+\.js$/, async (route) => {
          await coming;
          await route.continue();
        });
        await page.goto(`./?saved=${encodeURIComponent(await further(id))}#/jeu/${id}`);
        const button = page.locator('.g-play').last();
        await expect(button).toBeEnabled();
        await settled(page);
        await button.tap();
        await expect(page.locator('.n-coming [role="status"]')).toHaveText(language === 'fr' ? 'La suite arrive…' : 'The next part is on its way…');
        await expect(page.locator('.n-told')).toHaveCount(0);
        end();
        await isWhole(page);
      });
      test(`is on the device without a connection: ${id}`, async ({ context, page }) => {
        await prepare(page, id);
        await page.goto(`./#/jeu/${id}`);
        await expect(page.locator('.g-play').last()).toBeEnabled();
        await takenByWorker(page);
        await page.goto('./#/');
        await keepSmallGames(page, language);
        await context.setOffline(true);
        await page.goto(`./?saved=${encodeURIComponent(await further(id))}#/jeu/${id}`);
        const button = page.locator('.g-play').last();
        await expect(button).toBeEnabled();
        await settled(page);
        await button.tap();
        await isWhole(page);
      });
    }
  });
}
