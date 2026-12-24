/** A town of houses of all heights. In a street, each height comes once; from the end of a street, a bird counts the roofs that no taller one hides. */
import { bit, countOf, isOne, linesOf, type Masks, narrow, type Puzzle, type Rule, type Step, turnedCell } from '../../grids/logic';
import { texts as shared } from '../../grids/texts';
import { texts } from './texts';

export interface Town extends Puzzle {
  /** The rows, then the columns. */
  readonly lines: readonly (readonly number[])[];
  /** Two for each line, from its first house then from its last one: the roofs in view, or 0 without a bird. */
  readonly birds: readonly number[];
}

/** How many roofs are seen from the first house. A place without a house hides nothing. */
export function seenFrom(heights: Iterable<number>): number {
  let [seen, top] = [0, -1];
  for (const height of heights) if (height > top) {
    seen++;
    top = height;
  }
  return seen;
}
/** The cells as a bird sees them. */
const ordered = <T>(line: readonly T[], end: number): readonly T[] => (end ? [...line].reverse() : line);
/** In the numbers of `parts`: the lines first, then the birds. */
export const birdPart = (columns: number, bird: number) => 2 * columns + bird;

/** `2143…:a3f0`: the heights, then which birds are there, one bit for each. `way`: one of the eight ways to turn it. */
export function readTown(text: string, way = 0): Town {
  const [heights, there] = text.split(':');
  const birds = parseInt(there, 16);
  const side = Math.sqrt(heights.length);
  const own = [...heights].map((sign) => Number(sign) - 1);
  const lines = linesOf(side, side);
  const solution = own.map((_, at) => own[turnedCell(side, at, way)]);
  return {
    columns: side, rows: side, lines, solution,
    birds: lines.flatMap((line) => [0, 1].map((end) => {
      // Where its two first houses come from says which bird it was.
      const seen = ordered(line, end);
      const [first, next] = seen.map((at) => turnedCell(side, at, way));
      const across = Math.abs(next - first) === 1;
      return birds & bit(2 * (across ? Math.floor(first / side) : side + (first % side)) + (next > first ? 0 : 1)) ? seenFrom(seen.map((at) => solution[at])) : 0;
    })),
  };
}

const readLine = (values: ArrayLike<number>, line: readonly number[]) => line.map((at) => values[at]);

export function isRight({ lines, birds }: Town, values: ArrayLike<number>, part: number): boolean {
  const own = readLine(values, lines[part]);
  return own.every((value, i) => value >= 0 && own.indexOf(value) === i) && [0, 1].every((end) => !birds[2 * part + end] || seenFrom(ordered(own, end)) === birds[2 * part + end]);
}

/** Two houses of the same height in a street, or a full street that a bird does not see so. */
export function faultIn({ columns, lines, birds }: Town, values: ArrayLike<number>): { cells: readonly number[]; parts?: number[]; text: string } | null {
  for (const line of lines) {
    const own = readLine(values, line);
    const second = own.findIndex((value, i) => value >= 0 && own.indexOf(value) !== i);
    if (second > 0) return { cells: [line[own.indexOf(own[second])], line[second]], text: texts.bad.twice(own[second] + 1) };
  }
  for (let bird = 0; bird < birds.length; bird++) {
    const line = lines[bird >> 1];
    const own = readLine(values, line);
    if (!birds[bird] || own.some((value) => value < 0)) continue;
    const seen = seenFrom(ordered(own, bird & 1));
    if (seen !== birds[bird]) return { cells: line, parts: [birdPart(columns, bird)], text: texts.bad.view(birds[bird], seen) };
  }
  return null;
}

const { why } = texts;
/** For each bird that counts: its number, its line from where it stands, and what it sees. */
function* birdsOf({ lines, birds }: Town): Generator<{ bird: number; cells: readonly number[]; count: number }> {
  for (let bird = 0; bird < birds.length; bird++) if (birds[bird]) yield { bird, cells: ordered(lines[bird >> 1], bird & 1), count: birds[bird] };
}
const taken = (masks: Masks, line: readonly number[]) => line.reduce((mask, at) => (isOne(masks[at]) ? mask | masks[at] : mask), 0);

/** Every order of a street that the two birds allow: what each house can still be. */
function orders({ birds, columns }: Town, masks: Masks, line: readonly number[], number: number): number[] | null {
  const left = new Array<number>(columns).fill(0);
  const row = new Array<number>(columns).fill(0);
  const ends = [birds[2 * number], birds[2 * number + 1]];
  let any = false;
  const place = (i: number, used: number): void => {
    if (i === columns) {
      if ((ends[0] && seenFrom(row) !== ends[0]) || (ends[1] && seenFrom([...row].reverse()) !== ends[1])) return;
      any = true;
      row.forEach((height, at) => (left[at] |= bit(height)));
      return;
    }
    for (let height = 0; height < columns; height++) {
      if (used & bit(height) || !(masks[line[i]] & bit(height))) continue;
      row[i] = height;
      place(i + 1, used | bit(height));
    }
  };
  place(0, 0);
  return any ? left : null;
}

/** The street that says the most, among those with that many houses to find. */
const street = (name: string, level: number, most: number, say: (birds: readonly number[]) => string): Rule<Town> => ({
  name, level,
  find(town, masks) {
    let best: Step | null = null;
    let worth = 0;
    town.lines.forEach((line, number) => {
      const own = [2 * number, 2 * number + 1].filter((bird) => town.birds[bird]);
      const open = line.filter((at) => !isOne(masks[at])).length;
      if (own.length === 0 || open === 0 || open > most) return;
      const left = orders(town, masks, line, number);
      const cells = left && narrow(masks, left.map((mask, i) => [line[i], mask] as const));
      if (!cells) return;
      const sum = cells.reduce((total, { at, mask }) => total + countOf(masks[at] & ~mask) + (isOne(mask) ? 5 : 0), 0);
      if (sum <= worth) return;
      worth = sum;
      best = { cells, why: line, parts: own.map((bird) => birdPart(town.columns, bird)), text: say(own.map((bird) => town.birds[bird])) };
    });
    return best;
  },
});

export const RULES: readonly Rule<Town>[] = [
  {
    // A height that has its house is nowhere else in the street.
    name: 'once', level: 0, silent: true,
    find({ lines }, masks) {
      for (const line of lines) {
        const known = taken(masks, line);
        const cells = narrow(masks, line.flatMap((at) => (isOne(masks[at]) || isOne(masks[at] & ~known) ? [] : [[at, masks[at] & ~known] as const])));
        if (cells) return { cells, text: '' };
      }
      return null;
    },
  },
  {
    name: 'first', level: 0,
    find(town, masks) {
      for (const { bird, cells: line, count } of birdsOf(town)) {
        const cells = count === 1 && narrow(masks, [[line[0], bit(town.columns - 1)]]);
        if (cells) return { cells, parts: [birdPart(town.columns, bird)], text: why.first };
      }
      return null;
    },
  },
  {
    name: 'stairs', level: 0,
    find(town, masks) {
      for (const { bird, cells: line, count } of birdsOf(town)) {
        const cells = count === town.columns && narrow(masks, line.map((at, i) => [at, bit(i)] as const));
        if (cells) return { cells, parts: [birdPart(town.columns, bird)], text: why.stairs(count) };
      }
      return null;
    },
  },
  {
    name: 'only', level: 0,
    find({ lines }, masks) {
      for (const line of lines) {
        const known = taken(masks, line);
        const at = line.find((one) => !isOne(masks[one]) && isOne(masks[one] & ~known));
        if (at !== undefined) return { cells: [{ at, mask: masks[at] & ~known }], why: line.filter((one) => isOne(masks[one])), text: shared.only };
      }
      return null;
    },
  },
  {
    name: 'place', level: 0,
    find({ lines, columns }, masks) {
      for (const line of lines) {
        for (let height = columns - 1; height >= 0; height--) {
          const open = line.filter((at) => masks[at] & bit(height));
          if (open.length === 1 && !isOne(masks[open[0]])) return { cells: [{ at: open[0], mask: bit(height) }], why: line.filter((at) => at !== open[0]), text: why.place(height + 1) };
        }
      }
      return null;
    },
  },
  {
    // To see three roofs, the tallest one cannot be among the two first houses.
    name: 'slope', level: 1,
    find(town, masks) {
      for (const { bird, cells: line, count } of birdsOf(town)) {
        const cells = count > 1 && narrow(masks, line.map((at, i) => [at, bit(Math.min(town.columns, town.columns - count + 1 + i)) - 1] as const));
        if (cells) return { cells, parts: [birdPart(town.columns, bird)], text: why.slope(count) };
      }
      return null;
    },
  },
  street('end', 1, 3, (birds) => (birds.length > 1 ? why.endBoth : why.end(birds[0]))),
  street('orders', 2, 9, (birds) => (birds.length > 1 ? why.ordersBoth(birds[0], birds[1]) : why.orders(birds[0]))),
];
