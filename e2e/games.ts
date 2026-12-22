// What the two browser checks share: the games, their full-round scripts and the phone.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import { directory, ids, type View } from './catalogue';
import type { Driver } from './driver';
import type { FullRound, PlayFullRound } from './play';

export const fullRounds = new Map<string, PlayFullRound>();
for (const id of ids) {
  const script = join(directory, id, 'play.e2e.ts');
  if (existsSync(script)) fullRounds.set(id, (await import(pathToFileURL(script).href)).default);
}

/** The smallest supported screen. */
export const phone = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

/** `view` replaces the view that the script chooses: a film shows the same one from its start to its end. */
export function roundOf(page: Page, driver: Driver, view: View | null = null): FullRound {
  return {
    page,
    status: driver.status,
    choose: (label) => driver.choose(view && (label === '2D' || label === '3D') ? view : label),
    start: () => driver.start(),
    tap: (x, y) => driver.tap(x, y),
    swipe: (direction) => driver.swipe(direction),
  };
}
