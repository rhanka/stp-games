/**
 * The obstacles that belong to one world. Each asks for something else than a gap between two carts: wait for a way to open, choose a column, leave
 * a cell in time, let oneself be pushed. All of them are lanes, so the planner of rules.ts proves that they can be crossed; all of them warn before
 * they act; all their periods divide the cycle of the traffic.
 */
import { randomInt, shuffled } from '../../core/random';
import type { Rhythm } from '../../core/rhythm';
import type { Lane, Pace } from './rules';

/**
 * - `gates`: a wall with gates that open and shut. `pads`: leaves that do not move, some of which fold: the column matters.
 * - `stiles`: a hedge with turnstiles, which never move by themselves. A hop against one that is `across` turns it by a quarter, and the next hop goes in; it turns
 *   again behind whoever leaves it, by one side or the other.
 * - `rollers`: three rows of a slope, down which balls roll in their groove; `slants`: the same, across the columns. `gusts`: a push by one column.
 * - `waves`: a row that floods as a whole. `cranes`: platforms over the water that go and come back.
 * - `shades`: carpets that fly along the row, over a ground that burns: their shadow goes on, and the hero follows it. `hot`: seconds that
 *   one can stay in the sun. Three rows: a wall with one passage, a row to walk along, a wall with its passage somewhere else. `cells`: the passages. `tumbles`: a light ball that bounces
 *   from one side to the other and strikes only where it lands. `mirrors`: a burning spot that goes over all the columns, one after the other.
 * - `gutters`: a wall with one passage, a gutter that carries the hero sideways, open at its end, and a wall with a passage before that end; `cells`: the
 *   passages, `hot`: seconds of one column. `signs`: four slabs that light one after the other, on the beat of the music: only a lit one carries. `warn`: how
 *   long it pales. `sheets`: washing over three columns that swells, then falls.
 * - `cogs`: a wheel that carries the hero by one whole column at each tick, then waits. `pendulums`: a weight that sweeps the row, low and fast in the middle,
 *   slow and out of reach at both ends. `cuckoos`: planks that come out of a wall over the void, then go back.
 * - `crates`: a quay with crates, then the water. A hop against a crate pushes it off the quay, and from then on it floats in front and carries for ever; the rest
 *   of the water carries nobody. Two rows, the water is the one at the `top`.
 * - `cracks`: a river under blocks of ice. A thin one cracks at the first step, and is gone for good after `hot` seconds; the thick ones, `cells`, always carry.
 * - `parades`: a long paper animal, two or three rows deep, that crosses with its arches: one walks along under one of them, or waits until it has gone by.
 *   `at`: when its head comes in.
 * - `naps`: a huge beast asleep over one side of three rows. Its lids tremble, then its eyes open: whoever moves on its rows is then blown back by one row, and
 *   nothing worse. `cells`: the columns under it, `hot`: how long it looks, `turned`: when it has run away from a giant.
 * - `mimes`: a yard, then a wall with one passage of two columns, where a big beetle sits. At each step aside in the yard it takes the same one the other way, at the
 *   same time: one leads it away. From the third one on, a stone on the wall stops it on one side. It never moves by itself, hurts nobody, and gives up after a few hops against its wall.
 * - `jets`: holes that boil, then spout. `leaps`: a fish over four columns of a river. `bridges`: two drawbridges, one up when the other is down.
 */
export type TrapKind = 'gates' | 'pads' | 'stiles' | 'rollers' | 'slants' | 'gusts' | 'cracks' | 'waves' | 'cranes' | 'crates' | 'jets' | 'leaps' | 'naps' | 'bridges' | 'parades' | 'shades' | 'tumbles' | 'mirrors' | 'mimes' | 'gutters' | 'signs' | 'sheets' | 'cogs' | 'pendulums' | 'cuckoos';

export interface TrapCell {
  /** -1 for the whole row. */
  readonly column: number;
  /** Seconds of its first start. */
  readonly at: number;
  /** The bar of a turnstile is across the way, or a crate is still on the quay. */
  readonly across?: boolean;
  /** Time of the world when it turned for the last time, was pushed, or ran away. */
  readonly turned?: number;
}

/** The beetle of a passage: it covers its column and the next one. `from`: where it was before its last step, at the time `turned`. */
export interface Mime {
  readonly column: number;
  readonly from: number;
  readonly turned: number;
  /** Column of the stone that it cannot pass, or -1. */
  readonly stone: number;
  /** Hops that the wall has refused. At `WEARY` it yawns and goes away, and the wall sinks: whoever presses at random goes by too. */
  readonly tired: number;
}
export const WEARY = 6;
/** Seconds of its yawn and of its way out: nothing is left of it after that. */
export const LEAVE = 1.6;

export interface Trap extends Rhythm {
  readonly kind: TrapKind;
  readonly cells: readonly TrapCell[];
  /** It ends the round where it acts. */
  readonly strikes: boolean;
  /** To the right or to the left: where a gust pushes, where a fish leaps, where a sleeper looks, where a ball drifts. 0 for a ball that rolls straight down. */
  readonly way: 1 | -1 | 0;
  /** The highest row of a slope, where the balls wait before they roll, of a paper animal, which has the ribbon of its arches there, of a quay: its water, or of a sleeper: its tail. */
  readonly top: boolean;
  readonly mime?: Mime;
}

/** Columns of one leap, and seconds from one to the next. */
export const LEAP = { columns: 4, step: 0.22 } as const;
/** Seconds from one bounce of a ball to the next one, two columns further. */
const TUMBLE = 0.55;
/** Rows of a slope, and seconds by which a ball is felt before and after its own row. */
const SLOPE = 3;
export const BRIM = 0.1;

export interface TrapInit {
  pace: Pace;
  haste: number;
  /** From 0 to 1. */
  level: number;
  /** Met for the first time. */
  gentle: boolean;
  /** Two ideas of the world at a time. */
  far?: boolean;
  /** How many of the kind have come before. */
  past?: number;
}

/** Rows with a wall that has passages, and what is between them. */
export const isWalled = (trap: Trap | undefined): trap is Trap => trap?.kind === 'shades' || trap?.kind === 'gutters' || trap?.kind === 'stiles' || trap?.kind === 'mimes';
/** A giant has left nothing of its hedge, or has made the sleeper run away. */
export const isFlat = (trap: Trap): boolean => (isWalled(trap) && trap.cells.length === 0) || (trap.kind === 'naps' && trap.cells[0].turned !== undefined);
/** The beetle after a step aside of the hero: the same one, the other way, unless the end of the wall or the stone is there. */
export function mimed(mime: Mime, side: number, time: number): Mime {
  const { column, stone } = mime;
  const to = column - Math.sign(side);
  return { ...mime, column: to < 0 || to > COLUMNS - 2 || to === stone || to + 1 === stone ? column : to, from: column, turned: time };
}
/** It sits in the way there. */
export const isMimed = ({ mime, cells }: Trap, column: number): boolean => mime !== undefined && cells.length > 0 && (column === mime.column || column === mime.column + 1);
/** Of the blocks of ice on a river, one that carries for ever. */
export const isThick = ({ cells }: Trap, item: { at: number }): boolean => cells.some(({ column }) => column + OFF === item.at);
/** Seconds that a crate takes to leave the quay, and until it falls into the water: nobody goes after it before. */
export const SHOVE = { slide: 0.35, fall: 0.13 } as const;
export const isSliding = ({ turned = -9 }: TrapCell, time: number): boolean => time >= turned && time < turned + SHOVE.slide;
/** Columns per second of a gutter. */
export const flowOf = ({ way, hot }: Trap): number => way / hot;
/** One beat of `STEADY` music, before the haste of the town: 64 of them are the cycle. */
const BEAT = 0.375;

const COLUMNS = 9;
/** What an item is moved by, so that its column is its place at the time 0. */
export const OFF = 3;
/** The weight of a pendulum: metres from its middle to an end, and from there on it is too high to strike. */
export const SWING = { reach: 4.6, low: 3.4 } as const;
const COLUMN_LIST = Array.from({ length: COLUMNS }, (_, column) => column);

export function makeTrap(random: () => number, kind: TrapKind, { pace, haste, level, gentle, far = false, past = 0 }: TrapInit): Lane[] {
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
    case 'stiles': {
      const first = randomInt(random, gentle ? 4 : 2);
      const columns = gentle ? [first, first + 2 + randomInt(random, 3)] : [first, first + 2 + randomInt(random, 2), first + 5 + randomInt(random, 2)];
      // One is open, one is not: there is always something to choose.
      const [open, shut] = some(2, columns);
      return [lane({ trap: trap({ period: 24, hot: 1, cells: columns.map((column) => ({ column, at: 0, across: column === shut || (column !== open && random() < 0.6) })) }) })];
    }
    case 'crates': {
      const first = randomInt(random, gentle ? 4 : 2);
      const columns = gentle ? [first, first + 2 + randomInt(random, 3)] : [first, first + 2 + randomInt(random, 2), first + 5 + randomInt(random, 2)];
      return [
        lane({ trap: trap({ period: 24, hot: 1, cells: columns.map((column) => ({ column, at: 0, across: true })) }) }),
        lane({ kind: 'stream', trap: trap({ period: 24, hot: 1, top: true }) }),
      ];
    }
    case 'mimes': {
      // Room on both sides: next to the passage, the beetle takes one step at least.
      const column = 1 + randomInt(random, COLUMNS - 3);
      const stone = past < 2 ? -1 : way > 0 ? column + 2 : column - 1;
      const cells = (columns: readonly number[]) => columns.map((at) => ({ column: at, at: 0 }));
      return [
        lane({ trap: trap({ period: 24, hot: 1, cells: cells(COLUMN_LIST) }) }),
        lane({ trap: trap({ period: 24, hot: 1, cells: cells([column, column + 1]), top: true, mime: { column, from: column, turned: -9, stone, tired: 0 } }) }),
      ];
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
    case 'naps': {
      const at = moment(slow ? 6 : 4);
      // The warning is never shorter, however fast the round goes.
      const nap = trap({ period: slow ? 6 : 4, hot: slow ? 1.2 : 1, warn: (gentle ? 1.5 : slow ? 1.2 : 0.8) * haste, way, cells: (way > 0 ? [0, 1] : [COLUMNS - 2, COLUMNS - 1]).map((column) => ({ column, at })) });
      return [0, 1, 2].map((row) => lane({ trap: { ...nap, top: row === 2 } }));
    }
    case 'cracks': {
      const items = COLUMN_LIST.map((column) => ({ at: column + OFF, size: 1, cargo: 0 as const, dive: null }));
      return [lane({ kind: 'stream', items, trap: trap({ period: 24, hot: gentle ? 3.2 : slow ? 2.6 : 1.9, cells: some(gentle ? 3 : 2).map((column) => ({ column, at: 0 })) }) })];
    }
    case 'parades': {
      // Head, bodies and tail, with an arch between two of them; then a little room behind.
      const [loop, speed, arch, sizes] = gentle ? [24, 1, 3.4, [2.5, 2, 2, 1.5]] : slow ? [24, 1, 2.8, [2.5, 2, 2, 2, 1.5]] : [18, 1.5, 2.8, [2.5, 2, 2, 1.5]];
      const from = random() * loop;
      let behind = -sizes[0] / 2;
      const items = sizes.map((size) => {
        const at = (((from - way * (behind + size / 2)) % loop) + loop) % loop;
        behind += size + arch;
        return { at, size, cargo: 0 as const, dive: null };
      });
      // The place of the first item when its nose is at the edge of the row.
      const edge = OFF + (way > 0 ? -0.5 - sizes[0] / 2 : COLUMNS - 0.5 + sizes[0] / 2);
      const rows = gentle ? 2 : slow ? 3 : 2 + Math.round(level * random());
      return Array.from({ length: rows }, (_, i) => lane({
        velocity: way * speed * haste, loop, items,
        trap: trap({ period: loop / speed, hot: 1, warn: 2.4, way, top: i === rows - 1, cells: [{ column: -1, at: ((edge - from) * way) / speed / haste }] }),
      }));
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
    case 'cogs': {
      const period = slow ? 1.5 : 1;
      // Two wheels that turn against each other, as they do in a clock.
      return Array.from({ length: gentle ? 1 : 2 }, (_, i) => lane({ trap: trap({ period, hot: 0.22, warn: 0.45, way: i ? (-way as 1 | -1) : way, cells: [{ column: -1, at: 0 }] }) }));
    }
    case 'pendulums': {
      const period = slow ? 6 : 4;
      const start = moment(period);
      const steps = 48;
      // Where it is at each moment of its swing, while it is low enough.
      const cells = Array.from({ length: steps }, (_, i) => ({ column: (COLUMNS - 1) / 2 + way * SWING.reach * Math.cos((2 * Math.PI * i) / steps), at: start + ((i - 0.5) * period) / steps / haste }))
        .filter(({ column }) => Math.abs(column - (COLUMNS - 1) / 2) < SWING.low);
      return [lane({ trap: trap({ period, hot: period / steps, warn: 0.5, strikes: true, way, cells }) })];
    }
    case 'cuckoos': {
      const period = slow ? 8 : 6;
      const start = moment(period);
      const items = [0, 1, 2, 3].map((i) => ({
        at: 1 + 2 * i + randomInt(random, 2) + OFF, size: 1.4, cargo: 0 as const, dive: { period: period / haste, at: start + ((i % 2) * period) / 2 / haste, under: (period * 0.42) / haste },
      }));
      return [lane({ kind: 'stream', items, trap: trap({ period, warn: 1, way }) })];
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
