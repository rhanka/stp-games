// Waits for what the device keeps at a first visit, before a test takes its connection away.
import { expect, type Page } from '@playwright/test';
import { settled } from './driver';

/**
 * Waits until the worker answers for this page. It does once all the small games are kept, each file checked: a test about one game needs nothing more before
 * it takes the connection away. At a first visit, a test that loads a second page waits for this on the first one: a page still on its way when the worker
 * starts has no worker until it is loaded again. That fault of the product is in docs/BACKLOG.md, and these tests no longer meet it.
 */
export async function takenByWorker(page: Page) {
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 30_000 }).toBe(true);
}

/**
 * Waits, on the first page, until the small games work without a connection: their files are kept, and the worker answers for this page. The page sees the
 * files in the cache a moment before, while the worker still checks them all; until it takes the page, a script is asked from the network.
 */
export async function keepSmallGames(page: Page) {
  await settled(page); // just after a change of page, the site refuses the press and the fold stays shut
  await page.getByText('Jeux sur cet appareil').tap();
  await expect(page.getByText(/petits jeux se jouent sans connexion/)).toBeVisible({ timeout: 30_000 });
  await takenByWorker(page);
}
