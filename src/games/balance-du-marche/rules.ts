/**
 * La balance du marché: what is each fruit worth? The scales only say which pan is heavier. The player chooses what to weigh, then writes the tags.
 * Every stall has a proof: fruit after fruit, a weighing that balances and holds nothing else that is unknown. The hint shows its next one.
 */
import { randomInt, shuffled } from '../../core/random';

export type Level = 'facile' | 'moyen' | 'difficile';
export type Side = 'left' | 'right';
/** A fruit of the stall, by its place, or a weight, by its place too. */
export interface Thing { readonly kind: 'fruit' | 'weight'; readonly index: number }

export interface Stall {
  /** What each fruit weighs: whole numbers. */
  readonly fruits: readonly number[];
  /** What is written on each weight; there is one of each. */
  readonly weights: readonly number[];
}
export interface Pans { readonly left: readonly Thing[]; readonly right: readonly Thing[] }
/** A weighing that finds a fruit, `alike` of them together. */
export interface Weighing extends Pans { readonly fruit: number; readonly alike: number }

export interface State {
  readonly stalls: readonly Stall[];
  readonly at: number;
  readonly pans: Pans;
  /** The numbers on the tags, right or wrong, and those that are known to be right. */
  readonly tags: readonly (number | null)[];
  readonly known: readonly boolean[];
  /** The weighings that balanced at this stall, the last one at the end. */
  readonly notes: readonly Pans[];
  /** Wrong tags at this stall, then stars: stalls with one at most, and without help. */
  readonly misses: number;
  readonly stars: number;
}

/** Fruits of one sort on the scales, things on one pan, and the highest number of a tag. */
export const COPIES = 3;
export const ROOM = 5;
export const MOST = 20;
export const STALLS = 4;
/** Wrong tags at a stall that still leave its star: the first one is a try. */
export const FREE = 1;

const EMPTY: Pans = { left: [], right: [] };
const valueOf = ({ fruits, weights }: Stall, { kind, index }: Thing) => (kind === 'fruit' ? fruits : weights)[index];
const weigh = (stall: Stall, pan: readonly Thing[]) => pan.reduce((sum, thing) => sum + valueOf(stall, thing), 0);
export const isSame = (a: Thing, b: Thing) => a.kind === b.kind && a.index === b.index;
const countOf = ({ left, right }: Pans, thing: Thing) => [...left, ...right].filter((other) => isSame(other, thing)).length;

/** The heavier side, or null when they are level. */
export function leans(stall: Stall, { left, right }: Pans): Side | null {
  const more = weigh(stall, left) - weigh(stall, right);
  return more === 0 ? null : more > 0 ? 'left' : 'right';
}

// The proof -------------------------------------------------------------------------------------------------------

/** What a weighing asks to understand: something on the pan of the fruit too, then other fruits or alike ones. */
export const usesBothPans = ({ left, alike }: Pick<Weighing, 'left' | 'alike'>) => left.length > alike;
export const usesFruits = ({ left, right, alike }: Pans & Pick<Weighing, 'alike'>) => alike > 1 || [...left.slice(alike), ...right].some(({ kind }) => kind === 'fruit');
/** The simplest idea first: a sum of weights, then a difference, then fruits; then the fewest things. */
const effort = (weighing: Pans & Pick<Weighing, 'alike'>) => weighing.left.length + weighing.right.length + (usesBothPans(weighing) ? 10 : 0) + (usesFruits(weighing) ? 20 : 0);

/** The simplest weighing that finds one more fruit, or null when none does. */
export function nextWeighing(stall: Stall, known: readonly boolean[]): Weighing | null {
  const weights = stall.weights.map((_, index): Thing => ({ kind: 'weight', index }));
  const others = known.flatMap((is, index): Thing[] => (is ? [{ kind: 'fruit', index }] : []));
  let best: Weighing | null = null;
  let least = Infinity;
  /** Lays `things` from this place on, on either pan or beside them, until the right one no longer lacks `missing`. */
  const lay = (things: readonly Thing[], at: number, missing: number, now: { left: Thing[]; right: Thing[]; fruit: number; alike: number }) => {
    if (now.left.length + now.right.length >= least) return;
    if (missing === 0) {
      const cost = effort(now);
      if (cost < least) [best, least] = [{ ...now, left: [...now.left], right: [...now.right] }, cost];
      return;
    }
    if (at === things.length) return;
    lay(things, at + 1, missing, now);
    const thing = things[at];
    const value = valueOf(stall, thing);
    for (const side of ['right', 'left'] as const) {
      const pan = now[side];
      const most = Math.min(thing.kind === 'weight' ? 1 : COPIES, ROOM - pan.length);
      for (let count = 1; count <= most; count++) {
        pan.push(thing);
        lay(things, at + 1, missing + (side === 'left' ? count : -count) * value, now);
      }
      pan.length -= most;
    }
  };
  const find = (things: readonly Thing[], most: number) => known.forEach((is, fruit) => {
    for (let alike = 1; !is && alike <= most; alike++) {
      lay(things, 0, alike * stall.fruits[fruit], { left: Array.from({ length: alike }, () => ({ kind: 'fruit', index: fruit })), right: [], fruit, alike });
    }
  });
  find(weights, 1);
  if (!best) find([...weights, ...others], COPIES);
  return best;
}
/** One weighing for each fruit, in an order that finds them all. A fruit that is known never hides another one, so the nearest one is always a good start. */
export function proofOf(stall: Stall): Weighing[] | null {
  const known = stall.fruits.map(() => false);
  const proof: Weighing[] = [];
  while (known.includes(false)) {
    const next = nextWeighing(stall, known);
    if (!next) return null;
    proof.push(next);
    known[next.fruit] = true;
  }
  return proof;
}

// The stalls ------------------------------------------------------------------------------------------------------

interface Rule {
  /** Fruits at each stall of the round. */
  readonly fruits: readonly number[];
  readonly weights: readonly (readonly number[])[];
  readonly values: readonly [number, number];
  /** Whether the proof of the stall is worth a place in this level. */
  suits(proof: readonly Weighing[]): boolean;
  /** Known to be good: used if the draws find nothing. */
  readonly spare: readonly Stall[];
}
const many = (proof: readonly Weighing[], is: (weighing: Weighing) => boolean) => proof.filter(is).length;
export const LEVELS: Readonly<Record<Level, Rule>> = {
  facile: {
    fruits: [2, 3, 3, 3], weights: [[1, 2, 5, 10]], values: [2, 18],
    suits: (proof) => proof.every((weighing) => !usesBothPans(weighing) && !usesFruits(weighing)) && many(proof, ({ right }) => right.length > 1) > 1,
    spare: [{ fruits: [3, 7], weights: [1, 2, 5, 10] }, { fruits: [6, 11, 2], weights: [1, 2, 5, 10] }, { fruits: [8, 12, 15], weights: [1, 2, 5, 10] }, { fruits: [13, 7, 17], weights: [1, 2, 5, 10] }],
  },
  moyen: {
    fruits: [2, 3, 3, 3], weights: [[1, 3, 9]], values: [2, 13],
    suits: (proof) => many(proof, usesBothPans) > 1 && !proof.some(usesFruits),
    spare: [{ fruits: [2, 8], weights: [1, 3, 9] }, { fruits: [6, 4, 2], weights: [1, 3, 9] }, { fruits: [8, 11, 12], weights: [1, 3, 9] }, { fruits: [5, 7, 10], weights: [1, 3, 9] }],
  },
  difficile: {
    fruits: [3, 3, 4, 4], weights: [[4], [6], [10], [12], [2, 7], [3, 8], [5, 12]], values: [2, 18],
    suits: (proof) => many(proof, usesFruits) >= proof.length - 1 && many(proof, usesBothPans) > 0 && proof.every(({ left, right }) => left.length + right.length > 2),
    spare: [{ fruits: [16, 2, 7], weights: [5, 12] }, { fruits: [4, 13, 5], weights: [3, 8] }, { fruits: [5, 9, 6, 4], weights: [3, 8] }, { fruits: [6, 11, 9, 14], weights: [3, 8] }],
  },
};
const DRAWS = 400;

export function makeRound(random: () => number, level: Level): Stall[] {
  const { fruits, weights, values: [low, high], suits, spare } = LEVELS[level];
  const numbers = Array.from({ length: high - low + 1 }, (_, i) => low + i);
  return fruits.map((count, i) => {
    for (let draw = 0; draw < DRAWS; draw++) {
      // No two fruits weigh the same.
      const stall = { fruits: shuffled(random, numbers).slice(0, count), weights: weights[randomInt(random, weights.length)] };
      const proof = proofOf(stall);
      if (proof && suits(proof)) return stall;
    }
    return spare[i];
  });
}

// The round -------------------------------------------------------------------------------------------------------

const opened = (stalls: readonly Stall[], at: number, stars: number): State => {
  const count = stalls[at]?.fruits.length ?? 0;
  return { stalls, at, stars, pans: EMPTY, tags: Array(count).fill(null), known: Array(count).fill(false), notes: [], misses: 0 };
};
export const startRound = (stalls: readonly Stall[]): State => opened(stalls, 0, 0);
export const isDone = ({ stalls, at }: State): boolean => at === stalls.length;

const isBalance = (stall: Stall, pans: Pans) => pans.left.length > 0 && pans.right.length > 0 && leans(stall, pans) === null;
const written = ({ left, right }: Pans) => [left, right].map((pan) => pan.map(({ kind, index }) => kind[0] + index).sort().join('+')).sort().join('=');
/** Lays the pans, and notes a weighing that balances, once. */
function laid(state: State, pans: Pans): State {
  const isNew = isBalance(state.stalls[state.at], pans) && state.notes.every((note) => written(note) !== written(pans));
  return { ...state, pans, notes: isNew ? [...state.notes, pans] : state.notes };
}

/** How many of a thing are still beside the scales. */
export function leftOf({ pans }: Pick<State, 'pans'>, thing: Thing): number {
  return (thing.kind === 'weight' ? 1 : COPIES) - countOf(pans, thing);
}
/** Null when there is no more of it, or no room on that pan. */
export function put(state: State, thing: Thing, side: Side): State | null {
  if (isDone(state) || valueOf(state.stalls[state.at], thing) === undefined) return null;
  if (leftOf(state, thing) === 0 || state.pans[side].length === ROOM) return null;
  return laid(state, { ...state.pans, [side]: [...state.pans[side], thing] });
}
/** Takes the thing at this place of a pan back to the stall. */
export function take(state: State, side: Side, place: number): State | null {
  if (!state.pans[side][place]) return null;
  return laid(state, { ...state.pans, [side]: state.pans[side].filter((_, i) => i !== place) });
}
export const clear = (state: State): State => ({ ...state, pans: EMPTY });

/** Writes a number on the tag of a fruit. One that is known to be right stays. */
export function tag(state: State, fruit: number, value: number): State | null {
  if (state.known[fruit] !== false || !Number.isInteger(value) || value < 1 || value > MOST) return null;
  return { ...state, tags: state.tags.map((old, i) => (i === fruit ? value : old)) };
}
/** The next stall, once every tag is right. */
export const next = ({ stalls, at, stars, misses }: State): State => opened(stalls, at + 1, stars + (misses <= FREE ? 1 : 0));
/** Compares the tag of a fruit with what it weighs: `leans` as the scales would, the fruit at the left. `ends`: every tag of the stall is right. */
export function check(state: State, fruit: number): { state: State; leans: Side | null; ends: boolean } | null {
  const value = state.tags[fruit];
  if (state.known[fruit] !== false || value === null) return null;
  const more = state.stalls[state.at].fruits[fruit] - value;
  if (more !== 0) return { state: { ...state, misses: state.misses + 1 }, leans: more > 0 ? 'left' : 'right', ends: false };
  const known = state.known.map((is, i) => is || i === fruit);
  return { state: { ...state, known }, leans: null, ends: !known.includes(false) };
}
/** The next weighing of the proof, from what the player knows. */
export const hintOf = (state: State): Weighing | null => (isDone(state) ? null : nextWeighing(state.stalls[state.at], state.known));
/** The one fruit that the scales tell now: they are level, and nothing else on them is unknown. Null when there is none. */
export function told({ stalls, at, pans, known }: State): number | null {
  if (at === stalls.length || !isBalance(stalls[at], pans)) return null;
  const count = (pan: readonly Thing[], fruit: number) => pan.filter(({ kind, index }) => kind === 'fruit' && index === fruit).length;
  const hidden = known.flatMap((is, fruit) => (!is && count(pans.left, fruit) + count(pans.right, fruit) > 0 ? [fruit] : []));
  return hidden.length === 1 && count(pans.left, hidden[0]) !== count(pans.right, hidden[0]) ? hidden[0] : null;
}
/** The scales laid as the next weighing: the stall then gives no star. Scales that tell a fruit already stay as they are, and cost nothing. */
export function help(state: State): State | null {
  if (told(state) !== null) return state;
  const weighing = hintOf(state);
  return weighing && laid({ ...state, misses: state.misses + FREE + 1 }, { left: weighing.left, right: weighing.right });
}

// What is kept ---------------------------------------------------------------------------------------------------

const PLACE = /^[fw]\d$/;
const nameOf = ({ kind, index }: Thing) => kind[0] + index;
const pansTo = ({ left, right }: Pans) => [left, right].map((pan) => pan.map(nameOf).join('.')).join('=');
/** "fruits:weights/...|stall|tags|wrong tags|stars|pans|notes". A tag is a number that is right, "!" and a wrong one, or 0. */
export const save = ({ stalls, at, tags, known, misses, stars, pans, notes }: State): string =>
  [stalls.map(({ fruits, weights }) => `${fruits.join('.')}:${weights.join('.')}`).join('/'), at, tags.map((value, i) => (known[i] ? value : value === null ? 0 : `!${value}`)).join('.'), misses, stars, pansTo(pans), notes.map(pansTo).join('/')].join('|');

const whole = (text: string, low: number, high: number): number | null => (/^\d{1,3}$/.test(text) && Number(text) >= low && Number(text) <= high ? Number(text) : null);
const listOf = (text: string): number[] | null => {
  const numbers = text.split('.').map((part) => whole(part, 1, MOST));
  return numbers.includes(null) ? null : (numbers as number[]);
};
const SETS = Object.values(LEVELS).flatMap(({ weights }) => weights.map((set) => set.join('.')));
/** The round that was kept, played again thing by thing. Null when anything in it is not of a round: nothing is read by halves. */
export function load(text: string): State | null {
  const [market, place, tags, misses, stars, pans, notes, ...more] = text.split('|');
  if (notes === undefined || more.length > 0) return null;
  const stalls: Stall[] = [];
  for (const written of market.split('/')) {
    const [fruits, weights, rest] = written.split(':').map(listOf);
    if (!fruits || !weights || rest !== undefined || fruits.length < 2 || fruits.length > 4 || !SETS.includes(weights.join('.')) || new Set(fruits).size < fruits.length || !proofOf({ fruits, weights })) return null;
    stalls.push({ fruits, weights });
  }
  if (stalls.length > STALLS) return null;
  const at = whole(place, 0, stalls.length - 1);
  const [missed, won] = [whole(misses, 0, 999), whole(stars, 0, at ?? 0)];
  if (at === null || missed === null || won === null) return null;
  const { fruits } = stalls[at];
  const said = tags.split('.');
  const wrong = (tag: string, i: number) => tag[0] === '!' && whole(tag.slice(1), 1, MOST) !== null && Number(tag.slice(1)) !== fruits[i];
  if (said.length !== fruits.length || said.some((tag, i) => tag !== '0' && tag !== String(fruits[i]) && !wrong(tag, i))) return null;
  if (said.some(wrong) && missed === 0) return null;
  const start: State = { ...opened(stalls, at, won), misses: missed, tags: said.map((tag) => Number(tag.replace('!', '')) || null), known: said.map((tag) => tag !== '0' && tag[0] !== '!') };
  const layAll = (state: State, sides: string): State | null => {
    const both = sides.split('=');
    if (both.length !== 2) return null;
    let now: State | null = clear(state);
    for (const [i, side] of (['left', 'right'] as const).entries()) {
      for (const name of both[i] ? both[i].split('.') : []) now = now && PLACE.test(name) ? put(now, { kind: name[0] === 'f' ? 'fruit' : 'weight', index: Number(name[1]) }, side) : null;
    }
    return now;
  };
  // What balances is noted by laying it again: each note must be one, and the pans add none but the last.
  let state: State | null = start;
  const list = notes ? notes.split('/') : [];
  for (const note of list) state = state && layAll(state, note);
  state = state && layAll(state, pans);
  return state && state.notes.map(pansTo).join('/') === notes ? state : null;
}
