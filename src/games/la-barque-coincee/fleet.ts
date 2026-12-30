import { VESSELS, type Vessel } from './boat-looks';
import type { Harbour } from './rules';

const short = VESSELS.slice(1, 7), long = VESSELS.slice(7);

/** Same lane, or hull cells with a shared edge at the start of the puzzle. */
export function neighbours(h: Harbour, i: number, j: number): boolean {
  const a = h.boats[i], b = h.boats[j];
  if (a.vertical === b.vertical && a.lane === b.lane) return true;
  const w = h.board.width;
  const start = (boat: typeof a, i: number) => boat.cells.slice(+h.start[i], +h.start[i] + boat.length);
  const second = start(b,j);
  return start(a,i).some(x => second.some(y =>
    Math.abs(x % w - y % w) + Math.abs(Math.floor(x / w) - Math.floor(y / w)) === 1));
}

export function fleet(h: Harbour): Vessel[] {
  let seed = 2166136261;
  for (const tile of h.board.tiles) seed = Math.imul(seed ^ tile.charCodeAt(0), 16777619) >>> 0;
  const linked = h.boats.map((_, i) => h.boats.flatMap((_, j) =>
    i !== j && neighbours(h,i,j) ? [j] : []));
  const order = h.boats.slice(1).map((_, i) => i+1).sort((a,b) => linked[b].length - linked[a].length || a-b);
  const choices = h.boats.map(({ length, letter }) => {
    const pool = length === 2 ? short : long;
    const first = ((seed ^ Math.imul(letter.charCodeAt(0), 0x9e3779b1)) >>> 0) % pool.length;
    return pool.map((_, n) => pool[(first+n) % pool.length]);
  });
  const result: Vessel[] = ['hero'];
  const conflicts = (i: number, type: Vessel) =>
    linked[i].reduce((count, j) => count + Number(result[j] === type), 0);
  // Custom harbours can require more search than the curated boards.
  let remaining = 4096;
  const choose = (index: number): boolean => {
    if (index === order.length) return true;
    const i = order[index];
    for (const type of choices[i]) {
      if (remaining-- <= 0) break;
      if (conflicts(i, type) > 0) continue;
      result[i] = type;
      if (choose(index+1)) return true;
    }
    delete result[i];
    return false;
  };
  if (!choose(0)) {
    for (const i of order) {
      result[i] = choices[i].reduce((best, type) =>
        conflicts(i, type) < conflicts(i, best) ? type : best);
    }
  }
  return result;
}
