export type Paths = readonly (readonly number[])[];
export interface Grid { side: number; pairs: Paths }

/** Two digits per spool, row then column, both from zero. */
export function read(side: number, code: string): Grid {
  const cells = code.match(/../g)!.map(s => Number(s[0]) * side + Number(s[1]));
  return { side, pairs: cells.filter((_, i) => !(i % 2)).map((a, i) => [a, cells[i * 2 + 1]]) };
}

export function neighbours(n: number, at: number): number[] {
  return [at - n, at % n ? at - 1 : -1, at % n < n - 1 ? at + 1 : -1, at + n].filter(b => b >= 0 && b < n * n);
}

export const spool = ({ pairs }: Grid, at: number) => pairs.findIndex(pair => pair.includes(at));
export const joined = ({ pairs }: Grid, paths: Paths, i: number) =>
  paths[i].length > 1 && pairs[i].includes(paths[i].at(-1)!);

export function count(grid: Grid, paths: Paths) {
  let free = grid.side ** 2 - 2 * paths.length;
  let done = 0;
  paths.forEach((path, i) => {
    if (joined(grid, paths, i)) done++;
    free -= Math.max(0, path.length - 1);
  });
  return { done, free: free + done };
}

export function valid(grid: Grid, paths: Paths): boolean {
  const used = new Set<number>();
  return paths.length === grid.pairs.length && paths.every((path, i) => path.every((at, j) => {
    if (used.has(at)) return false;
    used.add(at);
    const pin = spool(grid, at);
    if (!j) return pin === i;
    return neighbours(grid.side, path[j - 1]).includes(at) && (pin < 0 || (pin === i && j === path.length - 1));
  }));
}

export function won(grid: Grid, paths: Paths): boolean {
  const { done, free } = count(grid, paths);
  return done === grid.pairs.length && free === 0 && valid(grid, paths);
}

export function start(grid: Grid, paths: Paths, at: number) {
  const pin = spool(grid, at);
  const i = pin >= 0 ? pin : paths.findIndex(path => path.includes(at));
  if (i < 0) return null;
  return { i, path: pin >= 0 ? [at] : paths[i].slice(0, paths[i].indexOf(at) + 1) };
}

/** Derive cuts from the original position so retracing also mends the other paths. */
export function lay(before: Paths, i: number, line: readonly number[]): Paths {
  return before.map((path, k) => {
    if (i === k) return line.length > 1 ? line : [];
    const cut = path.findIndex(at => line.includes(at));
    return cut < 0 ? path : cut <= 1 ? [] : path.slice(0, cut);
  });
}

export function hint(paths: Paths, answer: Paths) {
  const lines = answer.map((line, i) => paths[i][0] === line.at(-1) ? [...line].reverse() : line);
  const wrong = paths.findIndex((path, i) => path.some((at, j) => at !== lines[i][j]));
  const i = wrong >= 0 ? wrong : paths.findIndex((path, k) => path.length < lines[k].length);
  if (i < 0) return null;
  return { i, wrong: wrong >= 0, line: lines[i] };
}
