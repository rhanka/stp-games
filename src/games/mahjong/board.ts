/**
 * Where the tiles, the table and the buttons are on the screen, for both views, and what lies under a finger.
 *
 * Both views look at the board from the front, a little from the left: a higher tile is drawn further up and further to the right,
 * and shows its left and front sides. Every face is then an upright rectangle, so one formula draws, picks and moves the cursor.
 */
import type { GameShape, Rect } from '../../core/contract';
import type { Slot } from './layouts';
import { type Board, freeTiles, remaining } from './rules';

export type { Rect };

/** One unit is one CSS px at 360 x 640. */
export const VIEW = { width: 336, height: 494 };

export const BUTTONS = ['undo', 'hint', 'shuffle'] as const;
export type Button = (typeof BUTTONS)[number];
const BAR = { y: 442, height: 48, margin: 4, gap: 6 };
const BUTTON_WIDTH = (VIEW.width - 2 * BAR.margin - (BUTTONS.length - 1) * BAR.gap) / BUTTONS.length;
const TABLE = { x: 4, y: 4, width: VIEW.width - 8, height: BAR.y - 10 };

/** Largest width of a tile on an upright phone: a small board does not fill the screen with giant tiles. */
const MAX_TILE = 72;
/** Smallest side of a tile that a finger can touch. */
export const MIN_TOUCH = 44;
/** Beside the tiles, a free one this close to the finger is taken. On a blocked tile the finger gets the reason instead. */
const NEAR = 8;
/** CSS pixels requested for the page message on wide screens (placeWide). */
export const WIDE_PAPER = 184;
/** Left corner height in CSS px when the round bar lies over a wide stage (48 + 8 + 52 + 8 + 50 + 8). */
const OVER_LEFT_PX = 174;
const WIDE_SLIM = 0.165;
/** Maximum tray width-to-height ratio on wide screens so every layout fits without shrinking. */
const WIDE_TRAY_ASPECT = 1.06;

/** Layout of the table, tray and buttons for one screen shape, in logical units. */
export interface BoardPlan {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  /** CSS pixels per logical unit (1 on an upright phone). */
  readonly pixels: number;
  /** Area where the tile pile is fitted. */
  readonly table: Rect;
  /** Baize/walnut tray area reported by `field()`. */
  readonly tray: Rect;
  /** Largest width of a tile, in logical units. */
  readonly maxTile: number;
  readonly buttons: Readonly<Record<Button, Rect>>;
}

export const UPRIGHT_PLAN: BoardPlan = {
  width: VIEW.width,
  height: VIEW.height,
  wide: false,
  pixels: 1,
  table: TABLE,
  tray: TABLE,
  maxTile: MAX_TILE,
  buttons: {
    undo: { x: BAR.margin, y: BAR.y, width: BUTTON_WIDTH, height: BAR.height },
    hint: { x: BAR.margin + BUTTON_WIDTH + BAR.gap, y: BAR.y, width: BUTTON_WIDTH, height: BAR.height },
    shuffle: { x: BAR.margin + 2 * (BUTTON_WIDTH + BAR.gap), y: BAR.y, width: BUTTON_WIDTH, height: BAR.height },
  },
};

/** Computes the table, tray and button positions for the current box shape. */
export function planBoard(shape: GameShape): BoardPlan {
  if (!shape.wide) return UPRIGHT_PLAN;
  const p = shape.over.left > 0 ? OVER_LEFT_PX / shape.over.left : 1;
  const stageW = shape.width * p;
  const stageH = shape.height * p;
  // Clear the page message on the left (screen x >= 200 on 568, >= 225 on 740, and paperW + 8 on tablets).
  const paperW = Math.max(WIDE_PAPER, stageW * WIDE_SLIM);
  const leftClear = Math.max(paperW + 8, stageW >= 700 ? 213 : 188);
  // Stack the three buttons in a column at the bottom-right, below the page help button.
  const btnW = Math.max(102, Math.min(152, Math.round(stageW * 0.135)));
  const btnH = Math.max(44, Math.min(52, Math.round(stageH * 0.135)));
  const btnGap = 6;
  const rightPad = 4;
  const bottomPad = 4;
  const btnX = stageW - rightPad - btnW;
  const stackH = BUTTONS.length * btnH + (BUTTONS.length - 1) * btnGap;
  const stackTop = Math.max(shape.over.right * p + 4, stageH - bottomPad - stackH);
  const buttons: Record<Button, Rect> = {
    undo: { x: btnX / p, y: stackTop / p, width: btnW / p, height: btnH / p },
    hint: { x: btnX / p, y: (stackTop + btnH + btnGap) / p, width: btnW / p, height: btnH / p },
    shuffle: { x: btnX / p, y: (stackTop + 2 * (btnH + btnGap)) / p, width: btnW / p, height: btnH / p },
  };
  const rightClear = btnW + rightPad + 6;
  const padY = Math.max(2, Math.round(stageH * 0.008));
  const clearW = Math.max(1, stageW - leftClear - rightClear);
  const clearH = Math.max(1, stageH - 2 * padY);
  const trayW = Math.min(clearW, clearH * WIDE_TRAY_ASPECT);
  const trayX = leftClear + (clearW - trayW) / 2;
  const tray: Rect = { x: trayX / p, y: padY / p, width: trayW / p, height: clearH / p };
  const maxTile = Math.min(114, stageH * 0.18) / p;
  return { width: shape.width, height: shape.height, wide: true, pixels: p, table: tray, tray, maxTile, buttons };
}

/** Sizes on the screen, for a tile of width 1. */
export interface Look {
  /** From the back to the front of a face. */
  depth: number;
  /** What each layer adds to the right and upwards. */
  liftX: number;
  liftY: number;
}

export interface Frame extends Look {
  /** Width of a tile on the screen. */
  scale: number;
  /** Screen position of the left back corner of the table. */
  x: number;
  y: number;
  /** Screen plan this frame was fitted into. */
  readonly plan: BoardPlan;
}

/** Fits a whole board in the table area of the given plan. */
export function fitBoard(slots: readonly Slot[], look: Look, plan: BoardPlan = UPRIGHT_PLAN): Frame {
  const { depth, liftX, liftY } = look;
  const { table, maxTile } = plan;
  const least = (value: (slot: Slot) => number) => slots.reduce((least, slot) => Math.min(least, value(slot)), Infinity);
  const left = least(({ x, z }) => x / 2 + z * liftX);
  const right = -least(({ x, z }) => -(x / 2 + 1 + (z + 1) * liftX));
  const top = least(({ y, z }) => (y / 2) * depth - (z + 1) * liftY);
  const bottom = -least(({ y, z }) => -((y / 2 + 1) * depth - z * liftY));
  const scale = Math.min(table.width / (right - left), table.height / (bottom - top), maxTile);
  return {
    ...look,
    scale,
    x: table.x + table.width / 2 - ((left + right) / 2) * scale,
    y: table.y + table.height / 2 - ((top + bottom) / 2) * scale,
    plan,
  };
}

/** Face of a tile. `x`, `y` in half tiles and `z` in layers can be fractions, for a tile that moves. */
export const faceAt = (frame: Frame, x: number, y: number, z: number): Rect => ({
  x: frame.x + (x / 2 + (z + 1) * frame.liftX) * frame.scale,
  y: frame.y + ((y / 2) * frame.depth - (z + 1) * frame.liftY) * frame.scale,
  width: frame.scale,
  height: frame.depth * frame.scale,
});

/** Tiles from the furthest to the nearest: each one can only hide those before it. */
export const paintingOrder = (board: Board): number[] => {
  const { slots } = board.layout;
  const key = (tile: number) => {
    const { x, y, z } = slots[board.slotOf[tile]];
    return z * 1000 + y - x;
  };
  return remaining(board).sort((a, b) => key(a) - key(b));
};

const faceOf = (board: Board, frame: Frame, tile: number): Rect => {
  const { x, y, z } = board.layout.slots[board.slotOf[tile]];
  return faceAt(frame, x, y, z);
};

/** True on the face or on a visible side of a tile: the shape that the face sweeps down to the base. */
function covers(frame: Frame, face: Rect, x: number, y: number): boolean {
  const dx = frame.liftX * frame.scale;
  const dy = frame.liftY * frame.scale;
  const from = Math.max(0, (face.x - x) / dx, (y - face.y - face.height) / dy);
  const to = Math.min(1, (face.x + face.width - x) / dx, (y - face.y) / dy);
  return from <= to;
}

/** The tile seen at a point, or -1. */
export function tileAt(board: Board, frame: Frame, x: number, y: number): number {
  const order = paintingOrder(board);
  for (let i = order.length - 1; i >= 0; i--) if (covers(frame, faceOf(board, frame, order[i]), x, y)) return order[i];
  return -1;
}

const distance = (rect: Rect, x: number, y: number) =>
  Math.hypot(Math.max(rect.x - x, 0, x - rect.x - rect.width), Math.max(rect.y - y, 0, y - rect.y - rect.height));

export type Target = { type: 'tile'; tile: number } | { type: 'button'; button: Button } | { type: 'table' };

export const buttonRect = (button: Button, plan: BoardPlan = UPRIGHT_PLAN): Rect => plan.buttons[button];

/** What a finger at this point plays. The view highlights this same target while the finger is down. */
export function targetAt(board: Board, frame: Frame, x: number, y: number): Target {
  const { plan } = frame;
  if (plan.wide) {
    const pad = 3 / plan.pixels;
    for (const button of BUTTONS) {
      const r = plan.buttons[button];
      if (x >= r.x - pad && x <= r.x + r.width + pad && y >= r.y - pad && y <= r.y + r.height + pad) {
        return { type: 'button', button };
      }
    }
  } else if (y >= BAR.y - BAR.gap / 2) {
    const index = Math.floor((x / VIEW.width) * BUTTONS.length);
    return { type: 'button', button: BUTTONS[Math.min(BUTTONS.length - 1, Math.max(0, index))] };
  }
  const seen = tileAt(board, frame, x, y);
  if (seen >= 0) return { type: 'tile', tile: seen };
  let best = NEAR;
  let tile = -1;
  for (const free of freeTiles(board)) {
    const gap = distance(faceOf(board, frame, free), x, y);
    if (gap >= best) continue;
    best = gap;
    tile = free;
  }
  return tile < 0 ? { type: 'table' } : { type: 'tile', tile };
}

export const sameTarget = (a: Target | null, b: Target | null): boolean =>
  a === b || (a !== null && b !== null && a.type === b.type
    && (a.type !== 'tile' || a.tile === (b as typeof a).tile) && (a.type !== 'button' || a.button === (b as typeof a).button));

// --- Keyboard ------------------------------------------------------------------------------------------------------------

export type Direction = 'up' | 'down' | 'left' | 'right';
/** The cursor only stops on what can be played: a free tile or a button. */
export type Cursor = Exclude<Target, { type: 'table' }>;

const middle = (rect: Rect) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });

/** Free tiles as one reads: from the back to the front, then from left to right. */
function reading(board: Board): number[] {
  const at = (tile: number) => board.layout.slots[board.slotOf[tile]];
  return freeTiles(board).sort((a, b) => at(a).y - at(b).y || at(a).x - at(b).x || at(a).z - at(b).z);
}

/** The free tile nearest to a point, or the hint button when none is free. */
export function nearestCursor(board: Board, frame: Frame, x: number, y: number): Cursor {
  let best = Infinity;
  let cursor: Cursor = { type: 'button', button: 'hint' };
  for (const tile of freeTiles(board)) {
    const at = middle(faceOf(board, frame, tile));
    const gap = Math.hypot(at.x - x, at.y - y);
    if (gap >= best) continue;
    best = gap;
    cursor = { type: 'tile', tile };
  }
  return cursor;
}

/**
 * Left and right follow the reading order and wrap around, so they reach every free tile. Up and down go to the nearest free tile
 * that way; below the last ones are the buttons.
 */
export function moveCursor(board: Board, frame: Frame, cursor: Cursor, direction: Direction): Cursor {
  const { plan } = frame;
  if (cursor.type === 'button') {
    if (plan.wide) {
      if (direction === 'right') return cursor;
      if (direction === 'left') return nearestCursor(board, frame, plan.table.x + plan.table.width, middle(buttonRect(cursor.button, plan)).y);
      const next = BUTTONS.indexOf(cursor.button) + (direction === 'down' ? 1 : -1);
      return { type: 'button', button: BUTTONS[(next + BUTTONS.length) % BUTTONS.length] };
    }
    if (direction === 'down') return cursor;
    if (direction === 'up') return nearestCursor(board, frame, middle(buttonRect(cursor.button, plan)).x, BAR.y);
    const next = BUTTONS.indexOf(cursor.button) + (direction === 'right' ? 1 : -1);
    return { type: 'button', button: BUTTONS[(next + BUTTONS.length) % BUTTONS.length] };
  }
  if (direction === 'left' || direction === 'right') {
    const tiles = reading(board);
    const next = tiles.indexOf(cursor.tile) + (direction === 'right' ? 1 : -1);
    return { type: 'tile', tile: tiles[(next + tiles.length) % tiles.length] };
  }
  const from = middle(faceOf(board, frame, cursor.tile));
  let best = Infinity;
  let found: Cursor | null = null;
  for (const tile of freeTiles(board)) {
    const at = middle(faceOf(board, frame, tile));
    const ahead = (at.y - from.y) * (direction === 'down' ? 1 : -1);
    if (ahead < 4) continue;
    const gap = ahead + 2 * Math.abs(at.x - from.x);
    if (gap >= best) continue;
    best = gap;
    found = { type: 'tile', tile };
  }
  if (found) return found;
  if (direction === 'up') return cursor;
  if (plan.wide) return { type: 'button', button: 'undo' };
  const target = targetAt(board, frame, from.x, BAR.y);
  return target.type === 'button' ? target : cursor;
}
