/** Some shells in a row, all different. Tries on the sand, with their answers: a pearl for a shell at its place, a pebble for one that is elsewhere. */
import { bit, countOf, isOne, type Masks, narrow, type Puzzle, type Rule, type Step, valueOf } from '../../grids/logic';
import { texts as shared } from '../../grids/texts';
import { texts } from './texts';

/** Rows for the tries of the player, after those that are on the sand. */
export const FREE = 3;

export interface Answer { readonly pearls: number; readonly pebbles: number }
export interface Code extends Puzzle {
  readonly kinds: number;
  readonly code: readonly number[];
  /** Tries that are there from the start, and their answers. */
  readonly tries: number;
  readonly answers: readonly Answer[];
}

export function answerTo(code: ArrayLike<number>, tried: ArrayLike<number>, from = 0): Answer {
  let [pearls, pebbles] = [0, 0];
  for (let i = 0; i < code.length; i++) {
    if (tried[from + i] === code[i]) pearls++;
    else for (let j = 0; j < code.length; j++) if (tried[from + i] === code[j]) pebbles++;
  }
  return { pearls, pebbles };
}

/** `5:bca:dea,abc`: how many kinds, the code, then the tries. `way`: each shell takes the name of another one. */
export function readCode(text: string, way = 0): Code {
  const [count, code, ...tries] = text.split(/[:,]/);
  const kinds = Number(count);
  const shellsOf = (word: string) => [...word].map((sign) => (sign.charCodeAt(0) - 97 + way) % kinds);
  const own = shellsOf(code);
  const known = tries.map(shellsOf);
  return {
    columns: own.length, rows: known.length + FREE, kinds, code: own, tries: known.length, answers: known.map((tried) => answerTo(own, tried)),
    solution: [...known.flat(), ...Array.from({ length: FREE }, () => own).flat()],
    given: [...known.flat().map(() => 1), ...new Array<number>(FREE * own.length).fill(0)],
  };
}

/** The row to fill now: the first that is not full. */
export function rowOf({ columns, rows, tries }: Code, values: ArrayLike<number>): number {
  for (let row = tries; row < rows; row++) for (let i = 0; i < columns; i++) if (values[row * columns + i] < 0) return row;
  return -1;
}

/** The last full row of the player, or -1. */
export function lastRow(code: Code, values: ArrayLike<number>): number {
  const row = rowOf(code, values);
  const last = (row < 0 ? code.rows : row) - 1;
  return last < code.tries ? -1 : last;
}
/** Whether a try of the sand would have the same answer if the last row of the player was the code. */
export function isRight(code: Code, values: ArrayLike<number>, part: number): boolean {
  const row = lastRow(code, values);
  if (row < 0) return false;
  const { columns } = code;
  const own = Array.from({ length: columns }, (_, i) => values[row * columns + i]);
  const { pearls, pebbles } = answerTo(own, code.solution, part * columns);
  return pearls === code.answers[part].pearls && pebbles === code.answers[part].pebbles;
}
/** The answer that lies beside a row, or null. The same object from one frame to the next. */
const answers = new WeakMap<Code, Map<string, Answer>>();
export function answerOf(code: Code, values: ArrayLike<number>, row: number): Answer | null {
  if (row < code.tries) return code.answers[row];
  const { columns } = code;
  let key = '';
  for (let i = 0; i < columns; i++) {
    if (values[row * columns + i] < 0) return null;
    key += values[row * columns + i];
  }
  let known = answers.get(code);
  if (!known) answers.set(code, (known = new Map()));
  let answer = known.get(key);
  if (!answer) known.set(key, (answer = answerTo(code.code, values, row * columns)));
  return answer;
}

/** Every row of shells that are all different. */
const rowsOf = new Map<string, readonly (readonly number[])[]>();
export function allRows(columns: number, kinds: number): readonly (readonly number[])[] {
  const key = `${columns}/${kinds}`;
  let all = rowsOf.get(key);
  if (!all) {
    let rows: number[][] = [[]];
    for (let i = 0; i < columns; i++) rows = rows.flatMap((row) => Array.from({ length: kinds }, (_, kind) => kind).filter((kind) => !row.includes(kind)).map((kind) => [...row, kind]));
    rowsOf.set(key, (all = rows));
  }
  return all;
}

/** The first shell that is found, or -1. */
const kindOf = (cells: Step['cells']) => {
  const found = cells.find(({ mask }) => isOne(mask));
  return found ? valueOf(found.mask) : -1;
};

interface Try extends Answer { readonly row: number; readonly shells: readonly number[] }
/** What is known: the tries that have their answer, those of the player too, and the row to find. */
function readMasks({ columns, rows, tries, code }: Code, masks: Masks): { read: Try[]; first: number } {
  const read: Try[] = [];
  for (let row = 0; row < rows; row++) {
    const cells = Array.from(masks.subarray(row * columns, (row + 1) * columns));
    if (row >= tries && !cells.every(isOne)) return { read, first: row * columns };
    const shells = cells.map(valueOf);
    read.push({ row, shells, ...answerTo(code, shells) });
  }
  return { read, first: -1 };
}
const agrees = ({ shells, pearls, pebbles }: Try, row: readonly number[]) => {
  const answer = answerTo(row, shells);
  return answer.pearls === pearls && answer.pebbles === pebbles;
};

const { why } = texts;
const whole = (columns: number, mask: number) => new Array<number>(columns).fill(mask);

/** A deduction from some tries at a time: what is left of each cell once they are all respected. */
function from(name: string, level: number, count: number, find: (code: Code, tries: readonly Try[], open: readonly number[]) => readonly number[] | null, say: (tries: readonly Try[], kind: number) => string): Rule<Code> {
  return {
    name, level,
    find(code, masks) {
      const { read, first } = readMasks(code, masks);
      if (first < 0) return null;
      const open = Array.from(masks.subarray(first, first + code.columns));
      let best: Step | null = null;
      let most = 0;
      for (const tries of groupsOf(read, Math.min(count, read.length))) {
        const left = find(code, tries, open);
        const cells = left && narrow(masks, left.map((mask, i) => [first + i, mask] as const));
        if (!cells) continue;
        // A shell that is found is worth more than a shell that is ruled out.
        const worth = cells.reduce((sum, { at, mask }) => sum + countOf(masks[at] & ~mask) + (isOne(mask) ? 6 : 0), 0);
        if (worth <= most) continue;
        most = worth;
        best = { cells, why: tries.flatMap(({ row }) => Array.from({ length: code.columns }, (_, i) => row * code.columns + i)), parts: tries.map(({ row }) => row), text: say(tries, kindOf(cells)) };
      }
      return best;
    },
  };
}
function* groupsOf<T>(list: readonly T[], count: number, start = 0): Generator<T[]> {
  if (count === 0) yield [];
  else for (let i = start; i <= list.length - count; i++) for (const rest of groupsOf(list, count - 1, i + 1)) yield [list[i], ...rest];
}
/** What each cell can still be when these tries are respected, with what is known. */
function common({ columns, kinds }: Code, tries: readonly Try[], open: readonly number[]): number[] | null {
  const masks = whole(columns, 0);
  for (const row of allRows(columns, kinds)) {
    if (!row.every((kind, i) => open[i] & bit(kind)) || !tries.every((one) => agrees(one, row))) continue;
    row.forEach((kind, i) => (masks[i] |= bit(kind)));
  }
  return masks[0] ? masks : null;
}
const shellsIn = ({ shells }: Try) => shells.reduce((mask, kind) => mask | bit(kind), 0);

export const RULES: readonly Rule<Code>[] = [
  {
    // The code is on the sand: the rows after it are never filled.
    name: 'solved', level: 0, silent: true,
    find(code, masks) {
      const { read, first } = readMasks(code, masks);
      if (first < 0 || !read.some(({ pearls }) => pearls === code.columns)) return null;
      const cells = narrow(masks, code.code.map((kind, i) => [first + i, bit(kind)] as const));
      return cells && { cells, text: '' };
    },
  },
  {
    // A shell that has its place is nowhere else.
    name: 'once', level: 0, silent: true,
    find(code, masks) {
      const { first } = readMasks(code, masks);
      if (first < 0) return null;
      const open = Array.from(masks.subarray(first, first + code.columns));
      const found = open.filter(isOne).reduce((mask, one) => mask | one, 0);
      const cells = narrow(masks, open.flatMap((mask, i) => (isOne(mask) || isOne(mask & ~found) ? [] : [[first + i, mask & ~found] as const])));
      return cells && { cells, text: '' };
    },
  },
  {
    name: 'only', level: 0,
    find(code, masks) {
      const { first } = readMasks(code, masks);
      if (first < 0) return null;
      const open = Array.from(masks.subarray(first, first + code.columns));
      const found = open.filter(isOne).reduce((mask, one) => mask | one, 0);
      const cells = narrow(masks, open.flatMap((mask, i) => (!isOne(mask) && isOne(mask & ~found) ? [[first + i, mask & ~found] as const] : [])));
      return cells && { cells, text: shared.only };
    },
  },
  from('absent', 0, 1, ({ columns }, [one]) => (one.pearls + one.pebbles === 0 ? whole(columns, ~shellsIn(one)) : null), () => why.absent),
  from('whole', 0, 1, ({ columns }, [one]) => (one.pearls + one.pebbles === columns ? whole(columns, shellsIn(one)) : null), () => why.whole),
  from('nowhere', 0, 1, (_, [one]) => (one.pearls === 0 ? one.shells.map((kind) => ~bit(kind)) : null), () => why.nowhere),
  from('one', 1, 1, common, ([{ pearls, pebbles }], kind) => why.left(why.one(pearls, pebbles), kind)),
  from('two', 1, 2, common, (_, kind) => why.left(why.two, kind)),
  from('three', 2, 3, common, (_, kind) => why.left(why.three, kind)),
  from('all', 2, 9, common, (_, kind) => why.left(why.all, kind)),
];
