/** Four ports in clockwise order, starting at the north. Zero is an empty square. */
export const sides = [1, 2, 4, 8] as const;
export const opposite = (side: number) => ((side << 2) | (side >> 2)) & 15;
export function rotate(mask: number, turns = 1): number {
  const n = turns & 3;
  return ((mask << n) | (mask >> (4 - n))) & 15;
}

export function neighbour(width: number, size: number, at: number, side: number): number {
  const to = at + (side === 1 ? -width : side === 4 ? width : side === 2 ? 1 : -1);
  if (to < 0 || to >= size) return -1;
  if ((side === 2 || side === 8) && Math.floor(at / width) !== Math.floor(to / width)) return -1;
  return to;
}

/** Distance through reciprocal ports (-1 if unreachable), and unmatched ports even on dry pieces. */
export function flow(width: number, ports: readonly number[], source: number, inlet?: number[]) {
  inlet?.fill(0);
  const distance = ports.map(() => -1);
  const leaks = ports.map((mask, at) => {
    let open = 0;
    for (const side of sides) {
      if (!(mask & side)) continue;
      const to = neighbour(width, ports.length, at, side);
      if (to < 0 || !(ports[to] & opposite(side))) open |= side;
    }
    return open;
  });
  const order: number[] = [];
  if (ports[source]) {
    distance[source] = 0;
    order.push(source);
  }
  for (const at of order) for (const side of sides) {
    if (!(ports[at] & ~leaks[at] & side)) continue;
    const to = neighbour(width, ports.length, at, side);
    if (distance[to] >= 0) continue;
    distance[to] = distance[at] + 1;
    if (inlet) inlet[to] = opposite(side);
    order.push(to);
  }
  return { distance, leaks, order };
}
