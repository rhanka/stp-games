// What the two browser checks share: the games, their scripts and the phone.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import type { GameModule } from '../src/core/contract';
import { directory, ids, scriptOf, type View } from './catalogue';
import type { Driver } from './driver';
import type { FullRound, PlayFullRound, ShortHold } from './play';

export const fullRounds = new Map<string, PlayFullRound>();
export const afterRounds = new Map<string, (page: Page) => Promise<void>>();
export const shortHolds = new Map<string, ShortHold>();
/** The games whose round is also finished with the keys: the ones that cannot be finished without every press. */
const KEYED = ['labyrinthe'];
export const keyRounds = new Map<string, PlayFullRound>();
for (const id of ids) {
  const script = scriptOf(id);
  if (!existsSync(script)) continue;
  const { default: play, byKeyboard, shortHold, afterRound } = await import(pathToFileURL(script).href);
  fullRounds.set(id, play);
  if (afterRound) afterRounds.set(id, afterRound);
  if (shortHold) shortHolds.set(id, shortHold);
  if (KEYED.includes(id)) keyRounds.set(id, byKeyboard);
}

/** Games that no list shows: they open by their address only. */
export const drafts = new Set<string>();
/** For each game with an option `vue`, the labels of the views that are not its default. */
export const otherViews = new Map<string, string[]>();
/** The logical size of each game, and its whole meta for the shape really given on a screen (`expectBoardFits`). */
export const sizes = new Map<string, GameModule['meta']['view']>();
export const metas = new Map<string, GameModule['meta']>();
for (const id of ids) {
  const { meta }: GameModule = (await import(pathToFileURL(join(directory, id, 'index.ts')).href)).default;
  if (meta.draft) drafts.add(id);
  sizes.set(id, meta.view);
  metas.set(id, meta);
  const views = meta.options?.find((option) => option.id === 'vue');
  if (views) otherViews.set(id, views.choices.filter(({ value }) => value !== views.default).map(({ label }) => label));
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
    hold: (x, y, whileHeld) => driver.hold(x, y, whileHeld),
    swipe: (direction) => driver.swipe(direction),
    untilEnd: (move, times) => driver.untilEnd(move, times),
  };
}
