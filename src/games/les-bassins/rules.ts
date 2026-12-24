/** Water in basins that share a grid: it fills whole layers, from the bottom. The edges say how many cells of each line hold water. */
import { bit, linesOf, type Masks, narrow, type Puzzle, type Rule, type Step } from '../../grids/logic';
import { texts } from './texts';

export const DRY = 0;
export const WATER = 1;
const [OFF, ON] = [bit(DRY), bit(WATER)];

export interface Ponds extends Puzzle {
  /** The basin of each cell, from 0. */
  readonly basin: readonly number[];
  /** For each cell, those of its basin in the same row: water comes to all of them at once. */
  readonly layer: readonly (readonly number[])[];
  /** For each cell, those of its basin that hold water before it does, itself included; and those that are dry when it is. */
  readonly under: readonly (readonly number[])[];
  readonly above: readonly (readonly number[])[];
  /** Rows, then columns: their cells and how many hold water. */
  readonly lines: readonly (readonly number[])[];
  readonly clues: readonly number[];
}

/** `aabbc...:213`: the basin of each cell, then how many layers of each basin hold water. `mirrored`: seen from the other side. */
export function readPonds(text: string, mirrored = false): Ponds {
  const [letters, levels] = text.split(':');
  const side = Math.sqrt(letters.length);
  const signs = [...letters].map((_, at) => (mirrored ? letters[at - (at % side) + side - 1 - (at % side)] : letters[at]));
  const basin = signs.map((sign) => sign.charCodeAt(0) - 97);
  const rowOf = (at: number) => Math.floor(at / side);
  const own = basin.map((mine) => basin.flatMap((other, at) => (other === mine ? [at] : [])));
  // The rows of each basin, from the bottom.
  const floors = basin.map((_, at) => [...new Set(own[at].map(rowOf))].sort((a, b) => b - a));
  const solution = basin.map((mine, at) => (floors[at].indexOf(rowOf(at)) < Number(levels[mine]) ? WATER : DRY));
  const lines = linesOf(side, side);
  return {
    columns: side, rows: side, solution, basin, lines, clues: lines.map((line) => line.filter((at) => solution[at] === WATER).length),
    layer: own.map((cells, at) => cells.filter((one) => rowOf(one) === rowOf(at))),
    under: own.map((cells, at) => cells.filter((one) => rowOf(one) >= rowOf(at))),
    above: own.map((cells, at) => cells.filter((one) => rowOf(one) <= rowOf(at))),
  };
}

const countIn = (values: ArrayLike<number>, line: readonly number[], value: number) => line.reduce((sum, at) => sum + (values[at] === value ? 1 : 0), 0);
export const wetIn = (values: ArrayLike<number>, line: readonly number[]): number => countIn(values, line, WATER);
export const isRight = ({ lines, clues }: Ponds, values: ArrayLike<number>, part: number): boolean => wetIn(values, lines[part]) === clues[part];

/** Every line with too much water, or with too many dry cells for its number. The words are those of the first one. */
export function faultIn({ rows, lines, clues }: Ponds, values: ArrayLike<number>): { parts: number[]; cells?: number[]; text: string } | null {
  const parts: number[] = [];
  const cells = new Set<number>();
  let text = '';
  lines.forEach((line, part) => {
    const flooded = wetIn(values, line) > clues[part];
    if (!flooded && line.length - countIn(values, line, DRY) >= clues[part]) return;
    parts.push(part);
    if (!flooded) for (const at of line) if (values[at] === DRY) cells.add(at);
    const { row, column, dryRow, dryColumn } = texts.bad;
    text ||= part < rows ? (flooded ? row : dryRow) : flooded ? column : dryColumn;
  });
  if (parts.length === 0) return null;
  return cells.size > 0 ? { parts, cells: [...cells], text } : { parts, text };
}

// Deductions -------------------------------------------------------------------------------------------------------

/** What a line still asks. Each group is what one basin has in it and is not known yet: a layer in a row, some cells from the bottom in a column. */
interface Line { readonly part: number; readonly cells: readonly number[]; readonly left: number; readonly open: number; readonly groups: readonly (readonly number[])[] }
function lineOf({ basin, lines, clues }: Ponds, masks: Masks, part: number): Line {
  const cells = lines[part];
  const groups = new Map<number, number[]>();
  let left = clues[part];
  let open = 0;
  for (const at of cells) {
    if (masks[at] === ON) left--;
    if (masks[at] !== (ON | OFF)) continue;
    open++;
    const group = groups.get(basin[at]);
    // From the bottom of the column.
    if (group) group.unshift(at);
    else groups.set(basin[at], [at]);
  }
  return { part, cells, left, open, groups: [...groups.values()] };
}

type Found = { readonly wet?: readonly number[]; readonly dry?: readonly number[]; readonly text: string };

/** Water in a cell is water in all that is under it, and a dry one is dry above. */
function stepOf({ under, above }: Ponds, masks: Masks, parts: readonly number[], { wet = [], dry = [], text }: Found): Step | null {
  const cells = new Map<number, number>();
  for (const at of wet) for (const one of under[at]) cells.set(one, ON);
  for (const at of dry) for (const one of above[at]) cells.set(one, OFF);
  const changes = narrow(masks, cells);
  return changes && { cells: changes, parts, text };
}
/** The other cells of the line show where to look. */
const withLine = (step: Step | null, line: readonly number[]): Step | null => step && { ...step, why: line.filter((at) => !step.cells.some((cell) => cell.at === at)) };
const worthOf = (step: Step | null) => step?.cells.reduce((sum, { mask }) => sum + (mask === ON ? 3 : 1), 0) ?? 0;

/** A deduction on one line at a time. Of all the lines where it finds something, the one that gives the most. */
function onLines(name: string, level: number, find: (line: Line, isRow: boolean, ponds: Ponds) => Found | null): Rule<Ponds> {
  return {
    name, level,
    find(ponds, masks) {
      let best: Step | null = null;
      for (let part = 0; part < ponds.lines.length; part++) {
        const line = lineOf(ponds, masks, part);
        if (line.open === 0) continue;
        const found = find(line, part < ponds.rows, ponds);
        const step = found && withLine(stepOf(ponds, masks, [part], found), line.cells);
        if (worthOf(step) > worthOf(best)) best = step;
      }
      return best;
    },
  };
}

/** Whether some of these sizes make `total`. */
function makes(sizes: readonly number[], total: number): boolean {
  let sums = 1;
  for (const size of sizes) sums |= sums << size;
  return total >= 0 && (sums & (1 << total)) !== 0;
}

/** Whether a line can still reach its number. */
function canBe(ponds: Ponds, masks: Masks, part: number): boolean {
  const { left, open, groups } = lineOf(ponds, masks, part);
  return left >= 0 && left <= open && (part >= ponds.rows || makes(groups.map(({ length }) => length), left));
}

const { why } = texts;
const side = (isRow: boolean) => (isRow ? 'row' : 'column');
const seen = new Uint16Array(64);

export const RULES: readonly Rule<Ponds>[] = [
  {
    // One layer is level, what is under water is full, and what is above a dry layer is dry.
    name: 'level', level: 0, silent: true,
    find(ponds, masks) {
      for (let at = 0; at < masks.length; at++) {
        const step = masks[at] === ON ? stepOf(ponds, masks, [], { wet: [at], text: '' }) : masks[at] === OFF ? stepOf(ponds, masks, [], { dry: [at], text: '' }) : null;
        if (step) return step;
      }
      return null;
    },
  },
  onLines('full', 0, ({ part, left, groups }, isRow, { clues }) => (left === 0 ? { dry: groups.flat(), text: (clues[part] ? why.full : why.none)[side(isRow)] } : null)),
  onLines('rest', 0, ({ left, open, groups }, isRow) => (left === open ? { wet: groups.flat(), text: why.rest[side(isRow)] } : null)),
  onLines('big', 0, ({ left, groups }, isRow) => {
    const group = isRow && groups.find(({ length }) => length > left);
    return group ? { dry: group, text: why.big(group.length, left) } : null;
  }),
  onLines('needed', 1, ({ left, open, groups }, isRow) => {
    const group = isRow && groups.find(({ length }) => open - length < left);
    return group ? { wet: group, text: why.needed } : null;
  }),
  onLines('least', 1, ({ left, open, groups }, isRow) => {
    const group = !isRow && groups.find(({ length }) => open - length < left);
    return group ? { wet: group.slice(0, left - open + group.length), text: why.least } : null;
  }),
  onLines('most', 1, ({ left, groups }, isRow) => {
    const group = !isRow && groups.find(({ length }) => length > left);
    return group ? { dry: group.slice(left), text: why.most(left) } : null;
  }),
  onLines('sums', 2, ({ left, groups }, isRow, { clues }) => {
    if (!isRow) return null;
    const sizes = groups.map(({ length }) => length);
    const [wet, dry]: [number[], number[]] = [[], []];
    groups.forEach((group, i) => {
      const others = sizes.filter((_, one) => one !== i);
      if (!makes(others, left)) wet.push(...group);
      else if (!makes(others, left - group.length)) dry.push(...group);
    });
    return wet.length + dry.length > 0 && clues ? { wet, dry, text: why.sums(left) } : null;
  }),
  {
    // One layer is tried: a line somewhere could no longer reach its number.
    name: 'tried', level: 2,
    find(ponds, masks) {
      const { columns, rows, lines, layer, under, above } = ponds;
      const trial = seen.subarray(0, masks.length);
      for (let at = masks.length - 1; at >= 0; at--) {
        if (masks[at] !== (ON | OFF) || layer[at][0] !== at) continue;
        for (const [cells, mask] of [[under[at], ON], [above[at], OFF]] as const) {
          trial.set(masks);
          for (const one of cells) trial[one] = mask;
          const touched = new Set(cells.flatMap((one) => [Math.floor(one / columns), rows + (one % columns)]));
          const part = [...touched].find((one) => !canBe(ponds, trial, one));
          if (part === undefined) continue;
          const step = stepOf(ponds, masks, [part], mask === ON ? { dry: [at], text: why.flood[side(part < rows)] } : { wet: [at], text: why.drought[side(part < rows)] });
          if (step) return withLine(step, lines[part]);
        }
      }
      return null;
    },
  },
];
