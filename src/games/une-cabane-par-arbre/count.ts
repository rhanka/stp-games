import { isDone, type Glade } from './rules.ts';

/** Independent of deductions and of the reference layout. Enumerate row
 * patterns, not pairings. Stop as soon as uniqueness is disproved. */
export function solutions(p: Glade): number {
  const n = p.rows;
  const patterns = p.lines.slice(0, n).map((line, row) => {
    const list: number[] = [];
    for (let mask = 0; mask < 1 << n; mask++) {
      if (mask & (mask << 1)) continue;
      const huts = line.filter((_, x) => mask & (1 << x));
      if (huts.length === p.clues[row] && huts.every(i => !p.given[i] && p.sides[i].some(j => p.given[j]))) list.push(mask);
    }
    return list;
  });
  const left = p.clues.slice(n);
  const values = new Int8Array(n * n);
  let count = 0;
  function visit(row: number, previous: number): void {
    if (row === n) {
      if (isDone(p, values)) count++;
      return;
    }
    for (const mask of patterns[row]) {
      if (mask & (previous | (previous << 1) | (previous >> 1))) continue;
      for (let x = 0; x < n; x++) left[x] -= values[row * n + x] = (mask >> x) & 1;
      if (left.every(k => k >= 0 && k <= Math.ceil((n - row - 1) / 2))) visit(row + 1, mask);
      for (let x = 0; x < n; x++) left[x] += values[row * n + x];
      if (count >= 2) return;
    }
  }
  visit(0, 0);
  return count;
}
