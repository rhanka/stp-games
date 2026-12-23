/** One cat in each row, in each column and in each garden, and never two side by side: how a village is read, and how the cats are found. */
import { bit, linesOf, type Masks, narrow, type Puzzle, type Rule, type Step, turned } from '../../grids/logic';
import { texts } from './texts';

export const NONE = 0;
export const CAT = 1;
const [OFF, ON] = [bit(NONE), bit(CAT)];

export interface Village extends Puzzle {
  /** The garden of each cell, from 0. */
  readonly garden: readonly number[];
  /** Rows, columns, then gardens: their cells. */
  readonly parts: readonly (readonly number[])[];
  /** For each cell, those where there is no cat once there is one here. */
  readonly seen: readonly (readonly number[])[];
}

/** `a` to `h`: the garden of a cell; in capitals, the home of its cat. */
export function readVillage(text: string, way = 0): Village {
  const side = Math.sqrt(text.length);
  const signs = turned(side, [...text], way);
  const garden = signs.map((sign) => sign.toLowerCase().charCodeAt(0) - 97);
  const parts = [...linesOf(side, side), ...Array.from({ length: side }, (_, own) => garden.flatMap((one, at) => (one === own ? [at] : [])))];
  const seen = garden.map((own, at) => garden.flatMap((other, cell) => {
    const [across, down] = [Math.abs((cell % side) - (at % side)), Math.abs(Math.floor(cell / side) - Math.floor(at / side))];
    return cell !== at && (across === 0 || down === 0 || other === own || (across === 1 && down === 1)) ? [cell] : [];
  }));
  return { columns: side, rows: side, solution: signs.map((sign) => (sign < 'a' ? CAT : NONE)), garden, parts, seen };
}

export const isRight = ({ parts }: Village, values: ArrayLike<number>, part: number): boolean => {
  let cats = 0;
  for (const at of parts[part]) if (values[at] === CAT) cats++;
  return cats === 1;
};

type Kind = 'row' | 'column' | 'garden';
const kindOf = (side: number, part: number): Kind => (part < side ? 'row' : part < 2 * side ? 'column' : 'garden');

/** Two cats that cannot live so, or a garden with no place left. */
export function faultIn({ columns, garden, parts, seen }: Village, values: ArrayLike<number>): { cells?: number[]; parts?: number[]; text: string } | null {
  for (let at = 0; at < garden.length; at++) {
    if (values[at] !== CAT) continue;
    for (const other of seen[at]) {
      if (other < at || values[other] !== CAT) continue;
      const { bad } = texts;
      const text = other % columns === at % columns ? bad.column : Math.floor(other / columns) === Math.floor(at / columns) ? bad.row : garden[at] === garden[other] ? bad.garden : bad.touch;
      return { cells: [at, other], text };
    }
  }
  const full = parts.findIndex((cells) => cells.every((at) => values[at] === NONE));
  return full < 0 ? null : { parts: [full], cells: [...parts[full]], text: texts.bad.none[kindOf(columns, full)] };
}

const openOf = (masks: Masks, cells: readonly number[]) => cells.filter((at) => masks[at] & ON);
const isFound = (masks: Masks, cells: readonly number[]) => cells.some((at) => masks[at] === ON);
const crossed = (masks: Masks, cells: Iterable<number>) => narrow(masks, Array.from(cells, (at) => [at, OFF] as const));

const { why } = texts;

/** The cats that are there close the cells that they see. */
const around: Rule<Village> = {
  name: 'around', level: 0, silent: true,
  find({ seen }, masks) {
    for (let at = 0; at < masks.length; at++) {
      const cells = masks[at] === ON && crossed(masks, seen[at].filter((other) => masks[other] !== ON));
      if (cells) return { cells, why: [at], text: '' };
    }
    return null;
  },
};

const last: Rule<Village> = {
  name: 'last', level: 0,
  find({ columns, parts }, masks) {
    // A garden is easier to see than a line.
    for (let i = 0; i < parts.length; i++) {
      const part = (i + 2 * columns) % parts.length;
      const open = openOf(masks, parts[part]);
      if (open.length === 1 && masks[open[0]] !== ON) return { cells: [{ at: open[0], mask: ON }], parts: [part], text: why.last[kindOf(columns, part)] };
    }
    return null;
  },
};

/** The step that closes the most cells. */
const best = (steps: Iterable<Step>): Step | null => {
  let most: Step | null = null;
  for (const step of steps) if (!most || step.cells.length > most.cells.length) most = step;
  return most;
};

/** All the places of a garden are in one line: its cat closes the rest of the line. And the other way round. */
const aligned: Rule<Village> = {
  name: 'aligned', level: 1,
  find({ columns, garden, parts }, masks) {
    return best(function* steps(): Generator<Step> {
      for (let part = 0; part < parts.length; part++) {
        if (isFound(masks, parts[part])) continue;
        const open = openOf(masks, parts[part]);
        const own = 2 * columns + garden[open[0]];
        const others = part >= 2 * columns ? [Math.floor(open[0] / columns), columns + (open[0] % columns)] : [own];
        for (const other of others) {
          if (!open.every((at) => parts[other].includes(at))) continue;
          const cells = crossed(masks, parts[other].filter((at) => !open.includes(at)));
          if (cells) yield { cells, why: open, parts: [part], text: part < 2 * columns ? why.inGarden[kindOf(columns, part) as 'row' | 'column'] : why.inLine[kindOf(columns, other) as 'row' | 'column'] };
        }
      }
    }());
  },
};

/** A cat here would see every place of a garden. */
const blocks: Rule<Village> = {
  name: 'blocks', level: 1,
  find({ columns, parts, seen }, masks) {
    return best(function* steps(): Generator<Step> {
      for (let i = 0; i < parts.length; i++) {
        const part = (i + 2 * columns) % parts.length;
        if (isFound(masks, parts[part])) continue;
        const open = openOf(masks, parts[part]);
        // Few places: more of them are hard to follow with the eye.
        if (open.length > 4) continue;
        const cells = crossed(masks, seen[open[0]].filter((at) => !parts[part].includes(at) && open.every((place) => seen[place].includes(at))));
        if (cells) yield { cells, why: open, parts: [part], text: why.blocks[kindOf(columns, part)] };
      }
    }());
  },
};

/** As many gardens as lines: two gardens that hold in two rows take them both, and the other gardens lose them. */
const share = (count: number): Rule<Village> => ({
  name: `share${count}`, level: 2,
  find({ columns, garden, parts }, masks) {
    return best(function* steps(): Generator<Step> {
      const side = columns;
      const rowOf = (at: number) => Math.floor(at / side), columnOf = (at: number) => side + (at % side), gardenOf = (at: number) => 2 * side + garden[at];
      for (const [first, to, kind] of [[2 * side, rowOf, 'rows'], [2 * side, columnOf, 'columns'], [0, gardenOf, 'gardens'], [side, gardenOf, 'gardens']] as const) {
        const spans = Array.from({ length: side }, (_, i) => {
          const part = first + i;
          return isFound(masks, parts[part]) ? null : { part, open: openOf(masks, parts[part]), to: new Set(openOf(masks, parts[part]).map(to)) };
        }).filter((one) => one !== null).filter((one) => one.to.size <= count);
        for (const group of groupsOf(spans, count)) {
          const taken = new Set(group.flatMap((one) => [...one.to]));
          if (taken.size !== count) continue;
          const own = new Set(group.flatMap(({ open }) => open));
          const cells = crossed(masks, [...taken].flatMap((part) => parts[part]).filter((at) => !own.has(at)));
          if (cells) yield { cells, why: [...own], parts: group.map(({ part }) => part), text: why.share[kind](count, first === side) };
        }
      }
    }());
  },
});
function* groupsOf<T>(list: readonly T[], count: number, from = 0): Generator<T[]> {
  if (count === 0) yield [];
  else for (let i = from; i <= list.length - count; i++) for (const rest of groupsOf(list, count - 1, i + 1)) yield [list[i], ...rest];
}

export const RULES: readonly Rule<Village>[] = [around, last, aligned, blocks, share(2), share(3)];
