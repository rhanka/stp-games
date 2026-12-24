// The band of games last touched above the shelves, on this device only: docs/AGES.md. A filter, never the age of somebody: nothing sends it, and no account reads it.
// src/start.ts reads this file before the page: it imports nothing but the bands.
import { AGES, type Age } from '../core/ages';

export const STORAGE_KEY = 'stp-games.age';
const VERSION = 1;

/** The bands that have a look of their own. For the others, and without a band, the site is as the house made it. */
export const DRESSED: readonly Age[] = ['11-14'];

/** Undefined for a missing or a damaged entry, for another version, and for a band that is not there any more: all the games. */
export function parseAge(text: string | null): Age | undefined {
  try {
    const { version, band } = JSON.parse(text ?? 'null') as { version?: unknown; band?: unknown };
    return version === VERSION ? AGES.find((age) => age === band) : undefined;
  } catch {
    return undefined;
  }
}

export function keptAge(): Age | undefined {
  try {
    return parseAge(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return undefined;
  }
}

/** All the games leave nothing on the device. Without storage, the choice lasts for the visit. */
export function keepAge(band: Age | undefined) {
  try {
    if (band) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, band }));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // It holds until the page is closed.
  }
}

/** Before the first drawing, which waits for the first script: the site never shows the look of the house first. */
export function dressPage() {
  const band = keptAge();
  if (band && DRESSED.includes(band)) document.documentElement.dataset.age = band;
}
