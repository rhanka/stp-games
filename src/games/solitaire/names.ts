/** Names of the cards, for the status line and on the cards. */
import { type Card, rankOf, type Suit, suitOf } from './rules';
import { texts } from './texts';

export const SUIT_NAMES = texts.suits;

/** The rank written on a card. */
export const rankLabel = (rank: number) => texts.letters[rank] ?? String(rank);

export const cardName = (card: Card) => texts.card(texts.figures[rankOf(card)] ?? String(rankOf(card)), SUIT_NAMES[suitOf(card) as Suit]);

export const capitalise = (text: string) => text[0].toUpperCase() + text.slice(1);
