/**
 * Where everything lies, in logical units. On a screen wider than high, the cube takes the whole height and the rest stands at its sides, under the
 * thumbs of who holds a tablet. On a phone held upright, it takes the width.
 */
export const VIEW = { width: 360, height: 520 } as const;

export interface Box { x: number; y: number; width: number; height: number }
export interface Layout {
  readonly wide: boolean;
  /** For the cube, and for its flat drawing. */
  readonly cube: Box;
  /** The lesson, or the clock and the turns. */
  readonly panel: Box;
  /** The three buttons of the round, from the first one. */
  readonly buttons: readonly Box[];
  /** The twelve turns: a face in a column, both ways one under the other. Empty without them. */
  readonly pad: readonly Box[];
  /** Every face at once, where there is room for it. */
  readonly net: Box | null;
  /** Height of a letter. */
  readonly size: number;
}

/** 44 px on a phone of 320 px. */
const KEY = 54;
const GAP = 6;
const PAD_KEYS = 12;

/** A phone on its side has few units of its own in height: what is touched there is higher. */
const isLow = ({ width, height }: Box) => width > 2.1 * height;

function wide(free: Box, padded: boolean, told: boolean): Layout {
  const key = isLow(free) ? 86 : 58;
  const low = isLow(free);
  // On a phone on its side, the message of the page lies over the top of the scene: the cube, which has room under it, goes down. A lesson has none.
  const head = low && !told ? 42 : 4;
  const height = free.height - (head > 4 ? 22 : 8);
  const middle = Math.min(height * 1.02, free.width * 0.52);
  const side = Math.min(low ? 380 : 300, (free.width - middle) / 2 - 10);
  const cube = { x: free.x + (free.width - middle) / 2, y: free.y + head, width: middle, height };
  const left = cube.x - side - 4;
  const right = cube.x + middle + 4;
  const row = (x: number, y: number) => (_: unknown, i: number): Box => ({ x, y: y + i * (key + 2 * GAP), width: side, height: key });
  const stack = 3 * key + 4 * GAP;
  const foot = free.y + free.height - 8;
  const panel = { x: left, y: free.y + (low ? (told ? 8 : 62) : 74), width: side, height: told ? (low ? (padded ? 204 : 262) : 236) : 96 };
  const under = panel.y + panel.height + 14;
  if (!padded) {
    const across = Math.min(side, ((foot - under) * 4) / 3);
    return {
      wide: true, cube, panel, pad: [], size: low ? 24 : 17,
      buttons: Array.from({ length: 3 }, row(right, foot - stack)),
      net: across > 120 ? { x: left + (side - across) / 2, y: foot - (across * 3) / 4, width: across, height: (across * 3) / 4 } : null,
    };
  }
  // Four rows of three on the right; the buttons go under the panel, on the left.
  const column = (side - 2 * GAP) / 3;
  const tall = Math.min(key, (free.height - 80) / 4 - GAP);
  const step = Math.min(key + GAP, (foot - under + 8) / 3);
  return {
    wide: true, cube, panel, net: null, size: low ? 21 : 17,
    pad: Array.from({ length: PAD_KEYS }, (_, i) => ({
      x: right + (i % 3) * (column + GAP), y: foot - 4 * (tall + GAP) + GAP + (Math.floor(i / 6) + 2 * Math.floor((i % 6) / 3)) * (tall + GAP), width: column, height: tall,
    })),
    buttons: Array.from({ length: 3 }, (_, i) => ({ x: left, y: foot - (3 - i) * step + GAP, width: side, height: step - GAP })),
  };
}

function tall(free: Box, padded: boolean, told: boolean): Layout {
  const x = Math.max(4, free.x);
  const width = Math.min(VIEW.width - 8, free.width);
  // The page writes nothing over a lesson, which can then start at the top of the screen; else its message has the room over the box.
  const top = told ? Math.min(0, free.y + 2) : 0;
  // The flat view has its box alone, and on a low screen the message of the page lies over the top of it: the clock goes under the cube.
  const isUnder = !told && free.height <= VIEW.height;
  const foot = free.y + free.height;
  const rows = foot - KEY - 4;
  const pads = padded ? 2 * (KEY + GAP) : 0;
  const height = told ? 104 : 38;
  const last = rows - pads - 8 - (isUnder ? height + 6 : 0);
  const panel = { x, y: isUnder ? last + 6 : top, width, height };
  const first = isUnder ? 40 : top + height + 6;
  const column = (width - 5 * GAP) / 6;
  return {
    wide: false, panel, net: null, size: 15,
    cube: { x, y: first, width, height: last - first },
    buttons: [0.3, 0.42, 0.28].map((share, i, all) => {
      const before = all.slice(0, i).reduce((sum, one) => sum + one, 0);
      return { x: x + before * width + (i > 0 ? GAP / 2 : 0), y: rows, width: share * width - (i === 1 ? GAP : GAP / 2), height: KEY };
    }),
    pad: padded ? Array.from({ length: PAD_KEYS }, (_, i) => ({ x: x + (i % 6) * (column + GAP), y: rows - pads - 2 + Math.floor(i / 6) * (KEY + GAP), width: column, height: KEY })) : [],
  };
}

/** `free`: what the page leaves to the scene, the box of the game included. `told`: a lesson is written all the time. */
export const layoutOf = (free: Box, padded: boolean, told: boolean): Layout => (free.width > 1.25 * free.height ? wide : tall)(free, padded, told);

export const inside = ({ x, y, width, height }: Box, px: number, py: number): boolean => px >= x && px <= x + width && py >= y && py <= y + height;

/** Where the flat drawing of the six faces puts the corner of each one, in faces: the front in the middle, the back at the end. */
export const NET: readonly (readonly [column: number, row: number])[] = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [3, 1]];
