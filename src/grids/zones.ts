/** The borders of the zones of a grid, as long straight lines: hedges, shores, walls, and the outline of the zone that a hint speaks of. */
export interface Border {
  /** In cells, from the corner of the first one. */
  readonly column: number;
  readonly row: number;
  readonly long: number;
  readonly across: boolean;
}

/** `parts(a, b)`: whether there is a border between two cells side by side; -1 is outside the grid. */
export function bordersOf(columns: number, rows: number, parts: (a: number, b: number) => boolean): Border[] {
  const at = (column: number, row: number) => (column >= 0 && column < columns && row >= 0 && row < rows ? row * columns + column : -1);
  const borders: Border[] = [];
  for (const across of [true, false]) {
    const [lines, length] = across ? [rows, columns] : [columns, rows];
    for (let line = 0; line <= lines; line++) {
      let long = 0;
      for (let i = 0; i <= length; i++) {
        const here = i < length && (across ? parts(at(i, line - 1), at(i, line)) : parts(at(line - 1, i), at(line, i)));
        if (here) long++;
        else if (long > 0) {
          borders.push(across ? { column: i - long, row: line, long, across } : { column: line, row: i - long, long, across });
          long = 0;
        }
      }
    }
  }
  return borders;
}

/** Around some cells. */
export function outlineOf(columns: number, rows: number, cells: readonly number[]): Border[] {
  const inside = new Set(cells);
  return bordersOf(columns, rows, (a, b) => inside.has(a) !== inside.has(b));
}

/** Kept with its puzzle: the same object at each frame. */
export function keptFor<P extends object, V>(make: (puzzle: P) => V): (puzzle: P) => V {
  const known = new WeakMap<P, V>();
  return (puzzle) => {
    let value = known.get(puzzle);
    if (value === undefined) known.set(puzzle, (value = make(puzzle)));
    return value;
  };
}
