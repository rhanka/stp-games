// Waits for what the device keeps at a first visit, before a test takes its connection away.
import { expect, type Page } from '@playwright/test';
import type { Language } from './cost';
import { settled } from './driver';

const WORDS = { fr: ['Jeux sur cet appareil', /petits jeux se jouent sans connexion/], en: ['Games on this device', /small games work offline/] } as const;

/**
 * Waits until the worker answers for this page. At a first visit, a test that loads a second page waits for this on the first one: a page still on its way
 * when the worker starts has no worker until it is loaded again. That fault of the product is in docs/BACKLOG.md, and these tests no longer meet it.
 */
export async function takenByWorker(page: Page) {
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 30_000 }).toBe(true);
}

/**
 * Waits, on the first page, until the small games work without a connection: their files are kept, and the worker answers for this page. The page sees the
 * files in the cache a moment before, while the worker still checks them all; until it takes the page, a script is asked from the network.
 * This visit counts for a test about one game too: the drawn box of a game is kept once its shelf has been seen.
 */
export async function keepSmallGames(page: Page, language: Language = 'fr') {
  const [title, kept] = WORDS[language];
  await settled(page); // just after a change of page, the site answers no press: the fold would stay shut, and its sentence hidden
  await page.getByText(title).tap();
  await expect(page.getByText(kept)).toBeVisible({ timeout: 30_000 });
  await takenByWorker(page);
}
