import { type Grid, neighbours } from './rules.ts';

/**
 * Count edge sets, not colourings. A spool needs one edge, every other square two.
 * Each unfinished chain knows its opposite tip (itself for an untouched square,
 * or a negative pair number for a chain anchored at a spool). This rules out
 * cycles and mismatched joins as soon as they form, even far from the spools.
 */
export function solve({ side, pairs }: Grid, limit = Infinity) {
  const size = side * side;
  const near = Array.from({ length: size }, (_, at) => neighbours(side, at));
  const mate = near.map((_, at) => at);
  const need = mate.map(() => 2);
  const edges = mate.map((): number[] => []);
  pairs.forEach((pair, i) => pair.forEach(at => {
    mate[at] = -1 - i;
    need[at] = 1;
  }));
  let count = 0, branches = 0;
  let answer: number[][] = [];

  function visit(left: number): void {
    if (!left) {
      count++;
      answer = pairs.map(([a, b]) => {
        const path = [a];
        while (path.at(-1) !== b) path.push(edges[path.at(-1)!].find(at => at !== path.at(-2))!);
        return path;
      });
      return;
    }
    let a = -1, ways: number[] = [], best = 5;
    for (let at = 0; at < size; at++) {
      if (!need[at]) continue;
      const x = mate[at];
      const open = near[at].filter(b => need[b] && !edges[at].includes(b) && x !== b && (x >= 0 || mate[b] >= 0 || x === mate[b]));
      if (open.length < need[at]) return;
      const spare = open.length - need[at];
      if (spare < best) {
        best = spare;
        a = at;
        ways = open;
        if (!best) break;
      }
    }
    if (best) branches++;
    // Choose the entire remaining neighbourhood once, without ordering its edges.
    const link = (from: number): void => {
      if (!need[a]) {
        visit(left - waysNeeded);
        return;
      }
      for (let k = from; k <= ways.length - need[a] && count < 2 && branches <= limit; k++) {
        const b = ways[k], x = mate[a], y = mate[b];
        if (x === b || (x < 0 && y < 0 && x !== y)) continue;
        if (x >= 0) mate[x] = y;
        if (y >= 0) mate[y] = x;
        edges[a].push(b);
        edges[b].push(a);
        need[a]--;
        need[b]--;
        link(k + 1);
        need[a]++;
        need[b]++;
        edges[a].pop();
        edges[b].pop();
        if (x >= 0) mate[x] = a;
        if (y >= 0) mate[y] = b;
      }
    };
    const waysNeeded = need[a];
    link(0);
  }
  visit(size - pairs.length);
  return { count, answer, branches, complete: branches <= limit && count < 2 };
}
