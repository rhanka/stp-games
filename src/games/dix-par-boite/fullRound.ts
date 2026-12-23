/** Script of a full day, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import { createRandom } from '../../core/random';
import { AREAS, BUTTONS, type Target, VIEW } from './layout';
import { BOX, give, isDone, type Level, LEVELS, makeDay, open, orderOf, pack, put, receive, startDay, type State, stockOf } from './rules';
import { texts } from './texts';

/** Seconds of play that the script takes at most, with its touches: measured by e2e/plays.unit.ts. */
export const SECONDS = 55;

export interface Tap {
  /** Shares of the canvas. */
  x: number;
  y: number;
  /** Status once the tap has done its work, and the one to wait for before the next tap. */
  says: string;
  then?: string;
}

const customers = (level: Level) => [...LEVELS[level].events].filter((kind) => kind === 'O').length;
export const CUSTOMERS_A_DAY: Readonly<Record<Level, number>> = { 20: customers('20'), 50: customers('50'), 100: customers('100') };

export const middleOf = (target: Target) => {
  const { x, y, width, height } = { ...AREAS, ...BUTTONS }[target];
  return { x: x + width / 2, y: y + height / 2 };
};

/** The next touch of a player who gives as many boxes as tens and as many marbles as ones, from an empty counter. */
export function nextTouch(state: State): Target {
  const order = orderOf(state);
  if (order === null) return 'pack';
  const { stock, counter } = state;
  const boxes = stockOf(order).boxes - counter.boxes;
  const loose = stockOf(order).loose - counter.loose;
  if (loose > stock.loose) return 'open';
  if (boxes > stock.boxes) return 'pack';
  if (boxes > 0) return 'pile';
  return loose >= 5 ? 'five' : loose > 0 ? 'one' : 'give';
}

export function fullRound(seed: number, level: Level): Tap[] {
  const taps: Tap[] = [];
  let state = startDay(makeDay(createRandom(seed), level), LEVELS[level].form, LEVELS[level].hardest);
  while (!isDone(state)) {
    const target = nextTouch(state);
    const { x, y } = middleOf(target);
    const order = orderOf(state);
    const waiting = order === null;
    const tap: Tap = { x: x / VIEW.width, y: y / VIEW.height, says: waiting ? texts.waiting : texts.order(order, state.form) };
    if (target === 'give') {
      tap.says = texts.exact(state.counter, order!);
      state = give(state).state;
    } else if (target === 'pack' || target === 'open') {
      tap.says = target === 'pack' ? texts.packed : texts.opened;
      state = (target === 'pack' ? pack : open)(state)!;
    } else state = put(state, target === 'pile' ? BOX : target === 'five' ? 5 : 1)!;
    if (target === 'give' || waiting) {
      state = receive(state) ?? state;
      const next = orderOf(state);
      tap.then = isDone(state) ? undefined : next === null ? texts.waiting : texts.order(next, state.form);
    }
    taps.push(tap);
  }
  return taps;
}
