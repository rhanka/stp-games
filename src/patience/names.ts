/** Names of the cards, for the status line and on the cards. */
import { type Card, rankOf, suitOf } from './cards';
import { texts } from './texts';

/** The rank written on a card. */
export const rankLabel = (rank: number) => texts.letters[rank] ?? String(rank);
export const cardName = (card: Card) => texts.card(texts.figures[rankOf(card)] ?? String(rankOf(card)), texts.suits[suitOf(card)]);
export const capitalise = (text: string) => text[0].toUpperCase() + text.slice(1);
