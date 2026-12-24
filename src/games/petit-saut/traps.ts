/**
 * The obstacles that belong to one world. Each asks for something else than a gap between two carts: wait for a way to open, choose a column, leave
 * a cell in time, let oneself be pushed. All of them are lanes, so the planner of rules.ts proves that they can be crossed; all of them warn before
 * they act; all their periods divide the cycle of the traffic.
 */
import { randomInt, shuffled } from '../../core/random';
import { type Rhythm, sinceStart } from '../../core/rhythm';
import type { Lane, Pace } from './rules';

/**
 * - `gates`: a wall with gates that open and shut. `pads`: leaves that do not move, some of which fold: the column matters.
 * - `rollers`: three rows of a slope, down which balls roll in their groove; `slants`: the same, across the columns. `gusts`: a push by one column.
 * - `waves`: a row that floods as a whole. `cranes`: platforms over the water that go and come back.
 * - `shades`: carpets that fly along the row, over a ground that burns: their shadow goes on, and the hero follows it. `hot`: seconds that
 *   one can stay in the sun. Three rows: a wall with one passage, a row to walk along, a wall with its passage somewhere else. `cells`: the passages. `tumbles`: a light ball that bounces
 *   from one side to the other and strikes only where it lands. `mirrors`: a burning spot that goes over all the columns, one after the other.
 * - `gutters`: a wall with one passage, a gutter that carries the hero sideways, open at its end, and a wall with a passage before that end; `cells`: the
 *   passages, `hot`: seconds of one column. `signs`: four slabs that light one after the other, on the beat of the music: only a lit one carries. `warn`: how
 *   long it pales. `sheets`: washing over three columns that swells, then falls.
 * - `jets`: holes that boil, then spout. `leaps`: a fish over four columns of a river. `bridges`: two drawbridges, one up when the other is down.
 */
export type TrapKind = 'gates' | 'pads' | 'rollers' | 'slants' | 'gusts' | 'waves' | 'cranes' | 'jets' | 'leaps' | 'bridges' | 'shades' | 'tumbles' | 'mirrors' | 'gutters' | 'signs' | 'sheets';

export interface TrapCell {
  /** -1 for the whole row. */
  readonly column: number;
  /** Seconds of its first start. */
  readonly at: number;
}

export interface Trap extends Rhythm {
  readonly kind: TrapKind;
  readonly cells: readonly TrapCell[];
  /** It ends the round where it acts. */
  readonly strikes: boolean;
  /** To the right or to the left: where a gust pushes, where a fish leaps, where a ball drifts. 0 for a ball that rolls straight down. */
  readonly way: 1 | -1 | 0;
  /** The highest row of a slope: the balls wait there before they roll. */
  readonly top: boolean;
}

/** Columns of one leap, and seconds from one to the next. */
export const LEAP = { columns: 4, step: 0.22 } as const;
/** Seconds from one bounce of a ball to the next one, two columns further. */
const TUMBLE = 0.55;
/** Rows of a slope, and seconds by which a ball is felt before and after its own row. */
const SLOPE = 3;
export const BRIM = 0.1;

/**
 * Where the fish of `leaps` is: its column, and how far its leap is, from 0 to 1; null while it swims. It is over each column at the middle of the
 * time when it strikes there.
 */
export function leapAt(trap: Trap, time: number): { column: number; done: number } | null {
  const { cells, way, hot } = trap;
  const [{ column, at }, next] = cells;
  const since = sinceStart(trap, at, time);
  const step = next.at - at;
  const done = since / (hot + step * (cells.length - 1));
  return done < 1 ? { column: column + way * ((since - hot / 2) / step), done } : null;
}

/** Where the ball of `tumbles` is, and its height from 0 to 1; null while it is away. It comes down in the middle of the time when it strikes. */
export function tumbleAt(trap: Trap, time: number): { column: number; lift: number } | null {
  const { cells, way, hot, period } = trap;
  const [{ column, at }, next] = cells;
  const step = next.at - at;
  let along = (sinceStart(trap, at, time) - hot / 2) / step;
  // It comes from beyond the side of the row.
  if (along > cells.length) along -= period / step;
  return along < -1 ? null : { column: column + way * 2 * along, lift: Math.abs(Math.sin(Math.PI * along)) };
}

/** How near the landing in this cell is: from 0, when the ball leaves the ground for it, to 1 as long as it strikes. -1 before that and after. */
export function landingAt(trap: Trap, { at }: TrapCell, time: number): number {
  const step = trap.cells[1].at - trap.cells[0].at;
  const since = sinceStart(trap, at, time);
  if (since < trap.hot) return 1;
  const left = trap.period - since;
  return left < step ? 1 - left / step : -1;
}

/** Where the spot of `mirrors` is, and its size: it grows in the first column before it sets off. Null while there is none. */
export function spotAt(trap: Trap, time: number): { column: number; size: number } | null {
  const { cells, way, warn, hot, period } = trap;
  const [{ column, at }] = cells;
  const last = cells[cells.length - 1].at - at;
  const since = sinceStart(trap, at, time);
  if (period - since < warn) return { column, size: 0.3 + 0.5 * (1 - (period - since) / warn) };
  return since > last + hot ? null : { column: column + way * (cells.length - 1) * Math.min(1, Math.max(0, (since - hot / 2) / last)), size: 1 };
}

/** What one sees of a slab: `lit` from 0 to 1, less and less while it pales; `soon` from 0 to 1 before it lights. */
export function slabAt(trap: Trap, { dive }: { dive: { period: number; at: number; under?: number } | null }, time: number): { lit: number; soon: number } {
  const since = sinceStart(trap, dive!.at, time);
  const left = trap.period - dive!.under! - since;
  return { lit: Math.min(1, Math.max(0, left / trap.warn)), soon: Math.max(0, 1 - (trap.period - since) / trap.warn) };
}

export interface TrapInit {
  pace: Pace;
  haste: number;
  /** From 0 to 1. */
  level: number;
  /** Met for the first time. */
  gentle: boolean;
  /** Two ideas of the world at a time. */
  far?: boolean;
}

/** Rows with a wall that has passages, and what is between them. */
export const isWalled = (trap: Trap | undefined): trap is Trap => trap?.kind === 'shades' || trap?.kind === 'gutters';
/** Columns per second of a gutter. */
export const flowOf = ({ way, hot }: Trap): number => way / hot;
/** One beat of `STEADY` music, before the haste of the town: 64 of them are the cycle. */
const BEAT = 0.375;

const COLUMNS = 9;
/** What an item is moved by, so that its column is its place at the time 0. */
export const OFF = 3;
const COLUMN_LIST = Array.from({ length: COLUMNS }, (_, column) => column);

export function makeTrap(random: () => number, kind: TrapKind, { pace, haste, level, gentle, far = false }: TrapInit): Lane[] {
  const slow = gentle || pace === 'calme';
  const lively = pace === 'vif';
  const way = random() < 0.5 ? 1 : -1;
  const trap = (init: Partial<Trap> & Pick<Trap, 'period'>): Trap => {
    const { period, hot = 0, warn = 0 } = init;
    return { kind, cells: [], strikes: false, way: 0, top: false, ...init, period: period / haste, hot: hot / haste, warn: warn / haste };
  };
  const lane = (more: Partial<Lane>): Lane => ({ kind: 'path', velocity: 0, loop: 18, items: [], ice: false, belt: false, haste, ...more });
  /** Some moment of a period, already in the time of this group. */
  const moment = (period: number) => (random() * period) / haste;
  const some = (count: number, from: readonly number[] = COLUMN_LIST) => shuffled(random, from).slice(0, count);

  switch (kind) {
    case 'gates': {
      const period = slow ? 6 : 4;
      const first = randomInt(random, 2);
      const columns = [first, first + 2 + randomInt(random, 2), first + 5 + randomInt(random, 2)];
      return [lane({ trap: trap({ period, hot: period * (gentle ? 0.4 : 0.5), warn: 1, cells: columns.map((column) => ({ column, at: moment(period) })) }) })];
    }
    case 'pads': {
      const period = slow ? 8 : 6;
      const folding = gentle ? 0 : 0.25 + level * 0.4;
      const items = some(gentle ? 6 : 6 - Math.round(level * 1.5)).map((column) => ({
        at: column + OFF, size: 1.1, cargo: 0 as const, dive: random() < folding ? { period: period / haste, at: moment(period) } : null,
      }));
      return [lane({ kind: 'stream', items, trap: trap({ period }) })];
    }
    case 'rollers':
    case 'slants': {
      const period = slow ? 8 : 6;
      const step = slow ? 0.6 : 0.45;
      const drift = kind === 'slants' ? way : 0;
      const away = drift * (SLOPE - 1);
      const columns = some(gentle ? 2 : 2 + Math.round(level * 2), COLUMN_LIST.filter((column) => column + away >= 0 && column + away < COLUMNS));
      const starts = columns.map(() => moment(period));
      // From the lowest row to the highest one, where a ball is first.
      return Array.from({ length: SLOPE }, (_, i) => {
        const past = SLOPE - 1 - i;
        return lane({
          trap: trap({
            period, hot: step + 2 * BRIM, warn: past === 0 ? 1.4 : 0, strikes: true, way: drift, top: past === 0,
            cells: columns.map((column, n) => ({ column: column + drift * past, at: starts[n] + (past * step - BRIM) / haste })),
          }),
        });
      });
    }
    case 'gusts': {
      const period = slow ? 6 : 4;
      const loop = 16;
      // One slow cart out of two sizes, and a push towards it or away from it.
      const items = [0, loop / 2].map((at, i) => ({ at: at + random() * 2, size: 1.5, cargo: (1 + ((i + randomInt(random, 3)) % 3)) as 1 | 2 | 3, dive: null }));
      return [lane({
        velocity: ((random() < 0.5 ? 1 : -1) * loop * haste) / (slow ? 24 : 12), loop, items,
        trap: trap({ period, hot: 0.8, warn: 1.2, way, cells: [{ column: -1, at: moment(period) }] }),
      })];
    }
    case 'waves': {
      const period = slow ? 8 : 6;
      return Array.from({ length: gentle ? 1 : 1 + randomInt(random, 2) }, () =>
        lane({ trap: trap({ period, hot: 1.1, warn: 1.6, strikes: true, cells: [{ column: -1, at: moment(period) }] }) }));
    }
    case 'cranes': {
      const period = slow ? 12 : 8;
      const loop = 16;
      const from = random() * loop;
      return [lane({
        // Five columns away, then back.
        kind: 'stream', velocity: (way * 10 * haste) / period, loop,
        items: [0, 1, 2].map((i) => ({ at: (from + (i * loop) / 3) % loop, size: 2.5, cargo: 0 as const, dive: null })),
        beat: { kind: 'turns', period: period / haste, at: moment(period) }, trap: trap({ period, way }),
      })];
    }
    case 'jets': {
      const period = slow ? 6 : 4;
      const cells = some(gentle ? 3 : 4 + Math.round(level * 3)).map((column) => ({ column, at: moment(period) }));
      return [lane({ trap: trap({ period, hot: 0.9, warn: 1.3, strikes: true, cells }) })];
    }
    case 'leaps': {
      const period = slow ? 8 : 6;
      const loop = 16;
      const first = randomInt(random, COLUMNS - LEAP.columns + 1);
      const at = moment(period);
      const cells = Array.from({ length: LEAP.columns }, (_, i) => ({ column: way > 0 ? first + i : first + LEAP.columns - 1 - i, at: at + (i * LEAP.step) / haste }));
      const from = random() * loop;
      return [lane({
        kind: 'stream', velocity: ((random() < 0.5 ? 1 : -1) * loop * haste) / (lively && !gentle ? 12 : 24), loop,
        items: [0, 1, 2].map((i) => ({ at: (from + (i * loop) / 3) % loop, size: 3, cargo: 0 as const, dive: null })),
        trap: trap({ period, hot: 0.4, warn: 1.4, strikes: true, way, cells }),
      })];
    }
    case 'shades': {
      const loop = 16;
      const round = slow ? 24 : 12;
      // The way in and the way out, two columns wide: with the shadow, too far for one breath in the sun.
      const away = gentle ? 3 : 3 + randomInt(random, 3);
      const first = randomInt(random, COLUMNS - 1 - away);
      const ways = [first, first + away];
      if (way < 0) ways.reverse();
      return [ways[0], -1, ways[1]].map((open) => {
        const from = random() * loop;
        return lane({
          velocity: (way * loop * haste) / round, loop,
          // Over the row between the walls only: nothing flies in front of who walks there.
          items: open < 0 ? [0, 1, 2].map((i) => ({ at: (from + (i * loop) / 3) % loop, size: 3, cargo: 0 as const, dive: null })) : [], trap: trap({ period: round, hot: slow ? 2.4 : 1.4, cells: open < 0 ? [] : [open, open + 1].map((column) => ({ column, at: 0 })) }),
        });
      });
    }
    case 'tumbles': {
      const period = slow ? 8 : 6;
      const first = randomInt(random, 2);
      const at = moment(period);
      const columns = COLUMN_LIST.filter((column) => column % 2 === first);
      if (way < 0) columns.reverse();
      return [lane({ trap: trap({ period, hot: 0.24, warn: 1.4, strikes: true, way, cells: columns.map((column, i) => ({ column, at: at + (i * TUMBLE) / haste })) }) })];
    }
    case 'mirrors': {
      const period = slow ? 12 : 8;
      const step = period / 2 / (COLUMNS - 1) * 0.9;
      const at = moment(period);
      return [lane({ trap: trap({ period, hot: step + 0.1, warn: 1.4, strikes: true, way, cells: COLUMN_LIST.map((i) => ({ column: way > 0 ? i : COLUMNS - 1 - i, at: at + (i * step) / haste })) }) })];
    }
    case 'gutters': {
      const flow = trap({ period: 6, hot: slow ? 0.8 : 0.45, way });
      const away = gentle ? 3 : 4 + randomInt(random, 2);
      const first = 1 + randomInt(random, COLUMNS - 2 - away);
      const [from, to] = way > 0 ? [first, first + away] : [first + away, first];
      const passage = (column: number, next: number) => lane({ trap: { ...flow, cells: [column, next].map((column) => ({ column, at: 0 })) } });
      const gutter = lane({ kind: 'stream', items: [{ at: first + away / 2 + OFF, size: away + 1, cargo: 0, dive: null }], trap: flow });
      // Further on, one leaves the gutter for a slab that is lit.
      return [passage(from, from + way), gutter, far ? makeTrap(random, 'signs', { pace, haste, level: 0, gentle: false })[0] : passage(to, to - way)];
    }
    case 'signs': {
      const step = (slow ? 4 : 2) * BEAT;
      const start = randomInt(random, 4) * 4 * BEAT;
      // Two of them are lit at any time. A second row goes one step after the first.
      return Array.from({ length: gentle ? 1 : 1 + Math.round(level * random()) }, (_, row) => lane({
        kind: 'stream', trap: trap({ period: 4 * step, warn: (slow ? 2 : 1) * BEAT, way }),
        items: [0, 1, 2, 3].map((i) => ({
          at: (way > 0 ? 1 + 2 * i : 7 - 2 * i) + OFF, size: 2, cargo: 0 as const, dive: { period: (4 * step) / haste, at: (start + (i + row) * step) / haste, under: (2 * step) / haste },
        })),
      }));
    }
    case 'sheets': {
      const places = some(gentle ? 1 : slow ? 2 : 3, [1, 4, 7]);
      const start = randomInt(random, 4);
      return [lane({ trap: trap({
        period: 16 * BEAT, hot: 2 * BEAT, warn: 4 * BEAT, strikes: true,
        cells: places.flatMap((place, i) => [-1, 0, 1].map((side) => ({ column: place + side, at: ((start + i * (slow ? 2 : 1)) * 4 * BEAT) / haste }))),
      }) })];
    }
    case 'bridges': {
      const period = slow ? 8 : 6;
      const at = moment(period);
      const items = [1 + randomInt(random, 2), 6 + randomInt(random, 2)].map((column, i) => ({
        // Both are down for a moment when they change.
        at: column + OFF, size: 3, cargo: 0 as const, dive: { period: period / haste, at: at + (i * period) / 2 / haste, under: (period / 2 - 0.8) / haste },
      }));
      return [lane({ kind: 'stream', items, trap: trap({ period }) })];
    }
  }
}
