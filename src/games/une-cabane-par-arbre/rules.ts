import { linesOf, turned, type Puzzle } from '../../grids/logic.ts';

export const HUT = 1;
export const GRASS = 0;
export interface Glade extends Puzzle {
  readonly given: number[];
  readonly trees: number[];
  readonly sides: number[][];
  readonly near: number[][];
  readonly lines: number[][];
  readonly clues: number[];
}

export function read(text: string, way = 0): Glade {
  const [map, rows, columns] = text.split(':');
  const n = rows.length;
  const original = [...map.replaceAll('/', '')];
  const lines = linesOf(n, n);
  const huts = original.map(c => Number(c === 'h'));
  if (lines.map(line => count(line, huts)).join('') !== rows + columns) throw Error(text);
  const cells = turned(n, original, way);
  const solution = turned(n, huts, way);
  const given = cells.map(c => Number(c === 't'));
  const trees = given.flatMap((tree, at) => tree ? [at] : []);
  const clues = lines.map(line => count(line, solution));
  const near = cells.map((_, at) => cells.flatMap((__, i) =>
    i !== at && Math.abs(i % n - at % n) <= 1 && Math.abs(Math.floor(i / n) - Math.floor(at / n)) <= 1 ? [i] : []));
  const sides = near.map((around, at) => around.filter(i => i % n === at % n || Math.abs(i - at) === 1));
  return { columns: n, rows: n, given, solution, trees, lines, clues, near, sides };
}

type Board = ArrayLike<number>;
export const count = (line: number[], values: Board) => line.reduce((sum, i) => sum + Number(values[i] === HUT), 0);
export const isRight = (p: Glade, values: Board, part: number) => count(p.lines[part], values) === p.clues[part];

/** Match required huts first. An augmenting path can move one to a different
 * tree, but never drops it. Then fill any remaining trees from open cells. */
export function pairs(p: Glade, values: Board): Map<number, number> | null {
  const paired = new Map<number, number>();
  function fit(at: number, seen: Set<number>): boolean {
    for (const tree of p.sides[at]) {
      if (!p.given[tree] || seen.has(tree)) continue;
      seen.add(tree);
      const old = paired.get(tree);
      if (old === undefined || fit(old, seen)) {
        paired.set(tree, at);
        return true;
      }
    }
    return false;
  }
  for (let i = 0; i < values.length; i++) if (values[i] === HUT && !fit(i, new Set())) return null;
  for (let i = 0; i < values.length && paired.size < p.trees.length; i++) {
    if (!p.given[i] && values[i] < 0) fit(i, new Set());
  }
  return paired.size === p.trees.length ? paired : null;
}

export interface Problem {
  kind: 'touch' | 'isolated' | 'full' | 'short' | 'blocked' | 'pairs';
  cells: number[];
  parts?: number[];
}

export function problem(p: Glade, values: Board): Problem | null {
  const huts = p.given.flatMap((_, i) => values[i] === HUT ? [i] : []);
  const touching = huts.filter(i => p.near[i].some(j => values[j] === HUT));
  if (touching.length) return { kind: 'touch', cells: touching };
  const alone = huts.filter(i => p.given[i] || !p.sides[i].some(j => p.given[j]));
  if (alone.length) return { kind: 'isolated', cells: alone };
  for (const [part, line] of p.lines.entries()) {
    if (count(line, values) > p.clues[part]) return { kind: 'full', parts: [part], cells: line.filter(i => values[i] === HUT) };
    const marked = line.filter(i => !p.given[i] && values[i] === GRASS);
    if (line.filter(i => !p.given[i] && values[i] !== GRASS).length < p.clues[part])
      return { kind: 'short', parts: [part], cells: marked };
  }
  for (const tree of p.trees) {
    if (p.sides[tree].every(i => p.given[i] || values[i] === GRASS))
      return { kind: 'blocked', cells: [tree, ...p.sides[tree]] };
  }
  return pairs(p, values) ? null : { kind: 'pairs', cells: [...huts, ...p.trees] };
}

export function isDone(p: Glade, values: Board): boolean {
  return p.lines.every((_, part) => isRight(p, values, part))
    && p.lines.slice(0, p.rows).reduce((total, line) => total + count(line, values), 0) === p.trees.length
    && !problem(p, values);
}
