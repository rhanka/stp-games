import { countOf } from '../../grids/logic.ts';
import { flow, rotate } from '../../lines/flow.ts';

export const shapes = '.oiltx';
export const base = [0, 1, 5, 3, 7, 15];
export const period = (mask: number) => mask === 15 || !mask ? 1 : mask === 5 || mask === 10 ? 2 : 4;

export interface Garden {
  columns: number;
  rows: number;
  source: number;
  initial: number[];
  fixed: boolean[];
}

/** One rotation digit per occupied square. A capital marks a stone fitting. */
export function read(text: string): Garden {
  const [size, map, turns, spring] = text.split(':');
  const [columns, rows] = size.split('x').map(Number);
  const [x, y] = spring.split(',').map(Number);
  const source = y * columns + x;
  const lines = map.split('/');
  const cells = [...lines.join('')];
  const fixed = cells.map((c) => c === c.toUpperCase() || c === 'x');
  let n = 0;
  const initial = cells.map((c) => {
    const mask = base[shapes.indexOf(c.toLowerCase())];
    if (mask === undefined) throw Error(text);
    return mask ? rotate(mask, Number(turns[n++])) : 0;
  });
  const degree = initial.reduce((sum, mask) => sum + countOf(mask), 0);
  if (lines.length !== rows || lines.some((line) => line.length !== columns) || !/^[0-3]+$/.test(turns) ||
      turns.length !== n || !Number.isInteger(x) || x < 0 || x >= columns ||
      !Number.isInteger(y) || y < 0 || y >= rows || !initial[source] || !fixed[source] ||
      n < 2 || degree !== 2 * (n - 1) || flow(columns, initial.map((m) => m && 15), source).order.length !== n) throw Error(text);
  return { columns, rows, source, initial, fixed };
}

export function turn(g: Garden, ports: readonly number[], at: number, direction = 1): number[] | null {
  if (!ports[at] || g.fixed[at]) return null;
  const next = ports.slice();
  next[at] = rotate(next[at], direction);
  return next;
}

export function won(g: Garden, ports: readonly number[]): boolean {
  const { distance, leaks, order } = flow(g.columns, ports, g.source);
  if (ports.length !== g.initial.length) return false;
  let degree = 0;
  for (let i = 0; i < ports.length; i++) {
    if (!!ports[i] !== !!g.initial[i] || leaks[i] || (ports[i] && distance[i] < 0)) return false;
    degree += countOf(ports[i]);
  }
  return degree === 2 * (order.length - 1);
}
