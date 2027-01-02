import { signal } from '@preact/signals';
import appIds from 'virtual:app-ids';
import { takeFlipperPurchase } from './flipperPurchase';

/** The game that this visit shows alone, or null: without the mark, the site is the whole catalogue. */
export const solo = signal<string | null>(null);

/** The marks the site accepts: the ids of the apps of android/games.json, read when the site is built. */
const ACCEPTED = new Set<string>(appIds);

/**
 * Reads the mark of the address. The query is the only truth: `?app=<id>` names the game that this
 * visit shows alone when <id> is one of the apps of android/games.json. Anything else — no mark, an
 * empty mark, a mark that names no app — leaves the whole site, whatever this visit showed before.
 * Hash navigation and a reload keep the query in the address, so nothing else remembers it.
 */
export function takeSolo(search: string = location.search): void {
  const asked = new URLSearchParams(search).get('app');
  solo.value = asked !== null && ACCEPTED.has(asked) ? asked : null;
  takeFlipperPurchase(search);
}
