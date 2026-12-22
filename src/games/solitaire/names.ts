/** French names, for the status line. Each sentence fits on one line at 360 px: 38 characters at most. */
import { type Card, rankOf, type Suit, suitOf } from './rules';

export const SUIT_NAMES: Record<Suit, string> = { 0: 'pique', 1: 'cœur', 2: 'trèfle', 3: 'carreau' };
const FIGURES: Record<number, string> = { 1: 'as', 11: 'valet', 12: 'dame', 13: 'roi' };
const LETTERS: Record<number, string> = { 1: 'A', 11: 'V', 12: 'D', 13: 'R' };

/** The rank written on a card. */
export const rankLabel = (rank: number) => LETTERS[rank] ?? String(rank);

export const cardName = (card: Card) => `${FIGURES[rankOf(card)] ?? rankOf(card)} de ${SUIT_NAMES[suitOf(card)]}`;

export const capitalise = (text: string) => text[0].toUpperCase() + text.slice(1);
