// What the two browser checks share: the games, their full-round scripts and the phone.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import type { Driver } from './driver';
import { expect } from './fixtures';
import type { FullRound, PlayFullRound } from './play';

const directory = join(import.meta.dirname, '../src/games');
export const ids = readdirSync(directory).filter((id) => existsSync(join(directory, id, 'index.ts'))).sort();

export const fullRounds = new Map<string, PlayFullRound>();
for (const id of ids) {
  const script = join(directory, id, 'play.e2e.ts');
  if (existsSync(script)) fullRounds.set(id, (await import(pathToFileURL(script).href)).default);
}

/** The smallest supported screen. */
export const phone = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

export function roundOf(page: Page, driver: Driver): FullRound {
  return {
    page,
    status: driver.status,
    choose: async (label) => {
      const choice = page.getByRole('radio', { name: label, exact: true });
      await choice.tap();
      await expect(choice).toBeChecked();
    },
    start: () => driver.start(),
    tap: (x, y) => driver.tap(x, y),
    swipe: (direction) => driver.swipe(direction),
  };
}
