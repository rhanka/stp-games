/**
 * Cubes written as text. A drawing is a pile of side views, seen from the right of the model: the first column is its back,
 * the last one its front, the last line lies on the ground. Each view fills the layers from `from` to `to`, counted from the
 * middle of the model, on both sides. A dot leaves what is already there, so a later view adds details over an earlier one.
 */
import type { Part } from './model';

/** Side of a cube in metres: the grid shared by all the models. */
export const CUBE = 1 / 8;

export type View = readonly [from: number, to: number, rows: string];

export interface Voxels {
  readonly nx: number;
  readonly ny: number;
  /** Odd: the middle layer is `(nz - 1) / 2`. */
  readonly nz: number;
  /** 0 when empty, else 1 + the place in `letters`. */
  readonly cells: Uint8Array;
  readonly letters: string;
}

const linesOf = (rows: string) => rows.trim().split('\n').map((line) => line.trim());

/** `side` keeps one side only, for a limb that moves on its own. */
export function readVoxels(views: readonly View[], side: 0 | 1 | -1 = 0): Voxels {
  const drawings = views.map(([from, to, rows]) => ({ from, to, lines: linesOf(rows) }));
  const nx = Math.max(...drawings.flatMap(({ lines }) => lines.map((line) => line.length)));
  const ny = Math.max(...drawings.map(({ lines }) => lines.length));
  const reach = Math.max(...drawings.map(({ to }) => to));
  const nz = reach * 2 + 1;
  const cells = new Uint8Array(nx * ny * nz);
  let letters = '';
  for (const { from, to, lines } of drawings) {
    lines.forEach((line, row) => {
      const y = lines.length - 1 - row;
      [...line].forEach((letter, x) => {
        if (letter === '.') return;
        if (!letters.includes(letter)) letters += letter;
        for (let layer = from; layer <= to; layer++) {
          for (const sign of [1, -1]) {
            if (side !== 0 && sign !== side) continue;
            // An underscore cuts a hole in an earlier view.
            cells[x + nx * (y + ny * (reach + layer * sign))] = letter === '_' ? 0 : 1 + letters.indexOf(letter);
          }
        }
      });
    });
  }
  return { nx, ny, nz, cells, letters };
}

/** Repeats the columns from `start` to `end` until the drawing is `length` cubes long. */
export function stretch(rows: string, start: number, end: number, length: number): string {
  return linesOf(rows).map((line) => {
    const extra = Math.max(0, length - line.length);
    let middle = '';
    for (let i = 0; i < end - start + extra; i++) middle += line[start + (i % (end - start))];
    return line.slice(0, start) + middle + line.slice(end);
  }).join('\n');
}

/** The same outline, where spots of four cubes at most take the colour that is the most around them: fewer boxes for a slow device. */
export function meltSpots(voxels: Voxels): Voxels {
  const { nx, ny, nz } = voxels;
  const cells = voxels.cells.slice();
  const around = (i: number): number[] => {
    const [x, y, z] = [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))];
    return [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, y > 0 ? i - nx : -1, y < ny - 1 ? i + nx : -1, z > 0 ? i - nx * ny : -1, z < nz - 1 ? i + nx * ny : -1].filter((at) => at >= 0 && voxels.cells[at] > 0);
  };
  const known = new Uint8Array(cells.length);
  for (let start = 0; start < cells.length; start++) {
    const color = voxels.cells[start];
    if (!color || known[start]) continue;
    const spot = [start];
    known[start] = 1;
    for (const i of spot) {
      for (const next of around(i)) {
        if (voxels.cells[next] !== color || known[next]) continue;
        known[next] = 1;
        spot.push(next);
      }
    }
    if (spot.length > 4) continue;
    const votes = new Uint8Array(256);
    for (const i of spot) for (const next of around(i)) if (voxels.cells[next] !== color) votes[voxels.cells[next]]++;
    const most = votes.indexOf(Math.max(...votes));
    if (votes[most] > 0) for (const i of spot) cells[i] = most;
  }
  return { ...voxels, cells };
}

export type Seen = 'all' | 'above' | 'front';

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;

/**
 * Covers the cubes with as few boxes as a simple search finds. Neighbours of one colour become one box, so their faces inside
 * are gone. A cube that nobody can see has no colour: any box may run over it, and it asks for no box of its own.
 * `seen`: from every side, never from below, or from above and the front only, for a thing on the ground that never turns.
 */
export function mergeVoxels({ nx, ny, nz, cells, letters }: Voxels, origin = nx / 2, seen: Seen = 'all'): Part[] {
  const size = [nx, ny, nz] as const;
  const at = (x: number, y: number, z: number) =>
    x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? 0 : cells[x + nx * (y + ny * z)];
  const hidden = new Uint8Array(cells.length);
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        if (at(x, y, z) && at(x - 1, y, z) && at(x + 1, y, z) && (seen !== 'all' || at(x, y - 1, z)) && at(x, y + 1, z) && (seen === 'front' || at(x, y, z - 1)) && at(x, y, z + 1)) {
          hidden[x + nx * (y + ny * z)] = 1;
        }
      }
    }
  }
  const attempt = (order: readonly [number, number, number]): Part[] => {
    const done = new Uint8Array(cells.length);
    const parts: Part[] = [];
    for (let start = 0; start < cells.length; start++) {
      const color = cells[start];
      if (!color || hidden[start] || done[start]) continue;
      const from = [start % nx, Math.floor(start / nx) % ny, Math.floor(start / (nx * ny))];
      const to = [from[0] + 1, from[1] + 1, from[2] + 1];
      /** Runs over the cells of the block, and stops at the first one that says no. */
      const every = (low: readonly number[], high: readonly number[], test: (index: number) => boolean): boolean => {
        for (let z = low[2]; z < high[2]; z++) {
          for (let y = low[1]; y < high[1]; y++) {
            for (let x = low[0]; x < high[0]; x++) if (!test(x + nx * (y + ny * z))) return false;
          }
        }
        return true;
      };
      for (const axis of order) {
        while (to[axis] < size[axis]) {
          const low = [...from];
          const high = [...to];
          low[axis] = to[axis];
          high[axis] = to[axis] + 1;
          if (!every(low, high, (index) => hidden[index] === 1 || (cells[index] === color && !done[index]))) break;
          to[axis]++;
        }
      }
      every(from, to, (index) => {
        done[index] = 1;
        return true;
      });
      const middle = (axis: number, zero: number) => ((from[axis] + to[axis]) / 2 - zero) * CUBE;
      const length = (axis: number) => (to[axis] - from[axis]) * CUBE;
      parts.push(['box', letters[color - 1], middle(0, origin), middle(1, 0), middle(2, nz / 2), length(0), length(1), length(2)]);
    }
    return parts;
  };
  const best = ORDERS.map(attempt).reduce((best, parts) => (parts.length < best.length ? parts : best));
  if (seen === 'all') return best;
  // A box that may run over fewer cubes sometimes ends better: the search is a simple one.
  const whole = mergeVoxels({ nx, ny, nz, cells, letters }, origin);
  return whole.length < best.length ? whole : best;
}

/** Runs of one colour on a flat picture of the cubes: `x`, `y` is the top left corner from the feet of the model. */
export interface Sprite {
  /** Four numbers for each run: x, y, width, height, in cubes. */
  readonly runs: Float32Array;
  /** Letter of each run, and whether it is a top, a front or a side turned away. */
  readonly letters: readonly string[];
  readonly tops: Uint8Array;
  /** Height of the picture above the feet, in cubes. */
  readonly height: number;
}

export type Facing = 'up' | 'down' | 'left' | 'right';

/** Lines of the picture for the front of a cube, then for its top. */
const FRONT = 2;
const TOP = 1;
/** Cubes for one line of the picture. */
const LINE = 0.42;

/** The cubes seen from the front and a little from above, with the hero turned towards `facing`. */
export function spriteOf(voxels: Voxels, facing: Facing = 'right'): Sprite {
  const { nx, ny, nz, cells, letters } = voxels;
  const aside = facing === 'left' || facing === 'right';
  const width = aside ? nx : nz;
  const depth = aside ? nz : nx;
  const read = (x: number, y: number, away: number) => {
    if (facing === 'right') return cells[x + nx * (y + ny * (nz - 1 - away))];
    if (facing === 'left') return cells[nx - 1 - x + nx * (y + ny * (nz - 1 - away))];
    return cells[(facing === 'up' ? away : nx - 1 - away) + nx * (y + ny * x)];
  };
  const lines = ny * FRONT + depth * TOP;
  const picture = new Uint8Array(width * lines);
  for (let away = depth - 1; away >= 0; away--) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < width; x++) {
        const color = read(x, y, away);
        if (!color) continue;
        for (let line = 0; line < FRONT + TOP; line++) {
          picture[x + width * (away * TOP + y * FRONT + line)] = color * 2 + (line < FRONT ? 0 : 1);
        }
      }
    }
  }
  const runs: number[] = [];
  const names: string[] = [];
  const tops: number[] = [];
  const done = new Uint8Array(picture.length);
  for (let line = lines - 1; line >= 0; line--) {
    for (let x = 0; x < width; x++) {
      const value = picture[x + width * line];
      if (!value || done[x + width * line]) continue;
      let end = x + 1;
      while (end < width && picture[end + width * line] === value && !done[end + width * line]) end++;
      let low = line;
      const same = (row: number) => {
        for (let i = x; i < end; i++) if (picture[i + width * row] !== value || done[i + width * row]) return false;
        return true;
      };
      while (low > 0 && same(low - 1)) low--;
      for (let row = low; row <= line; row++) done.fill(1, x + width * row, end + width * row);
      runs.push(x - width / 2, -(line + 1 - (depth * TOP) / 2) * LINE, end - x, (line + 1 - low) * LINE);
      names.push(letters[(value >> 1) - 1]);
      tops.push(value & 1);
    }
  }
  return { runs: new Float32Array(runs), letters: names, tops: new Uint8Array(tops), height: lines * LINE };
}
