/** The cards of every patience: numbers from 0, thirteen for each suit, from ace to king. A second pack goes on from 52. */
export type Card = number;
/** 0 spades, 1 hearts, 2 clubs, 3 diamonds: an odd suit is red. */
export type Suit = 0 | 1 | 2 | 3;

export const SUITS: readonly Suit[] = [0, 1, 2, 3];
export const KING = 13;
export const PACK: readonly Card[] = Array.from({ length: 52 }, (_, card) => card);

export const suitOf = (card: Card) => (Math.floor(card / 13) % 4) as Suit;
/** 1 for the ace, 11, 12 and 13 for the jack, the queen and the king. */
export const rankOf = (card: Card) => (card % 13) + 1;
export const isRed = (card: Card) => suitOf(card) % 2 === 1;
export const cardOf = (suit: Suit, rank: number): Card => suit * 13 + rank - 1;

const RANKS = 'A23456789TJQK';
const SIGNS = 'SHCD';
/** `7H KS` for the seven of hearts and the king of spades, `^3C` for the clubs from the ace to the three: positions of the tutorials and of the tests. */
export const parseCards = (text: string): Card[] => (text.match(/\S+/g) ?? []).flatMap((name) => {
  const [rank, suit] = [RANKS.indexOf(name.at(-2)!) + 1, SIGNS.indexOf(name.at(-1)!) as Suit];
  return name.startsWith('^') ? Array.from({ length: rank }, (_, i) => cardOf(suit, i + 1)) : [cardOf(suit, rank)];
});
export const writeCards = (cards: readonly Card[]) => cards.map((card) => RANKS[rankOf(card) - 1] + SIGNS[suitOf(card)]).join(' ');
