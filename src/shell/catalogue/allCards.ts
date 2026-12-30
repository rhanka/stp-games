// Asks for the cards of all the games, in the language of the page. src/start.ts reads this file before the page.
import { language } from '../../core/i18n';
import { hasStoredChoices } from '../../core/storage';
import { solo } from '../solo';
import type { GameCard } from './card';

const files = { fr: () => import('virtual:cards-fr'), en: () => import('virtual:cards-en') };

let coming: Promise<readonly GameCard[]> | undefined;
/** The cards that have come, or null. */
export let allCards: readonly GameCard[] | null = null;

/** Two callers share one request. A failure can be tried again. */
export function fetchCards(): Promise<readonly GameCard[]> {
  return coming ??= files[language]().then(({ default: cards }) => (allCards = cards), (error: unknown) => {
    coming = undefined;
    throw error;
  });
}

/**
 * Whether the first screen needs all the cards: another page than the first one, a player who has already chosen something on this device, such as
 * pins, an order or minutes, or an app of one game, whose game must be there whatever the first screen would bring. The language alone changes nothing,
 * nor does a page that has loaded itself again for a new version.
 */
export function needsAllCards(): boolean {
  return solo.peek() !== null || !/^(#\/?)?$/.test(location.hash) || hasStoredChoices();
}
