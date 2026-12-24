import { signal } from '@preact/signals';
import first from 'virtual:first-cards';
import { insist } from '../../pwa/update';
import { allCards, fetchCards } from './allCards';
import type { FirstPart } from './firstPart';

/** The games that the page knows, without their code: those of the first screen, then all of them, with no outline any more. */
export const catalogue = signal<FirstPart>(allCards ? { cards: allCards, rows: null } : first);

/** The last call has not brought them. */
export const cardsMissed = signal(false);

/** Asks for all the cards, unless they are here. */
export async function loadCards(): Promise<void> {
  if (catalogue.peek().rows === null) return;
  try {
    catalogue.value = { cards: await insist(fetchCards), rows: null };
    cardsMissed.value = false;
  } catch (error) {
    cardsMissed.value = true;
    throw error;
  }
}
