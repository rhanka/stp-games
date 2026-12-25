import { awake, type House } from './rules.ts';

export function weight(mask: number) {
  let count = 0;
  for (; mask; mask &= mask - 1) count++;
  return count;
}

// Eliminate switch columns over GF(2), carrying the presses that made each
// column. Each dependent column gives an independent zero-light combination
// (its newest switch occurs in no earlier combination).
export function solver(h: House) {
  const pivots = new Map<number, { lights: number; presses: number }>();
  const kernel = [0];
  function reduce(lights: number, presses: number) {
    while (lights) {
      const pivot = pivots.get(lights & -lights);
      if (!pivot) break;
      lights ^= pivot.lights;
      presses ^= pivot.presses;
    }
    return { lights, presses };
  }
  for (const i of h.switches) {
    const column = reduce(h.change(i), 1 << i);
    if (column.lights) pivots.set(column.lights & -column.lights, column);
    else kernel.push(...kernel.map(mask => mask ^ column.presses));
  }
  // All answers are this particular solution plus the kernel. Repeats
  // cancel, so the lightest member gives the exact number of touches.
  return (state: number): number[] | null => {
    if (!Number.isInteger(state) || state < 0 || state >= 2 ** h.board.tiles.length) return null;
    const { lights, presses } = reduce(state, 0);
    if (lights) return null;
    let best = presses;
    for (const mask of kernel) {
      const other = presses ^ mask;
      if (weight(other) < weight(best)) best = other;
    }
    return h.switches.filter(i => awake(best, i));
  };
}
