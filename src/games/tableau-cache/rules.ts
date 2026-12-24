/** Lengths on the edges of a grid: how they are read, and how one goes from them to the picture. */
import { linesOf, type Masks, narrow, type Puzzle, type Rule, type Step } from '../../grids/logic';
import { texts } from './texts';

export const OUT = 0;
export const TILE = 1;

export interface Picture extends Puzzle {
  /** One letter for each cell, `.` for a tile that stays out; then the tone of those. */
  readonly tones: readonly string[];
  readonly ground: string;
  /** Rows, then columns: their cells and their lengths. */
  readonly lines: readonly (readonly number[])[];
  readonly clues: readonly (readonly number[])[];
  readonly index: number;
}

/** Lengths of the runs of tiles, in their order. A line without a tile has none. */
export function runsOf(values: ArrayLike<number>, line: readonly number[]): number[] {
  const runs: number[] = [];
  let length = 0;
  for (const at of line) {
    if (values[at] === TILE) length++;
    else if (length > 0) {
      runs.push(length);
      length = 0;
    }
  }
  if (length > 0) runs.push(length);
  return runs;
}

/** `mirrored`: the grid of a day may be seen from the other side. */
export function readPicture(text: string, mirrored: boolean, index = 0): Picture {
  const [ground, ...rows] = text.split('\n');
  const side = rows.length > 5 ? 10 : 5;
  const tones = Array.from({ length: side }, (_, row) => [...(rows[row] ?? '').padEnd(side, '.')]).flatMap((row) => (mirrored ? row.reverse() : row));
  const solution = tones.map((tone) => (tone === '.' ? OUT : TILE));
  const lines = linesOf(side, side);
  return { columns: side, rows: side, solution, tones, ground, lines, clues: lines.map((line) => runsOf(solution, line)), index };
}

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((value, i) => value === b[i]);
/** The runs of the line are those of its numbers. */
export const isRight = ({ lines, clues }: Picture, values: ArrayLike<number>, line: number): boolean => same(runsOf(values, lines[line]), clues[line]);

/**
 * Every way to lay the runs in a line that agrees with what is known: for each, where its runs start. Nothing comes out of a line that can no
 * longer follow its numbers.
 */
export function waysOf(length: number, clue: readonly number[], known: ArrayLike<number>): number[][] {
  const ways: number[][] = [];
  const starts: number[] = [];
  const lay = (run: number, from: number, rest: number) => {
    if (run === clue.length) {
      for (let i = from; i < length; i++) if (known[i] === 0b10) return;
      ways.push([...starts]);
      return;
    }
    for (let start = from; start + rest <= length; start++) {
      if (start > from && known[start - 1] === 0b10) return;
      const end = start + clue[run];
      let fits = end === length || known[end] !== 0b10;
      for (let i = start; fits && i < end; i++) fits = known[i] !== 0b01;
      if (!fits) continue;
      starts.push(start);
      lay(run + 1, end + 1, rest - clue[run] - 1);
      starts.pop();
    }
  };
  lay(0, 0, clue.reduce((sum, run) => sum + run, 0) + Math.max(0, clue.length - 1));
  return ways;
}

const knownOf = (masks: Masks, line: readonly number[]) => line.map((at) => masks[at]);
const isOpen = (known: readonly number[]) => known.every((mask) => mask === 0b11);

type Find = (line: { cells: readonly number[]; clue: readonly number[]; known: readonly number[]; ways: readonly number[][] }) => { masks: readonly number[]; text: string } | null;

/** A deduction that looks at one line at a time. Of all the lines where it finds something, the one that gives the most. */
function onLines(name: string, level: number, find: Find, silent?: true): Rule<Picture> {
  return {
    name, level, silent,
    find({ lines, clues }, masks) {
      let best: Step | null = null;
      lines.forEach((cells, part) => {
        const known = knownOf(masks, cells);
        if (known.every((mask) => mask !== 0b11)) return;
        const clue = clues[part];
        const ways = waysOf(cells.length, clue, known);
        const found = ways.length > 0 ? find({ cells, clue, known, ways }) : null;
        const changes = found && narrow(masks, cells.map((at, i) => [at, found.masks[i]] as const));
        if (!found || !changes) return;
        // Tiles are worth more than marks.
        const worth = (step: Step | null) => step?.cells.reduce((sum, { mask }) => sum + (mask === 0b10 ? 3 : 1), 0) ?? 0;
        const step: Step = { cells: changes, parts: [part], text: found.text };
        if (worth(step) > worth(best)) best = step;
      });
      return best;
    },
  };
}

/** For each run, the part of the line that it covers wherever it is; and the cells that no run reaches. */
function reach(length: number, clue: readonly number[], ways: readonly number[][]): number[] {
  const masks = Array.from({ length }, () => 0b01);
  clue.forEach((run, i) => {
    const starts = ways.map((way) => way[i]);
    const [first, last] = [Math.min(...starts), Math.max(...starts)];
    for (let at = first; at < last + run; at++) masks[at] = at >= last && at < first + run ? 0b10 : masks[at] | 0b10;
  });
  return masks.map((mask) => (mask === 0b11 || mask === 0b10 || mask === 0b01 ? mask : 0b11));
}

const { why: said } = texts;
export const RULES: readonly Rule<Picture>[] = [
  // Every run is there: the rest stays out.
  onLines('complete', 0, ({ cells, clue, known }) => {
    const runs = runsOf(known.map((mask) => (mask === 0b10 ? TILE : OUT)), cells.map((_, i) => i));
    return same(runs, clue) ? { masks: known.map((mask) => (mask === 0b10 ? mask : 0b01)), text: said.complete } : null;
  }, true),
  onLines('fits', 0, ({ cells, clue, known, ways }) => (isOpen(known) && ways.length === 1 && clue.length > 0
    ? { masks: reach(cells.length, clue, ways), text: clue.length > 1 ? said.fits(clue) : said.whole } : null)),
  onLines('middle', 0, ({ cells, clue, known, ways }) => (isOpen(known) && clue.length === 1 ? { masks: reach(cells.length, clue, ways), text: said.middle(clue[0], cells.length) } : null)),
  onLines('begun', 1, ({ cells, clue, ways }) => (clue.length === 1 ? { masks: reach(cells.length, clue, ways), text: said.begun(clue[0]) } : null)),
  onLines('pushed', 2, ({ cells, clue, known, ways }) => (isOpen(known) ? { masks: reach(cells.length, clue, ways), text: said.pushed(clue) } : null)),
  // Five cells: all the ways are seen at a glance.
  onLines('short', 1, ({ cells, clue, ways }) => (cells.length <= 5 ? { masks: reach(cells.length, clue, ways), text: said.reach(clue) } : null)),
  onLines('reach', 2, ({ cells, clue, ways }) => ({ masks: reach(cells.length, clue, ways), text: said.reach(clue) })),
  onLines('common', 2, ({ cells, clue, ways }) => ({
    masks: cells.map((_, i) => ways.reduce((mask, way) => mask | (way.some((start, run) => i >= start && i < start + clue[run]) ? 0b10 : 0b01), 0)),
    text: said.common(clue),
  })),
];

/** A line that can no longer follow its numbers: because of its tiles, or only because of a cross that the player has put. */
export function faultIn({ lines, clues }: Picture, values: ArrayLike<number>): { parts?: number[]; cells?: number[]; text: string } | null {
  for (let part = 0; part < lines.length; part++) {
    // Nothing is said of a line that has no tile yet, whatever was marked.
    const line = lines[part];
    const known = line.map((at) => (values[at] < 0 ? 0b11 : 1 << values[at]));
    const fits = (masks: readonly number[]) => waysOf(masks.length, clues[part], masks).length > 0;
    if (!known.includes(0b10) || fits(known)) continue;
    if (!fits(known.map((mask) => (mask === 0b01 ? 0b11 : mask)))) return { parts: [part], text: part < lines.length / 2 ? texts.badRow : texts.badColumn };
    // The tiles are right: the cross that is enough to set the line free, or all of them when it takes several.
    const crosses = line.filter((_, i) => known[i] === 0b01);
    const enough = crosses.filter((cross) => fits(known.map((mask, i) => (line[i] === cross ? 0b11 : mask))));
    return { cells: enough.length > 0 ? enough : crosses, text: texts.badCross };
  }
  return null;
}
