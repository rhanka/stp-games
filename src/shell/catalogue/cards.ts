import { signal } from '@preact/signals';
import first from 'virtual:first-cards';
import { insist } from '../../pwa/update';
import { allCards, fetchCards } from './allCards';
import type { FirstPart } from './firstPart';

/** The games that the page knows, without their code: those of the first screen, then all of them, with no outline any more. */
export const catalogue = signal<FirstPart>(allCards ? { cards: allCards, rows: null } : first);

/** How many requests in a row have not brought them. */
export const cardsMissed = signal(0);

/** The player asks for them, before the page does it by itself. */
export const cardsAsked = signal(0);

/** They came after the first display, and nobody has said it yet. */
let toSay = false;
export const takeArrival = (): boolean => {
  const now = toSay;
  toSay = false;
  return now;
};

async function ask(): Promise<void> {
  try {
    const cards = await insist(fetchCards);
    toSay = true;
    catalogue.value = { cards, rows: null };
    cardsMissed.value = 0;
  } catch (error) {
    cardsMissed.value++;
    throw error;
  } finally {
    asking = null;
  }
}

let asking: Promise<void> | null = null;
/** Asks for all the cards, unless they are here. Callers at the same time share one request, and its refusal counts once. */
export async function loadCards(): Promise<void> {
  if (catalogue.peek().rows !== null) await (asking ??= ask());
}
