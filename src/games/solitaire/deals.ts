/** Where the deals come from. */
import { createRandom, randomInt, shuffled } from '../../core/random';
import { type Card, cardOf, deal, DECK, type DrawCount, rankOf, type State, type Suit, suitOf } from './rules';

export type DealKind = 'hasard' | 'gagnable';

/**
 * Deals that `solve` wins with draws of three within 300 positions: the first 256 such numbers. Draws of one can
 * imitate draws of three, so the same list serves both. The tests prove every number again.
 */
export const WINNABLE_SEEDS: readonly number[] = [
  2, 6, 14, 22, 23, 24, 25, 28, 34, 35, 36, 38, 39, 44, 45, 49, 50, 56, 60, 61, 63, 66, 67, 71, 76, 84, 87, 90, 95, 101, 102, 104,
  111, 114, 117, 119, 121, 123, 125, 130, 131, 133, 134, 135, 136, 137, 142, 143, 146, 149, 151, 152, 160, 161, 162, 168, 170, 173, 177, 180, 181, 182, 183, 187,
  192, 194, 198, 212, 214, 215, 216, 221, 222, 223, 226, 231, 235, 241, 247, 248, 249, 251, 252, 253, 259, 261, 263, 264, 270, 273, 275, 279, 280, 281, 282, 285,
  286, 288, 289, 290, 293, 303, 304, 306, 308, 310, 315, 316, 318, 319, 321, 326, 328, 331, 332, 334, 338, 340, 341, 342, 343, 347, 349, 357, 360, 361, 362, 363,
  365, 368, 372, 384, 385, 387, 388, 397, 398, 400, 402, 403, 405, 406, 407, 413, 415, 417, 423, 425, 431, 432, 433, 439, 440, 446, 455, 458, 460, 462, 463, 465,
  468, 469, 472, 477, 479, 480, 484, 485, 489, 492, 496, 498, 499, 501, 503, 504, 508, 514, 519, 523, 524, 526, 527, 533, 536, 539, 541, 542, 543, 548, 549, 550,
  551, 554, 555, 556, 557, 559, 563, 565, 566, 572, 574, 575, 580, 581, 592, 597, 602, 603, 605, 608, 609, 611, 617, 619, 621, 624, 625, 626, 629, 634, 641, 643,
  649, 660, 663, 665, 666, 668, 670, 673, 675, 681, 683, 685, 688, 693, 696, 701, 703, 704, 707, 714, 715, 716, 720, 722, 726, 730, 731, 732, 735, 736, 737, 742,
];

/** The deal of a number, always the same. */
export const deckOf = (seed: number): Card[] => shuffled(createRandom(seed), DECK);

/** Changes of suit that keep the colours apart: a deal keeps its solution, so each one makes eight deals. */
const RELABELLINGS: readonly (readonly [Suit, Suit, Suit, Suit])[] = [
  [0, 1, 2, 3], [2, 1, 0, 3], [0, 3, 2, 1], [2, 3, 0, 1],
  [1, 0, 3, 2], [1, 2, 3, 0], [3, 0, 1, 2], [3, 2, 1, 0],
];

export function createDeal(random: () => number, kind: DealKind, drawCount: DrawCount): State {
  if (kind === 'hasard') return deal(shuffled(random, DECK), drawCount);
  const seed = WINNABLE_SEEDS[randomInt(random, WINNABLE_SEEDS.length)];
  const suits = RELABELLINGS[randomInt(random, RELABELLINGS.length)];
  return deal(deckOf(seed).map((card) => cardOf(suits[suitOf(card)], rankOf(card))), drawCount);
}
