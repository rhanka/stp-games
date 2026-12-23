/** Where the deals come from. */
import { createRandom, randomInt, shuffled } from '../../core/random';
import { type Card, cardOf, deal, DECK, type DrawCount, rankOf, type State, type Suit, suitOf } from './rules';

export type DealKind = 'hasard' | 'gagnable';

/**
 * Deals that `solve` wins with draws of three within 300 positions: the first 256 such numbers. Draws of one can
 * imitate draws of three, so the same list serves both. The tests prove every number again.
 * Written as the way from each one to the next, in base 36: a third of the weight.
 */
const GAPS = '2488111361121514164123145833561273322225121111513321811623431114524e211511354661121162216324111312113a12225121252312421114283111' +
  '234c12191221211622626116169322123135214143421221465412163321151113111242162151b551231262231135726b321223262235352137114244113115';
let last = 0;
export const WINNABLE_SEEDS: readonly number[] = [...GAPS].map((gap) => (last += parseInt(gap, 36)));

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
