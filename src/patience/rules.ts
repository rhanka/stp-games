/**
 * What a patience is: piles of cards, and which cards go from one to another. A game gives its rules, this file gives the moves.
 * No DOM, no GL, no clock. A state is never changed in place, so undo keeps the old ones.
 */
import { type Card, PACK, parseCards, writeCards } from './cards';

export interface State {
  /** The last card of a pile lies on the others. */
  readonly piles: readonly (readonly Card[])[];
  /** How many cards lie face down at the bottom of each pile. */
  readonly down: readonly number[];
  /** How many times the stock may still be made again. */
  readonly again: number;
}

/** The last `count` cards of a pile go to another one. */
export interface Step { readonly from: number; readonly count: number; readonly to: number }
/** Without a step: a touch of the stock. */
export type Move = Step | 'stock';

export interface Rules {
  /** `level` is that of the choice of the deal, from 0. */
  deal(cards: readonly Card[], level: number): State;
  /** The last `count` cards of the pile may be taken together. */
  takes(state: State, pile: number, count: number): boolean;
  /** `to` is another pile. What `takes` says is already known. */
  accepts(state: State, step: Step): boolean;
  /** The position after a step that is allowed. Without it, the cards change pile. */
  after?(state: State, step: Step): State;
  /** The position after a touch of the stock, or null when nothing is left there. */
  stock?(state: State): State | null;
  /** A legal step that is of no use: neither a tap nor the search proposes it. */
  idle?(state: State, step: Step): boolean;
  /** A step that can never be wrong: the search then looks at nothing else. */
  sure?(state: State): Step | null;
  /** The steps that end the round without any thought, when there are some. */
  finish?(state: State): Step[] | null;
  /** A kept deal that has all its cards may still lay them where no round begins: then it is not read. */
  begins?(state: State): boolean;
  isWon(state: State): boolean;
  /** Cards that are where they must be: the score. */
  placed(state: State): number;
  /** Lower is closer to the end. */
  estimate(state: State): number;
  /** Two positions with the same key are worth the same. */
  key(state: State): string;
  /** A press takes only the touched card, never a neighbour that happens to have a move. */
  exact?: true;
}

export const topOf = (state: State, pile: number): Card | undefined => state.piles[pile].at(-1);
/** The top cards of the piles that lie on this one. */
export const coversOf = (state: State, under: readonly number[] | undefined): readonly Card[] => (under ?? []).flatMap((other) => topOf(state, other) ?? []);
export const cardsAt = ({ piles }: State, { from, count }: Pick<Step, 'from' | 'count'>): readonly Card[] => piles[from].slice(piles[from].length - count);

/** A copy with other piles; a hidden card that nothing covers any more is turned over. */
export function withPiles(state: State, changes: Readonly<Record<number, readonly Card[]>>): State {
  const piles = state.piles.map((pile, i) => changes[i] ?? pile);
  return { ...state, piles, down: state.down.map((down, i) => (changes[i] && down > 0 && down >= piles[i].length ? Math.max(0, piles[i].length - 1) : down)) };
}
export const moved = (state: State, { from, count, to }: Step): State =>
  withPiles(state, { [from]: state.piles[from].slice(0, -count), [to]: [...state.piles[to], ...cardsAt(state, { from, count })] });

const reach = (state: State, pile: number) => state.piles[pile].length - state.down[pile];

/** Every legal place for the last cards of a pile. */
export function targetsOf(rules: Rules, state: State, from: number, count: number): number[] {
  const targets: number[] = [];
  if (count < 1 || count > reach(state, from) || !rules.takes(state, from, count)) return targets;
  for (let to = 0; to < state.piles.length; to++) if (to !== from && rules.accepts(state, { from, count, to })) targets.push(to);
  return targets;
}
export const usefulTargets = (rules: Rules, state: State, from: number, count: number): number[] =>
  targetsOf(rules, state, from, count).filter((to) => !rules.idle?.(state, { from, count, to }));

/** The steps that are worth a thought. */
export function stepsOf(rules: Rules, state: State): Step[] {
  const steps: Step[] = [];
  for (let from = 0; from < state.piles.length; from++) {
    for (let count = 1; count <= reach(state, from) && rules.takes(state, from, count); count++) {
      for (const to of usefulTargets(rules, state, from, count)) steps.push({ from, count, to });
    }
  }
  return steps;
}

/** The position after a step that is known to be legal. */
export const after = (rules: Rules, state: State, step: Step): State => (rules.after ?? moved)(state, step);
/** The position after a move, or null when the rules do not allow it. */
export function play(rules: Rules, state: State, move: Move): State | null {
  if (move === 'stock') return rules.stock?.(state) ?? null;
  return targetsOf(rules, state, move.from, move.count).includes(move.to) ? after(rules, state, move) : null;
}

/**
 * `7H KS/-/4C AS* 9D`: one pile after another. The cards before a star are face down. `@1` at the end: the stock may still be made again once.
 * For the tutorials, the tests and a round that is kept.
 */
export function parseState(text: string): State {
  const [all, again] = text.split('@');
  const piles = all.split('/').map((pile) => pile.split('*').map((part) => parseCards(part.replace('-', ''))));
  return { piles: piles.map((parts) => parts.flat()), down: piles.map((parts) => (parts.length > 1 ? parts[0].length : 0)), again: Number(again ?? 0) };
}
export const writeState = ({ piles, down, again }: State): string =>
  `${piles.map((pile, i) => (pile.length === 0 ? '-' : down[i] ? `${writeCards(pile.slice(0, down[i]))}*${writeCards(pile.slice(down[i]))}` : writeCards(pile))).join('/')}@${again}`;

/** Whether this text is one that `writeState` gives for a round on so many piles: no part is missing, and each card of the pack is there once. */
export function isWhole(text: string, piles: number): boolean {
  const state = parseState(text);
  const cards = new Set(state.piles.flat());
  return state.piles.length === piles && cards.size === PACK.length && PACK.every((card) => cards.has(card)) && writeState(state) === text;
}

/** `3.1.12`, or `s` for the stock. */
export function readMove(text: string): Move | null {
  if (text === 's') return 'stock';
  const [from, count, to] = text.split('.').map(Number);
  return from >= 0 && count > 0 && to >= 0 ? { from, count, to } : null;
}
