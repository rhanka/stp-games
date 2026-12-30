import { signal } from '@preact/signals';

/** The mark of an app of one game: `?app=<id>` in the start address, kept for the visit. */
const KEY = 'stp-games.app';
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The game that this visit shows alone, or null: without the mark, the site is the whole catalogue. */
export const solo = signal<string | null>(null);

function tabStore(): Storage | undefined {
  try {
    return sessionStorage;
  } catch {
    return undefined; // the storage can be refused: the address still carries the mark
  }
}

/**
 * Reads the mark of the start address once, before the router and the cards. `?app=<id>` names the
 * game that this visit shows alone; it is kept in the session storage, so a reload or a page of the
 * visit that lost the address still shows this game alone. No mark, or a mark that names no game:
 * the visit keeps what it kept, and `?app=` (empty) ends the single-game mode.
 */
export function takeSolo(search: string = location.search, store: Storage | undefined = tabStore()): void {
  const asked = new URLSearchParams(search).get('app');
  let kept: string | null = null;
  try {
    kept = store?.getItem(KEY) ?? null;
  } catch {
    kept = null;
  }
  if (asked === null) {
    solo.value = kept !== null && ID.test(kept) ? kept : null;
    return;
  }
  solo.value = ID.test(asked) ? asked : null;
  try {
    if (solo.value === null) store?.removeItem(KEY);
    else store?.setItem(KEY, solo.value);
  } catch {
    // Refused: the mark stays in the address for this visit.
  }
}
