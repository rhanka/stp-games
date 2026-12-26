import { empty, groups, other, total, won, type Counts, type MapOfSea } from './rules.ts';

export const ranks = { full: 0, limit: 0, only: 0, all: 0, needed: 1, crossing: 1, pair: 1, cut: 2, exit: 2 };
export interface Step {
  rule: keyof typeof ranks;
  edge: number;
  why: number[];
  low: number;
  high: number;
}

/** Tighten one interval. No speculative moves. */
function next(map: MapOfSea, low: number[], high: number[]): Step | null {
  const { islands, edges } = map;
  const left = islands.map(i => i.need - total(i, low));
  for (const [i, island] of islands.entries()) {
    const spare = total(island, high) - island.need;
    const open = island.edges.filter(e => low[e] < high[e]);
    for (const edge of open) {
      const room = high[edge] - low[edge];
      const step = { edge, why: [i], low: low[edge], high: high[edge] };
      if (room > left[i]) return { ...step, rule: left[i] ? 'limit' : 'full', high: low[edge] + left[i] };
      if (room > spare && !spare) return { ...step, rule: open.length === 1 ? 'only' : 'all', low: high[edge] };
    }
  }
  for (const [edge, { crosses }] of edges.entries()) {
    const j = crosses.find(e => low[e]);
    if (high[edge] && j !== undefined) return { edge, rule: 'crossing', low: 0, high: 0, why: [edges[j].a, edges[j].b] };
  }
  for (const [i, island] of islands.entries()) {
    const spare = total(island, high) - island.need;
    for (const edge of island.edges) if (high[edge] - low[edge] > spare)
      return { rule: 'needed', edge, low: high[edge] - spare, high: high[edge], why: [i] };
  }
  const parts = groups(map, low);
  if (parts.length === 1) return null;
  for (const why of parts) {
    const exits = why.flatMap(i => islands[i].edges.filter(e => high[e] && !why.includes(other(edges[e], i))));
    if (exits.length === 1) {
      const edge = exits[0];
      return { edge, low: 1, high: high[edge], rule: 'exit', why };
    }
  }
  // If both ends used their last places here, could anybody still get out?
  for (const [edge, { a, b }] of edges.entries()) {
    if (low[edge] === high[edge] || left[a] !== left[b]) continue;
    const why = parts.filter(p => p.includes(a) || p.includes(b)).flat();
    if (why.length === islands.length || why.some(i => i !== a && i !== b && left[i])) continue;
    const cap = low[edge] + left[a] - 1;
    if (cap < high[edge]) return { edge, low: low[edge], high: cap, why, rule: why.length === 2 && left[a] === 1 ? 'pair' : 'cut' };
  }
  return null;
}

export function solve(map: MapOfSea, values: Counts = empty(map)) {
  const low = values.slice(), high = low.map(() => 2);
  const steps: Step[] = [];
  let rank = 0;
  while (low.every((v, e) => v <= high[e] && (!v || !map.edges[e].crosses.some(j => low[j]))) &&
    map.islands.every(i => total(i, low) <= i.need && i.need <= total(i, high))) {
    if (won(map, low)) return { done: true, steps, rank, low };
    const step = next(map, low, high);
    if (!step) break;
    rank = Math.max(rank, ranks[step.rule]);
    steps.push(step);
    low[step.edge] = step.low;
    high[step.edge] = step.high;
  }
  return { done: false, steps, rank, low };
}

/** Independent enumeration, stopping at two. Earlier islands are settled for good. */
export function solutions(map: MapOfSea): number {
  if (map.islands.reduce((sum, i) => sum + i.need, 0) % 2) return 0;
  const values = empty(map);
  let found = 0;
  function visit(i: number, slot: number): void {
    if (i === map.islands.length) {
      if (won(map, values)) found++;
      return;
    }
    const island = map.islands[i];
    const left = island.need - total(island, values);
    if (left < 0 || left > 2 * (island.edges.length - slot)) return;
    if (!left) return visit(i + 1, 0);
    const e = island.edges[slot];
    const { a, crosses } = map.edges[e];
    if (a !== i || crosses.some(j => values[j])) return visit(i, slot + 1);
    for (let v = 0; v <= Math.min(left, 2) && found < 2; v++) {
      values[e] = v;
      visit(i, slot + 1);
    }
    values[e] = 0;
  }
  visit(0, 0);
  return found;
}
