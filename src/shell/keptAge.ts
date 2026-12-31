// The band of games last touched above the shelves, on this device only: docs/AGES.md. A filter, never the age of somebody: nothing sends it, and no account reads it.
// src/start.ts reads this file before the page: it imports nothing but the bands.
import { profileKey, profileStore } from '../core/storage';
import { AGES, type Age } from '../core/ages';
import type { GameModule } from '../core/contract';

export const STORAGE_KEY = profileKey('age');
const VERSION = 1;

/** The bands that have a look of their own. For the others, and without a band, the site is as the house made it. */
export const DRESSED: readonly Age[] = ['11-14'];

const decode = (text: string | null) => JSON.parse(text ?? 'null') as { version?: unknown; band?: unknown };

/** Undefined for a missing or a damaged entry, for another version, and for a band that is not there any more: all the games. */
export function parseAge(text: string | null): Age | undefined {
  try {
    const { version, band } = decode(text);
    return version === VERSION ? AGES.find((age) => age === band) : undefined;
  } catch {
    return undefined;
  }
}

/** Written by a later release, in a tab opened after an update: a choice never writes over it. */
function isNewer(text: string | null): boolean {
  try {
    return Number(decode(text).version) > VERSION;
  } catch {
    return false;
  }
}

export function keptAge(): Age | undefined {
  try {
    return parseAge(profileStore().getItem(STORAGE_KEY));
  } catch {
    return undefined;
  }
}

/** All the games leave nothing on the device. Without storage, the choice lasts for the visit. */
export function keepAge(band: Age | undefined) {
  try {
    const store = profileStore();
    if (!band) store.removeItem(STORAGE_KEY);
    else if (!isNewer(store.getItem(STORAGE_KEY))) store.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, band }));
  } catch {
    // It holds until the page is closed.
  }
}

/** The page and the bar of the browser together, in the look of this band or in that of the house. */
export function wear(band: Age | undefined) {
  const root = document.documentElement;
  if (band) root.dataset.age = band;
  else delete root.dataset.age;
  for (const bar of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    bar.dataset.house ??= bar.content;
    bar.content = band ? getComputedStyle(root).getPropertyValue('--st-semantic-game-room-shade').trim() : bar.dataset.house;
  }
}

/** Before the first drawing, which waits for the first script: the site never shows the look of the house first. */
export function dressPage() {
  const band = keptAge();
  if (!band || !DRESSED.includes(band)) return;
  // The look has its own evening: colorMode.ts says the same as soon as the page runs.
  document.documentElement.dataset.colorMode = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  wear(band);
}

/** A round for another age band stays in the profile until that band is chosen. */
export function roundForAge<T extends { options: Readonly<Record<string, string>> }>(module: GameModule, age: Age | undefined, round?: T): T | undefined {
  return round && module.acceptsRound?.(age, round.options) !== false ? round : undefined;
}
