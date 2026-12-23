/**
 * Dix par boîte: a stall of marbles, ten to a box. A box can be opened and ten loose marbles can be packed; the tray holds 19
 * loose marbles. Every action gives a new state, or null when it is impossible.
 */
import { randomInt } from '../../core/random';

export type Level = '20' | '50' | '100';
/** How the order is said, from the easiest: with a picture, in digits, in words, ones first, one ten kept as ones. */
export type Form = 1 | 2 | 3 | 4 | 5;
/** The last form in digits. */
const FIGURES = 2;

export interface Stock { readonly boxes: number; readonly loose: number }
export type DayEvent = { readonly kind: 'order' | 'delivery'; readonly n: number };
export interface Day { readonly start: number; readonly events: readonly DayEvent[] }

export interface State {
  readonly stock: Stock;
  readonly counter: Stock;
  readonly events: readonly DayEvent[];
  readonly at: number;
  readonly served: number;
  readonly firstTry: number;
  readonly form: Form;
  readonly hardest: Form;
  /** Orders exact at once in a row since the form last changed. */
  readonly streak: number;
  /** Orders served without the count of the counter. */
  readonly stars: number;
  /** Wrong answers to the present order, then to all of them. */
  readonly misses: number;
  readonly tries: number;
  readonly exchanges: number;
  /** Sum of the forms of the orders served. */
  readonly forms: number;
}

/** `reversed`: 62 for 26. `tens`: the ones are right, not the tens; `ones`: the opposite. */
export type Result = 'exact' | 'reversed' | 'tens' | 'ones' | 'other';

export const BOX = 10;
export const TRAY = 19;
/** After this many wrong answers to an order, the counter is counted for the player, and the order gives no star. */
export const COUNTED = 2;

interface Rule {
  start: readonly [number, number];
  /** Numbers asked for by the first customer, then by the last one: they grow little by little in between. */
  first: readonly [number, number];
  last: readonly [number, number];
  /** What the last customer asks for, when it is not the end of that way: the number that the level promises. */
  end?: readonly [number, number];
  delivery: readonly [number, number];
  /** Marbles in the stall, at most. */
  most: number;
  /** O for an order, D for a delivery. */
  events: string;
  /** Orders that ask for more ones than there are loose marbles. */
  opens: readonly [number, number];
  /** How the first order is said, and the hardest way of the day. */
  form: Form;
  hardest: Form;
  /** Known to be good: used if the draws find nothing. */
  spare: Day;
}
const day = (start: number, events: string, numbers: readonly number[]): Day =>
  ({ start, events: numbers.map((n, i) => ({ kind: events[i] === 'O' ? 'order' : 'delivery', n })) });

const EVENTS = { 20: 'ODODODODODODODODODO', 50: 'OODODODODODODODODO', 100: 'OODODODODODODODO' } as const;
export const LEVELS: Readonly<Record<Level, Rule>> = {
  20: {
    start: [14, 19], first: [3, 8], last: [11, 19], end: [20, 20], delivery: [6, 14], most: 30, events: EVENTS[20], opens: [2, 5], form: 1, hardest: 3,
    spare: day(15, EVENTS[20], [4, 11, 6, 13, 7, 6, 8, 6, 9, 7, 10, 14, 13, 14, 15, 9, 14, 11, 20]),
  },
  50: {
    start: [31, 49], first: [11, 19], last: [42, 49], end: [46, 50], delivery: [13, 49], most: 69, events: EVENTS[50], opens: [3, 6], form: 2, hardest: 4,
    spare: day(48, EVENTS[50], [11, 15, 19, 18, 44, 25, 22, 32, 18, 34, 27, 35, 38, 36, 30, 39, 49, 50]),
  },
  100: {
    start: [52, 89], first: [14, 28], last: [84, 99], end: [100, 100], delivery: [18, 98], most: 109, events: EVENTS[100], opens: [4, 7], form: 3, hardest: 5,
    spare: day(79, EVENTS[100], [18, 26, 48, 45, 52, 51, 36, 62, 50, 63, 73, 69, 94, 84, 87, 100]),
  },
};

/** Numbers that a customer can ask for: `index` goes from 0 to `count` - 1. */
export function ordersAt({ first, last, end }: Pick<Rule, 'first' | 'last' | 'end'>, index: number, count: number): readonly [number, number] {
  if (end && index === count - 1) return end;
  const at = (side: 0 | 1) => Math.round(first[side] + ((last[side] - first[side]) * index) / (count - 1));
  return [at(0), at(1)];
}

/** The pile and the counter have room for ten boxes each. */
const MOST = 109;

/** What a day asks for when each order takes its own tens and ones. Null when it cannot be served. */
export function needs({ start, events }: Day): { opens: number; packs: number; left: number } | null {
  let total = start;
  let opens = 0;
  let packs = 0;
  for (const { kind, n } of events) {
    if (kind === 'order') {
      if (n > total) return null;
      if (n % BOX > total % BOX) opens++;
      total -= n;
    } else {
      if ((total % BOX) + (n % BOX) >= BOX) packs++;
      total += n;
      if (total > MOST) return null;
    }
  }
  return { opens, packs, left: total };
}

const DRAWS = 3000;

/** A day drawn event by event, always with enough marbles for the customer. Null when no number suits. `tens`: the round numbers from here on are good, and above 0 every order asks for more than the one before. */
function drawDay(random: () => number, { start, delivery, most, events, ...rule }: Rule, tens: number): Day | null {
  const count = [...events].filter((kind) => kind === 'O').length;
  const from = start[0] + randomInt(random, start[1] - start[0] + 1);
  const numbers: number[] = [];
  const asked: number[] = [];
  let total = from;
  for (const kind of events) {
    const order = kind === 'O';
    const next = ordersAt(rule, asked.length, count);
    const [low, high] = order ? next : delivery;
    const good: number[] = [];
    for (let n = low; n <= high; n++) {
      if (order ? n <= total && (tens ? n > (asked.at(-1) ?? 0) && (n >= tens || n % BOX > 0) : !asked.includes(n)) : total + n <= most && total + n >= next[0]) good.push(n);
    }
    if (good.length === 0) return null;
    const n = good[randomInt(random, good.length)];
    if (order) asked.push(n);
    total += order ? -n : n;
    numbers.push(n);
  }
  return day(from, events, numbers);
}

/** No number is asked for twice, and the first customer can be served without opening a box. The worst of 50,000 seeds needs 935 random numbers, some fifty draws. */
export function makeDay(random: () => number, level: Level): Day {
  const rule = LEVELS[level];
  for (let draw = 0; draw < DRAWS; draw++) {
    const made = drawDay(random, rule, level === '20' ? 0 : Number(level));
    const need = made && made.events[0].n % BOX <= made.start % BOX ? needs(made) : null;
    if (need && need.opens >= rule.opens[0] && need.opens <= rule.opens[1] && need.packs > 1) return made!;
  }
  return rule.spare;
}

export const stockOf = (n: number): Stock => ({ boxes: Math.floor(n / BOX), loose: n % BOX });
export const total = ({ boxes, loose }: Stock): number => boxes * BOX + loose;
export const startDay = ({ start, events }: Day, form: Form, hardest: Form = 5): State =>
  ({ stock: stockOf(start), counter: { boxes: 0, loose: 0 }, events, at: 0, served: 0, firstTry: 0, form, hardest, streak: 0, stars: 0, misses: 0, tries: 0, exchanges: 0, forms: 0 });

export const isDone = ({ at, events }: State): boolean => at >= events.length;
/** Number asked for now, or null between two customers. */
export const orderOf = ({ at, events }: State): number | null => (events[at]?.kind === 'order' ? events[at].n : null);
/** Form and streak after an order exact at once. */
const risen = ({ form, streak, hardest }: Pick<State, 'form' | 'streak' | 'hardest'>) =>
  (streak === 1 ? { form: Math.min(hardest, form + 1) as Form, streak: 0, hardest } : { form, streak: 1, hardest });
/** The two orders to come, but none that may be said in words: its figures would give it away. */
export function nextOrders({ at, events, misses, ...said }: State): number[] {
  const shown: number[] = [];
  let way: Pick<State, 'form' | 'streak' | 'hardest'> = said;
  for (const { n } of events.slice(at + 1).filter(({ kind }) => kind === 'order').slice(0, 2)) {
    way = misses > 0 && shown.length === 0 ? { ...way, streak: 0 } : risen(way);
    if (way.form > FIGURES) break;
    shown.push(n);
  }
  return shown;
}

const moved = (state: State, stock: Stock, counter: Stock = state.counter): State => ({ ...state, stock, counter });

export function pack(state: State): State | null {
  const { boxes, loose } = state.stock;
  return loose < BOX ? null : { ...moved(state, { boxes: boxes + 1, loose: loose - BOX }), exchanges: state.exchanges + 1 };
}

export function open(state: State): State | null {
  const { boxes, loose } = state.stock;
  return boxes === 0 || loose + BOX > TRAY ? null : { ...moved(state, { boxes: boxes - 1, loose: loose + BOX }), exchanges: state.exchanges + 1 };
}

/** The state before a box was packed or opened. Null when the tray has no room any more, or too few marbles. */
export function undoExchange(state: State, what: 'pack' | 'open'): State | null {
  const before = (what === 'pack' ? open : pack)(state);
  return before && { ...before, exchanges: state.exchanges - 1 };
}

export function put(state: State, count: 10 | 5 | 1): State | null {
  const { stock: { boxes, loose }, counter } = state;
  if (orderOf(state) === null) return null;
  if (count === BOX) return boxes === 0 ? null : moved(state, { boxes: boxes - 1, loose }, { ...counter, boxes: counter.boxes + 1 });
  if (loose < count || counter.loose + count > TRAY) return null;
  return moved(state, { boxes, loose: loose - count }, { ...counter, loose: counter.loose + count });
}

export function takeBack(state: State, what: 'box' | 'loose'): State | null {
  const { stock: { boxes, loose }, counter } = state;
  if (what === 'box') return counter.boxes === 0 ? null : moved(state, { boxes: boxes + 1, loose }, { ...counter, boxes: counter.boxes - 1 });
  return counter.loose === 0 || loose >= TRAY ? null : moved(state, { boxes, loose: loose + 1 }, { ...counter, loose: counter.loose - 1 });
}

export function compare(given: number, asked: number): Result {
  if (given === asked) return 'exact';
  if (Math.floor(given / BOX) === asked % BOX && given % BOX === Math.floor(asked / BOX)) return 'reversed';
  if (given % BOX === asked % BOX) return 'tens';
  if (Math.floor(given / BOX) === Math.floor(asked / BOX)) return 'ones';
  return 'other';
}

/** Gives what is on the counter. A wrong number stays there, to be corrected. */
export function give(state: State): { state: State; result: Result } {
  const asked = orderOf(state);
  if (asked === null) throw new Error('give: no customer');
  const result = compare(total(state.counter), asked);
  const tries = state.tries + 1;
  if (result !== 'exact') {
    // The first miss alone makes the next orders easier to read.
    const form = state.misses === 0 ? (Math.max(1, state.form - 1) as Form) : state.form;
    return { state: { ...state, tries, form, streak: 0, misses: state.misses + 1 }, result };
  }
  const atOnce = state.misses === 0;
  return {
    state: {
      ...state, tries, counter: { boxes: 0, loose: 0 }, at: state.at + 1, served: state.served + 1, firstTry: state.firstTry + (atOnce ? 1 : 0),
      stars: state.stars + (state.misses < COUNTED ? 1 : 0), misses: 0, forms: state.forms + state.form, ...(atOnce ? risen(state) : { streak: 0 }),
    },
    result,
  };
}

/** Takes the delivery in, or null when its loose marbles do not fit on the tray, or when no delivery comes now. */
export function receive(state: State): State | null {
  const event = state.events[state.at];
  if (event?.kind !== 'delivery') return null;
  const { boxes, loose } = stockOf(event.n);
  if (state.stock.loose + loose > TRAY) return null;
  return { ...moved(state, { boxes: state.stock.boxes + boxes, loose: state.stock.loose + loose }), at: state.at + 1 };
}

export interface Evidence { readonly skill: string; readonly tries: number; readonly firstTry: number; readonly help: number }
/** What the day showed: counts only. The picture of the first form is the most help. */
export function evidence({ tries, firstTry, served, exchanges, forms }: State): Evidence[] {
  const mean = served ? forms / served : 0;
  const help = mean <= 1.5 ? 2 : mean < 3.5 ? 1 : 0;
  return [
    { skill: 'skill_tens_ones', tries, firstTry, help },
    { skill: 'skill_read_numbers', tries, firstTry, help },
    { skill: 'skill_exchange_tens', tries: exchanges, firstTry: exchanges, help },
    { skill: 'skill_subtract_sense', tries: served, firstTry, help },
  ];
}
