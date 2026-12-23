/** Places in the view, the same for the 2D sheet and for the scene: one cell is one metre, and the middle of the tray is the origin. */
import type { GameShape, Rect } from '../core/contract';
import type { Place } from '../gl/framed';
import type { Area } from '../gl3d/types';

export const VIEW = { width: 360, height: 460 };
/** What is left to the grid, its numbers and its frame. */
export const ROOM: Rect = { x: 4, y: 2, width: 352, height: 344 };

export interface Board {
  readonly columns: number;
  readonly rows: number;
  /** Side of a cell, and the corner of the first one, in logical units. */
  readonly pitch: number;
  readonly left: number;
  readonly top: number;
  /** All that the frame holds. */
  readonly tray: Rect;
  /** Metres: the middle of a column and of a row. They may be before the first one, or after the last one. */
  x(column: number): number;
  z(row: number): number;
  /** Half of the tray, in metres. */
  readonly halfWidth: number;
  readonly halfDepth: number;
}

/** The largest grid that fits, with `before` and `after` cells of margin on the left and above, then on the right and below. */
export function boardOf(columns: number, rows: number, before = 0.3, after = 0.3, room: Rect = ROOM): Board {
  const [wide, tall] = [columns + before + after, rows + before + after];
  const pitch = Math.min(room.width / wide, room.height / tall);
  const tray = { x: room.x + (room.width - wide * pitch) / 2, y: room.y + (room.height - tall * pitch) / 2, width: wide * pitch, height: tall * pitch };
  return {
    columns, rows, pitch, tray, left: tray.x + before * pitch, top: tray.y + before * pitch,
    x: (column) => column + 0.5 + before - wide / 2,
    z: (row) => row + 0.5 + before - tall / 2,
    halfWidth: wide / 2, halfDepth: tall / 2,
  };
}

/** The cell at a place of the sheet, or -1. */
export function cellAt({ columns, rows, pitch, left, top }: Board, x: number, y: number): number {
  const [column, row] = [Math.floor((x - left) / pitch), Math.floor((y - top) / pitch)];
  return column >= 0 && column < columns && row >= 0 && row < rows ? row * columns + column : -1;
}
export const cellRect = ({ columns, pitch, left, top }: Board, at: number): Rect =>
  ({ x: left + (at % columns) * pitch, y: top + Math.floor(at / columns) * pitch, width: pitch, height: pitch });

// Around the grid ---------------------------------------------------------------------------------------------------

const GAP = 6;
/** Upright, two rows under the grid: the brushes, then the buttons. */
const ROW = { x: 4, width: 352, height: 50 };
const BRUSH_Y = 352;
export const BUTTON_Y = 407;
/** The stones of the path, on a sheet as large as the upright box. */
export interface PathPage {
  /** Where its own units begin, from the left of the box. */
  readonly left: number;
  readonly sheet: Rect;
  readonly columns: number;
  /** Side of a stone, and the corner of the first one. */
  readonly pitch: number;
  readonly x: number;
  readonly y: number;
  readonly close: Rect;
  /** Height of the letters, and the middle of their line: the title, then the sentence under it. */
  readonly title: readonly [size: number, y: number];
  readonly line: readonly [size: number, y: number];
  /** A sheet of its own for that sentence, in lines, when the stones need all the height. */
  readonly note?: Rect;
}
export const stoneOf = ({ columns, pitch, x, y }: PathPage, index: number): Rect => ({ x: x + (index % columns) * pitch, y: y + Math.floor(index / columns) * pitch, width: pitch, height: pitch });
export const CLOSE: Rect = { x: 90, y: 402, width: 180, height: 50 };
const PAGE: PathPage = { left: 0, sheet: { x: 4, y: 2, width: 352, height: 456 }, columns: 6, pitch: 55, x: 15, y: 62, close: CLOSE, title: [19, 24], line: [14, 46] };
export const stoneRect = (index: number): Rect => stoneOf(PAGE, index);

/** Where everything lies in the box. */
export interface Layout {
  readonly width: number;
  readonly height: number;
  /** On a screen held flat: the grid has the whole height, the brushes are at its left and the buttons at its right. */
  readonly wide: boolean;
  /** Of the letters on the buttons, on a phone held flat: its box has few pixels for a unit. 0 elsewhere: each button has its own. */
  readonly letter: number;
  /** Room of the scene, and the place of the 2D sheet, which is laid out for the upright box. */
  readonly scene: Area;
  readonly sheet: Place;
  brushes(count: number): readonly Rect[];
  /** Undo, hint, path. */
  readonly buttons: readonly Rect[];
  /** The sentence of a hint and its two buttons, in the place of the brushes; upright, in that of the buttons too. On a phone held flat, its buttons are at the right. */
  readonly panel: Rect;
  readonly panelButtons: readonly Rect[];
  readonly hintSize: number;
  readonly path: PathPage;
}

const across = (count: number, y: number): Rect[] => {
  const width = (ROW.width - (count - 1) * GAP) / count;
  return Array.from({ length: count }, (_, i) => ({ x: ROW.x + i * (width + GAP), y, width, height: ROW.height }));
};
const kept = (make: (count: number) => readonly Rect[]) => {
  const known: (readonly Rect[])[] = [];
  return (count: number) => (known[count] ??= make(count));
};

/** The far edge of the tray goes a little higher than the sheet: what stands behind it is seen over the view. */
const SCENE: Area = { x: 1, y: 14, width: 358, height: 330 };
export const UPRIGHT: Layout = {
  ...VIEW, wide: false, letter: 0, scene: SCENE, sheet: { ...VIEW, left: 0, top: 0, zoom: 1 },
  brushes: kept((count) => across(count, BRUSH_Y)), buttons: across(3, BUTTON_Y),
  panel: { x: 4, y: 349, width: 352, height: 109 }, panelButtons: across(2, BUTTON_Y - 2).map(({ x, y, width, height }, i) => ({ x: x + (i ? 0 : 6), y, width: width - 6, height })),
  hintSize: 15, path: PAGE,
};

/** Of each side at the least, and of what stands in it. */
const SIDE = 106;
const MOST = 168;
const EDGE = 8;
const TALL = 52;
/** 44 px and 12 px on a phone of 568 x 320, whose stage is about 290 px high. In a lesson the bar is above the stage, which is then lower still. */
const LOW = { round: { key: 70, letter: 19, most: 220 }, lesson: { key: 87, letter: 24, most: 280 } } as const;
/** Two words fit beside each other in it. */
const LOW_SIDE = 190;
const LOW_PAGE = { columns: 6, pitch: 70, margin: 82, note: 96 };

function lowLayout(shape: GameShape, size: number, { key, letter, most }: (typeof LOW)[keyof typeof LOW]): Layout {
  const { width, height, over } = shape;
  const side = Math.min(most, (width - size) / 2 - 2 * EDGE);
  const right = width - EDGE - side;
  const rowY = (up: number) => height - EDGE - up * (key + GAP) + GAP;
  const half = (side - GAP) / 2;
  const top = over.left + GAP;
  const sheetWidth = LOW_PAGE.columns * LOW_PAGE.pitch + 8;
  const sheet = { x: width - LOW_PAGE.margin - sheetWidth, y: 2, width: sheetWidth, height: height - 4 };
  return {
    ...wideBase(shape, size, side), letter,
    brushes: kept((count) => {
      const columns = count > 2 ? 2 : 1;
      const rows = Math.ceil(count / columns);
      const own = (side - (columns - 1) * GAP) / columns;
      const tall = Math.min(key, (height - EDGE - top + GAP) / rows - GAP);
      return Array.from({ length: count }, (_, i) => ({ x: EDGE + (i % columns) * (own + GAP), y: height - EDGE - (rows - Math.floor(i / columns)) * (tall + GAP) + GAP, width: own, height: tall }));
    }),
    // The buttons of the view come far down at the right: two rows only.
    buttons: [{ x: right, y: rowY(1), width: side, height: key }, { x: right, y: rowY(2), width: half, height: key }, { x: right + half + GAP, y: rowY(2), width: half, height: key }],
    panel: { x: EDGE, y: top, width: side, height: height - EDGE - top },
    panelButtons: [2, 1].map((up) => ({ x: right, y: rowY(up), width: side, height: key })),
    hintSize: letter,
    // Beside the pieces of the page, with its button under the left thumb.
    path: {
      left: 0, sheet, columns: LOW_PAGE.columns, pitch: LOW_PAGE.pitch, x: sheet.x + 4, y: 38,
      close: { x: EDGE, y: rowY(1), width: side, height: key }, note: { x: EDGE, y: rowY(1) - GAP - LOW_PAGE.note, width: side, height: LOW_PAGE.note }, title: [22, 20], line: [19, 0],
    },
  };
}

/** The grid in the middle, with all the height. */
function wideBase({ width, height, wide }: GameShape, size: number, side: number) {
  const zoom = size / ROOM.width;
  const across = Math.max(size, width - 2 * (side + 2 * EDGE));
  return {
    width, height, wide,
    scene: { x: (width - across) / 2, y: 10, width: across, height: height - 18 },
    sheet: { width: VIEW.width, height: height / zoom, left: width / 2 - (ROOM.x + ROOM.width / 2) * zoom, top: height / 2 - (ROOM.y + ROOM.height / 2) * zoom, zoom },
  };
}

export function layoutFor(shape: GameShape): Layout {
  const { width, height, wide, over } = shape;
  if (!wide) return UPRIGHT;
  const size = Math.min(height - 2 * EDGE, width - 2 * SIDE);
  const low = over.left > 0 ? over.left > 0.35 * height : width > 2.1 * height;
  if (low && (width - size) / 2 - 2 * EDGE >= LOW_SIDE) return lowLayout(shape, size, over.left > 0 ? LOW.round : LOW.lesson);
  const side = Math.min(MOST, (width - size) / 2 - 2 * EDGE);
  const [left, right] = [EDGE, width - EDGE - side];
  // Two by two when they are many, and on the foot of the screen, under the thumbs.
  const brushes = (count: number): Rect[] => {
    const columns = count > 4 ? 2 : 1;
    const rows = Math.ceil(count / columns);
    const own = (side - (columns - 1) * GAP) / columns;
    return Array.from({ length: count }, (_, i) => ({ x: left + (i % columns) * (own + GAP), y: height - EDGE - (rows - Math.floor(i / columns)) * (TALL + GAP) + GAP, width: own, height: TALL }));
  };
  const top = over.left + GAP;
  const panel = { x: left, y: top, width: side, height: height - EDGE - top };
  const foot = panel.y + panel.height;
  return {
    ...wideBase(shape, size, side), letter: 0,
    brushes: kept(brushes),
    buttons: [0, 1, 2].map((i) => ({ x: right, y: height - EDGE - (3 - i) * (TALL + GAP) + GAP, width: side, height: TALL })),
    panel, panelButtons: [2, 1].map((up) => ({ x: panel.x + GAP, y: foot - GAP - up * (46 + 4) + 4, width: side - 2 * GAP, height: 46 })),
    hintSize: side > 130 ? 14 : 12.5, path: { ...PAGE, left: (width - VIEW.width) / 2 },
  };
}

export const holds = ({ x, y, width, height }: Rect, px: number, py: number): boolean => px >= x && px < x + width && py >= y && py < y + height;
