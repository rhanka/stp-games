/** Continuous coordinates in square units, starting at the top left corner. */
export interface Point { x: number; y: number }

/**
 * A stroke visits the grid edges in the order the segment crosses them.
 * Keep the last accepted sample outside the board or at a wall, so returning
 * never jumps a gap. At a corner prefer going back, then try either opening.
 */
export function trace(side: number, initial: readonly number[], from: Point, allows: (at: number, tip: number) => boolean) {
  let line = [...initial];
  const cell = ({ x, y }: Point) => Math.floor(y) * side + Math.floor(x);
  return (to: Point): readonly number[] => {
    if (!line.length || !(to.x >= 0 && to.x < side && to.y >= 0 && to.y < side)) return line;
    const dx = to.x - from.x, dy = to.y - from.y;
    const sx = Math.sign(dx), sy = Math.sign(dy);
    let tip = line.at(-1)!;
    const take = (at: number) => {
      const back = line.indexOf(at);
      if (back < 0 && !allows(at, tip)) return false;
      line = back < 0 ? [...line, at] : line.slice(0, back + 1);
      tip = at;
      return true;
    };
    while (tip !== cell(to)) {
      const x = tip % side, y = Math.floor(tip / side);
      const tx = x === Math.floor(to.x) ? Infinity : (x + Number(sx > 0) - from.x) / dx;
      const ty = y === Math.floor(to.y) ? Infinity : (y + Number(sy > 0) - from.y) / dy;
      const across = tip + sx, down = tip + sy * side;
      // A finger grazing a corner can miss it by a fraction of a square.
      const gap = Math.abs(tx - ty) * Math.max(Math.abs(dx), Math.abs(dy));
      const corner = gap < 0.16;
      const previous = line.at(-2);
      const horizontal = corner && (previous === across || previous === down)
        ? previous === across : tx <= ty;
      if (!take(horizontal ? across : down) && !(corner && take(horizontal ? down : across))) {
        from = { x: x + 0.5, y: y + 0.5 };
        return line;
      }
    }
    from = to;
    return line;
  };
}
