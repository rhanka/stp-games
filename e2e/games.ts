// What the two browser checks share: the games, their full-round scripts and the phone.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import type { GameModule } from '../src/core/contract';
import type { GameCard } from '../src/shell/catalogue/card';
import { firstPart } from '../src/shell/catalogue/firstPart';
import { directory, ids, scriptOf, type View } from './catalogue';
import type { Driver } from './driver';
import type { FullRound, PlayFullRound } from './play';

export const fullRounds = new Map<string, PlayFullRound>();
/** The games whose round is also finished with the keys: the ones that cannot be finished without every press. */
const KEYED = ['labyrinthe'];
export const keyRounds = new Map<string, PlayFullRound>();
for (const id of ids) {
  const script = scriptOf(id);
  if (!existsSync(script)) continue;
  const { default: play, byKeyboard } = await import(pathToFileURL(script).href);
  fullRounds.set(id, play);
  if (KEYED.includes(id)) keyRounds.set(id, byKeyboard);
}

/** Games that no list shows: they open by their address only. */
export const drafts = new Set<string>();
/** For each game with an option `vue`, the labels of the views that are not its default. */
export const otherViews = new Map<string, string[]>();
/** The logical size of each game. */
export const sizes = new Map<string, GameModule['meta']['view']>();
const cards: GameCard[] = [];
for (const id of ids) {
  const { meta }: GameModule = (await import(pathToFileURL(join(directory, id, 'index.ts')).href)).default;
  if (meta.draft) drafts.add(id);
  const { look } = await import(pathToFileURL(join(directory, id, 'look.ts')).href);
  cards.push({ meta: { ...meta, look } });
  sizes.set(id, meta.view);
  const views = meta.options?.find((option) => option.id === 'vue');
  if (views) otherViews.set(id, views.choices.filter(({ value }) => value !== views.default).map(({ label }) => label));
}

/** How many boxes the shelves of the first page show to a visitor who has chosen nothing, by the games themselves. */
export const BOXES = firstPart(cards).rows.reduce((sum, { length }) => sum + length, 0);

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
    untilEnd: (move, times) => driver.untilEnd(move, times),
  };
}
