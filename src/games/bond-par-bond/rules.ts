/**
 * Bond par bond: hop cards played in the right order take the frog over every berry, and exactly to the last stone.
 * The cards of a hand always add up to the length of the crossing: only their order matters.
 */
import { randomInt, shuffled } from '../../core/random';

export type Level = 'a' | 'b' | 'c';
export type Help = 0 | 1 | 2;

export interface Crossing {
  /** The stones are numbered from 1 to `length`; 0 is the bank. */
  readonly length: number;
  readonly hand: readonly number[];
  readonly berries: readonly number[];
}

export interface State {
  readonly crossing: Crossing;
  readonly at: number;
  /** Indexes in the hand, in the order they were played. */
  readonly played: readonly number[];
  readonly eaten: readonly number[];
  readonly help: Help;
  /** Exact landings in a row since the help last changed. */
  readonly streak: number;
}

export interface Hop {
  readonly state: State;
  /** Stones touched one after the other, the departure left out. Empty when the frog stays. */
  readonly path: readonly number[];
  readonly exact: boolean;
  /** `start-counted`: one stone short, because the departure stone was counted as a hop. */
  readonly kind: 'exact' | 'start-counted' | 'other' | 'too-far';
}

export interface Band {
  readonly length: readonly [number, number];
  /** Forward cards, and their values. */
  readonly cards: readonly [number, number];
  readonly values: readonly [number, number];
  /** Cards of one or two steps back. */
  readonly back: number;
  readonly berries: number;
  /** Share of the different orders that take every berry. */
  readonly share: readonly [number, number];
  /** Known to be good: used if the draws find nothing. */
  readonly spare: Crossing;
}

const band = (length: readonly [number, number], cards: readonly [number, number], back: number, values: readonly [number, number], berries: number, share: readonly [number, number], spare: Crossing): Band =>
  ({ length, cards, back, values, berries, share, spare });
const pond = (length: number, hand: readonly number[], berries: readonly number[]): Crossing => ({ length, hand, berries });

/** The crossings of a round, from the easiest: longer ponds, then more cards, then more berries and fewer good orders. */
export const BANDS: Readonly<Record<Level, readonly Band[]>> = {
  a: [
    band([6, 8], [3, 4], 0, [1, 3], 1, [0.3, 0.8], pond(7, [1, 1, 2, 3], [3])),
    band([8, 10], [4, 4], 0, [1, 4], 1, [0.25, 0.7], pond(8, [1, 1, 2, 4], [1])),
    band([10, 10], [4, 4], 0, [1, 4], 1, [0.2, 0.6], pond(10, [1, 2, 3, 4], [6])),
    band([10, 10], [5, 5], 0, [1, 3], 2, [0.1, 0.45], pond(10, [1, 1, 2, 3, 3], [1, 7])),
  ],
  b: [
    band([10, 10], [5, 5], 0, [1, 3], 2, [0.1, 0.45], pond(10, [1, 1, 2, 3, 3], [1, 7])),
    band([14, 16], [5, 5], 0, [1, 5], 2, [0.1, 0.45], pond(15, [1, 3, 3, 4, 4], [8, 11])),
    band([20, 20], [5, 5], 0, [2, 6], 2, [0.08, 0.4], pond(20, [2, 3, 3, 6, 6], [6, 12])),
    band([20, 20], [6, 6], 0, [1, 6], 2, [0.06, 0.3], pond(20, [1, 1, 2, 5, 5, 6], [6, 14])),
    band([20, 20], [6, 6], 0, [1, 6], 3, [0.03, 0.2], pond(20, [2, 2, 2, 4, 4, 6], [2, 4, 10])),
  ],
  c: [
    band([20, 20], [5, 5], 1, [2, 6], 2, [0.05, 0.3], pond(20, [-2, 3, 4, 5, 5, 5], [5, 8])),
    band([20, 20], [6, 6], 1, [1, 6], 3, [0.03, 0.25], pond(20, [-2, 2, 2, 4, 4, 4, 6], [6, 12, 14])),
    band([25, 25], [6, 6], 1, [2, 6], 3, [0.03, 0.2], pond(25, [-1, 2, 4, 5, 5, 5, 5], [5, 16, 20])),
    band([30, 30], [6, 6], 1, [3, 6], 3, [0.02, 0.15], pond(30, [-1, 3, 4, 6, 6, 6, 6], [6, 21, 24])),
  ],
};

/** Number of the different orders of a hand, and of those that stay on the path and land on every berry. */
export function solutions({ length, hand, berries }: Crossing): { orders: number; good: number } {
  const values = [...new Set(hand)];
  const left = values.map((value) => hand.filter((card) => card === value).length);
  let orders = 1;
  for (let i = 2; i <= hand.length; i++) orders *= i;
  for (const count of left) for (let i = 2; i <= count; i++) orders /= i;
  let good = 0;
  const all = (1 << berries.length) - 1;
  const search = (at: number, cards: number, eaten: number) => {
    const berry = berries.indexOf(at);
    if (berry >= 0) eaten |= 1 << berry;
    if (cards === 0) {
      if (eaten === all) good++;
      return;
    }
    for (let i = 0; i < values.length; i++) {
      const next = at + values[i];
      if (left[i] === 0 || next < 0 || next > length) continue;
      left[i]--;
      search(next, cards - 1, eaten);
      left[i]++;
    }
  };
  search(0, hand.length, 0);
  return { orders, good };
}

/** Draws are cheap: the worst seed known needs less than 600. The limit only bounds the time. */
const DRAWS = 4000;

/** A crossing whose share of good orders is inside the band. It is built from one good order, so it always has a solution. There is always one. */
export function makeCrossing(random: () => number, { length: lengths, cards, values, back, berries, share, spare }: Band): Crossing {
  const between = ([low, high]: readonly [number, number]) => low + randomInt(random, high - low + 1);
  for (let draw = 0; draw < DRAWS; draw++) {
    const length = between(lengths);
    const hand = Array.from({ length: between(cards) }, () => between(values));
    for (let i = 0; i < back; i++) hand.push(random() < 0.5 ? -1 : -2);
    if (hand.reduce((sum, card) => sum + card, 0) !== length) continue;
    const order = shuffled(random, hand);
    const stops: number[] = [];
    let at = 0;
    for (const card of order.slice(0, -1)) stops.push((at += card));
    if (stops.some((stop) => stop <= 0 || stop >= length)) continue;
    const places = [...new Set(stops)];
    if (places.length < berries) continue;
    const made = { length, hand: [...hand].sort((a, b) => a - b), berries: shuffled(random, places).slice(0, berries).sort((a, b) => a - b) };
    const { orders, good } = solutions(made);
    if (good / orders >= share[0] && good / orders <= share[1]) return made;
  }
  return spare;
}

export const startCrossing = (crossing: Crossing, help: Help = 1, streak = 0): State => ({ crossing, at: 0, played: [], eaten: [], help, streak });

const helped = (help: Help, streak: number, exact: boolean): Pick<State, 'help' | 'streak'> => {
  if (!exact) return { help: Math.min(2, help + 1) as Help, streak: 0 };
  return streak + 1 < 2 ? { help, streak: streak + 1 } : { help: Math.max(0, help - 1) as Help, streak: 0 };
};

/** Plays a card, whatever stone was pointed at: the frog always lands where the card says. */
export function hop(state: State, card: number, guess: number): Hop {
  const { crossing, at, played, eaten } = state;
  const value = crossing.hand[card];
  if (value === undefined || played.includes(card)) throw new Error('hop: this card is not in the hand');
  const landing = at + value;
  if (landing < 0 || landing > crossing.length) return { state, path: [], exact: false, kind: 'too-far' };
  const step = Math.sign(value);
  const kind = guess === landing ? 'exact' : guess === landing - step ? 'start-counted' : 'other';
  const exact = kind === 'exact';
  return {
    state: {
      ...state,
      at: landing,
      played: [...played, card],
      eaten: crossing.berries.includes(landing) && !eaten.includes(landing) ? [...eaten, landing] : eaten,
      ...helped(state.help, state.streak, exact),
    },
    path: Array.from({ length: Math.abs(value) }, (_, i) => at + step * (i + 1)),
    exact,
    kind,
  };
}

/** Takes the last card back, with the berry it had given. The help stays: it follows the player, not the frog. */
export function undo(state: State): State {
  const played = state.played.slice(0, -1);
  let at = 0;
  const eaten: number[] = [];
  for (const card of played) {
    at += state.crossing.hand[card];
    if (state.crossing.berries.includes(at) && !eaten.includes(at)) eaten.push(at);
  }
  return { ...state, at, played, eaten };
}

export const cardsLeft = ({ crossing, played }: State): number[] => crossing.hand.map((_, card) => card).filter((card) => !played.includes(card));
export const berriesLeft = ({ crossing, eaten }: State): number[] => crossing.berries.filter((berry) => !eaten.includes(berry));
export const isCrossed = (state: State): boolean => state.at === state.crossing.length && berriesLeft(state).length === 0;

/** True when the cards left can still take every berry. */
export function canFinish(state: State): boolean {
  const { crossing, at } = state;
  if (isCrossed(state)) return true;
  // The same question about the rest of the path, with the frog on its bank: a step back can go below it.
  const { hand } = crossing;
  const left = cardsLeft(state);
  const search = (from: number, cards: readonly number[], berries: readonly number[]): boolean => {
    const rest = berries.filter((berry) => berry !== from);
    if (cards.length === 0) return rest.length === 0 && from === crossing.length;
    return cards.some((card, i) => {
      if (cards.findIndex((other) => hand[other] === hand[card]) !== i) return false; // the same value again
      const next = from + hand[card];
      return next >= 0 && next <= crossing.length && search(next, cards.filter((other) => other !== card), rest);
    });
  };
  return search(at, left, berriesLeft(state));
}

/** A berry was jumped over, and no card left can bring the frog back to it. */
export const hasMissed = (state: State): boolean => berriesLeft(state).some((berry) => berry < state.at) && !canFinish(state);

// The round --------------------------------------------------------------------------------------------------------

export interface Evidence { readonly skill: string; readonly tries: number; readonly firstTry: number; readonly help: number }

export interface Tally {
  /** Landings pointed at, and those that were right at once. */
  landings: number;
  exact: number;
  /** Crossings done, and those done without going back. */
  crossed: number;
  straight: number;
  /** Sum of the help at each landing. */
  help: number;
}

export interface Round {
  readonly level: Level;
  readonly crossings: readonly Crossing[];
  index: number;
  state: State;
  readonly tally: Tally;
}

export function createRound(random: () => number, level: Level): Round {
  const crossings: Crossing[] = [];
  for (const place of BANDS[level]) {
    let next = makeCrossing(random, place);
    const before = crossings.at(-1);
    // Never the same hand twice in a row.
    for (let i = 0; i < 20 && before && String(next.hand) === String(before.hand); i++) next = makeCrossing(random, place);
    crossings.push(next);
  }
  return roundOf(level, crossings);
}

/** At the first level, the dots of the cards always stay: the player fills them. */
export const roundOf = (level: Level, crossings: readonly Crossing[]): Round =>
  ({ level, crossings, index: 0, state: startCrossing(crossings[0], level === 'a' ? 2 : 1), tally: { landings: 0, exact: 0, crossed: 0, straight: 0, help: 0 } });

/** What the round showed: counts only. */
export function evidence({ level, tally }: Round): Evidence[] {
  const { landings, exact, crossed, straight } = tally;
  const help = landings ? Math.round(tally.help / landings) : 0;
  return [
    { skill: level === 'a' ? 'skill_number_after' : 'skill_count_on', tries: landings, firstTry: exact, help },
    { skill: 'skill_number_line', tries: landings, firstTry: exact, help },
    { skill: 'skill_add_sense', tries: crossed, firstTry: straight, help },
  ];
}
