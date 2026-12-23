/**
 * Where everything lies, in logical units. On a screen held flat, the cube takes the whole height and the rest stands at its sides, under the
 * thumbs of who holds a tablet. On a phone held upright, it takes the width.
 */
export const VIEW = { width: 360, height: 520 } as const;

export interface Box { x: number; y: number; width: number; height: number }
export interface Layout {
  readonly wide: boolean;
  /** A phone on its side. */
  readonly low: boolean;
  /** For the cube, and for its flat drawing. On a wide box, the whole place of a cube that turns. */
  readonly cube: Box;
  /** The lesson, or the clock and the turns. On a wide box, the room that they have at most, with what is said in any round. */
  readonly panel: Box;
  /** The clock at the other side, over the buttons, where a wide box has room for it. Else it takes the top of the panel. */
  readonly clock: Box | null;
  /** The three buttons of the round, from the first one. */
  readonly buttons: readonly Box[];
  /** Where two of them have the room of the three. */
  readonly pair: readonly Box[];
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

/** A box as wide as a screen held flat, with how far down the pieces of the page go in its two upper corners. */
export interface Room extends Box { readonly over: { readonly left: number; readonly right: number } }
const OPEN = { left: 0, right: 0 };
/** Of the edge of a wide box, then between a column and the cube. */
const [EDGE, APART] = [6, 4];
/** Around the flat cube: its edges are straight, and as long as those of the pieces beside it. */
const CLEAR = 9;
/** Width of the solid cube with its layers on their way, for a height of 1: view3d.ts. */
export const TURNING = 1.0323;
/** Of the pieces of the page at the left, the pause and the capsule. The rest is the message, which the game writes itself in its column. */
export const CAPSULE = 2 / 3;

/** Three in a row, each face under itself the other way; or four, both ways of a face side by side. */
const padIn = (x: number, foot: number, width: number, key: number, columns: 3 | 4): Box[] => {
  const [column, rows] = [(width - (columns - 1) * GAP) / columns, PAD_KEYS / columns];
  return Array.from({ length: PAD_KEYS }, (_, i) => {
    const [face, back] = [i % 6, Math.floor(i / 6)];
    const [at, row] = columns === 3 ? [face % 3, back + 2 * Math.floor(face / 3)] : [2 * (face % 2) + back, Math.floor(face / 2)];
    return { x: x + at * (column + GAP), y: foot - (rows - row) * (key + GAP) + GAP, width: column, height: key };
  });
};
const stack = (x: number, foot: number, width: number, key: number): Box[] =>
  [3, 2, 1].map((below) => ({ x, y: foot - below * (key + GAP) + GAP, width, height: key }));

/**
 * The largest flat cube at the right of `left`, with a corner of the box, from `x` and `y`, out of its outline: the buttons go in the hollow under
 * the back face. Its front face is in the middle of the screen when it can be.
 */
function largestNet({ width, height }: Pick<Box, 'width' | 'height'>, left: number, x: number, y: number): Box {
  for (let cell = (height - 8) / NET_SIZE.height; ; cell -= 0.25) {
    const [wide, high] = [NET_SIZE.width * cell, NET_SIZE.height * cell];
    const most = width - EDGE - wide;
    if (most < left) continue;
    const at = Math.max(left, Math.min(most, width / 2 - 4.7 * cell, 2 * (y - CLEAR - 4 - high) + x - 6.2 * cell));
    // The outline goes down from the foot of the lower face to the back one: two units aside for one up.
    const foot = y - CLEAR + (x - CLEAR >= at + wide ? Infinity : Math.max(0, x - at - 6.2 * cell) / 2);
    const top = Math.min((height - high) / 2, foot - high);
    if (top >= 4) return { x: at, y: top, width: wide, height: high };
  }
}

/** The cube has the height of the screen, and a column at each side is under a thumb: what is said and shown at the left, what is touched at the right. */
function wide({ x, y, width, height, over }: Room, padded: boolean, flat: boolean): Layout {
  // On a phone on its side, the pieces of the page take half of the height, and few units make 44 px. In the help its bar is above.
  const low = over.left > 0 ? over.left > 0.35 * height : width > 2.1 * height;
  const key = low ? (over.left > 0 ? 78 : 100) : flat ? 44 : 54;
  const foot = height - EDGE;
  const least = low ? (padded ? 290 : 240) : flat ? Math.min(170, width * 0.18) : 105;
  const middle = Math.min(height * TURNING, width - 2 * (least + EDGE + APART));
  const side = flat ? least : Math.min(low ? 380 : 260, (width - middle) / 2 - EDGE - APART);
  const hand = flat && !low ? Math.max(172, side) : side;
  const right = width - EDGE - hand;
  const columns = flat && !low ? 4 : 3;
  const pad = padded ? padIn(right, foot, hand, key, columns) : [];
  const keys = stack(right, foot, hand, key);
  const cube = flat ? largestNet({ width, height }, EDGE + side + CLEAR, right, (padded ? pad[0].y - (low ? key + GAP : 0) : keys[0].y)) : { x: (width - middle) / 2, y: 0, width: middle, height };

  const top = over.left * CAPSULE + EDGE;
  const clock = { x: right, y: over.right + EDGE, width: hand, height: 108 };
  const isClear = !flat && clock.y + clock.height + 8 <= (padded ? pad[0].y - (low ? key + GAP : 0) : keys[0].y);
  let end = foot;
  let buttons = keys;
  let pair = keys.slice(1);
  if (padded && low) {
    // Four rows of keys leave the room of one button over them, and two others share the foot of the other side.
    const [help, all, half] = [{ x: right, y: pad[0].y - key - GAP + 1, width: hand, height: key }, { x: EDGE, y: foot - key, width: side, height: key }, (side - GAP) / 2];
    buttons = [{ ...all, width: half }, help, { ...all, x: EDGE + half + GAP, width: half }];
    pair = [all, help];
    end = all.y - 8;
  } else if (padded) {
    buttons = stack(EDGE, foot, side, 42);
    pair = buttons.slice(1);
    end = buttons[0].y - 8;
  }
  const across = Math.min(side, 200);
  const net = !flat && !padded && foot - top - across * 0.75 > 240 ? { x: EDGE + 6 + (side - across) / 2, y: foot - across * 0.75 + 4, width: across - 12, height: across * 0.75 - 8 } : null;
  if (net) end = net.y - 12;
  const placed = <T extends Box>(box: T): T => ({ ...box, x: x + box.x, y: y + box.y });
  return {
    wide: true, low, size: low ? 24 : 17, cube: placed(cube), panel: placed({ x: EDGE, y: top, width: side, height: end - top }), buttons: buttons.map(placed), pair: pair.map(placed), pad: pad.map(placed), clock: isClear ? placed(clock) : null, net: net && placed(net),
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
  const buttons = [0.3, 0.42, 0.28].map((share, i, all) => {
    const before = all.slice(0, i).reduce((sum, one) => sum + one, 0);
    return { x: x + before * width + (i > 0 ? GAP / 2 : 0), y: rows, width: share * width - (i === 1 ? GAP : GAP / 2), height: KEY };
  });
  return {
    wide: false, low: false, panel, clock: null, net: null, size: 15, buttons, pair: share(buttons),
    cube: { x, y: first, width, height: last - first },
    pad: padded ? Array.from({ length: PAD_KEYS }, (_, i) => ({ x: x + (i % 6) * (column + GAP), y: rows - pads - 2 + Math.floor(i / 6) * (KEY + GAP), width: column, height: KEY })) : [],
  };
}

/** Two buttons in the room of three. */
function share([one, , last]: readonly Box[]): Box[] {
  const width = last.x + last.width - one.x;
  return [{ ...one, width: width * 0.42 - 3 }, { ...one, x: one.x + width * 0.42 + 3, width: width * 0.58 - 3 }];
}

/**
 * `free`: what the page leaves to the scene, the box of the game included; on a screen held flat, the box itself, with what lies `over` it.
 * `told`: a lesson is written all the time, as every message is on a wide box. `flat`: the cube is laid open.
 */
export const layoutOf = (free: Box & { over?: Room['over'] }, padded: boolean, told: boolean, flat = false): Layout =>
  (free.width > 1.25 * free.height || free.over ? wide({ ...free, over: free.over ?? OPEN }, padded, flat) : tall(free, padded, told));

export const inside = ({ x, y, width, height }: Box, px: number, py: number): boolean => px >= x && px <= x + width && py >= y && py <= y + height;

/** Where the flat drawing of the six faces puts the corner of each one, in faces: the front in the middle, the back at the end. */
/** All of it, in sides of a tile: a fifth of one between two faces. */
export const NET_SIZE = { width: 12.6, height: 9.4 } as const;
export const NET: readonly (readonly [column: number, row: number])[] = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [3, 1]];
