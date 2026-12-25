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

/** The largest grid that fits, with `before` and `after` cells of margin on the left and above, then on the right and below. `aside`: when there is more on the right. */
export function boardOf(columns: number, rows: number, before = 0.3, after = 0.3, room: Rect = ROOM, aside = after): Board {
  const [wide, tall] = [columns + before + aside, rows + before + after];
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
  /** The sentence of a hint and its two buttons, in the place of the brushes; upright, in that of the buttons too. On a phone held flat, its buttons are under it. */
  readonly panel: Rect;
  readonly panelButtons: readonly Rect[];
  readonly hintSize: number;
  readonly path: PathPage;
}

/** Seven of them are 44 px wide on a phone of 360 px, with less between them. */
const across = (count: number, y: number): Rect[] => {
  const gap = count > 6 ? GAP / 2 : GAP;
  const width = (ROW.width - (count - 1) * gap) / count;
  return Array.from({ length: count }, (_, i) => ({ x: ROW.x + i * (width + gap), y, width, height: ROW.height }));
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
/**
 * A phone held flat, from 568 x 320: 44 px and 12 px are many units there. The buttons of the view take all the height at the right (`strip`), so that
 * everything to touch is at the left, under the capsule. In a lesson the bar is above the stage, which is then lower still.
 */
const LOW = { round: { key: 70, letter: 19, most: 260, strip: 164 }, lesson: { key: 87, letter: 24, most: 300, strip: 204 } } as const;
/** Two words fit beside each other in it. */
const LOW_SIDE = 214;
/** Of a button in a round, when four rows of them share the room under the capsule: 44 px on 568 x 320. */
const LEAST = 68.5;
const LOW_PAGE = { columns: 6, pitch: 70, note: 108 };

/** The first of three in a row, and one button as wide as the two others. */
const beside = ([one, two, three]: readonly Rect[]): Rect[] => [one, { ...two, width: three.x + three.width - two.x }];

function lowLayout({ width, height, wide, over }: GameShape, size: number, side: number, { key, letter, strip }: (typeof LOW)[keyof typeof LOW], words: readonly string[], count: number): Layout {
  // The foot of the capsule, where the message is not while a hint is shown.
  const under = over.left * (2 / 3);
  // Two brushes: a row, then two rows of buttons. More of them: three in a row, and four rows in all.
  const many = count > 2;
  const gap = many ? Math.min(GAP, (height - under - 4 * LEAST) / 4) : GAP;
  const tall = many ? Math.min(key, (height - under - 4 * gap) / 4) : key;
  const foot = height - (many ? gap : EDGE);
  const row = (up: number, ...shares: number[]): Rect[] => {
    let x = EDGE;
    return shares.map((share) => {
      const box = { x, y: foot - up * (tall + gap) + gap, width: (side - (shares.length - 1) * GAP) * share, height: tall };
      x += box.width + GAP;
      return box;
    });
  };
  // Each brush has the room of its sign and of its word.
  const rooms = words.map((word) => 3 + word.length * 0.58);
  const all = rooms.reduce((sum, room) => sum + room, 0);
  const middle = (EDGE + side + EDGE + width - strip) / 2;
  const across = width - strip - side - 2 * EDGE;
  const [close] = row(1, 1);
  const top = under + GAP;
  const thirds = [1 / 3, 1 / 3, 1 / 3];
  const three = many ? [...row(4, ...thirds), ...row(3, ...thirds)] : [];
  // A seventh brush, the cross, is beside the hint. The arrow that takes a move back is then without its word.
  const seven = count > 6;
  const [cross, hint, undo, path] = seven ? [2, 1].flatMap((up) => beside(row(up, ...thirds))) : [];
  const brushes = many ? [...three, ...(seven ? [cross] : [])].slice(0, count) : row(3, ...(words.length === 2 ? rooms.map((room) => room / all) : [0.5, 0.5]));
  const sheetWidth = LOW_PAGE.columns * LOW_PAGE.pitch + 8;
  const sheet = { x: middle - sheetWidth / 2, y: 2, width: sheetWidth, height: height - 4 };
  return {
    ...placedAt({ width, height, wide }, size, middle, across), letter,
    brushes: () => brushes,
    buttons: seven ? [undo, hint, path] : [...row(2, 0.53, 0.47), close],
    panel: { x: EDGE, y: top, width: side, height: close.y - GAP - top },
    panelButtons: row(1, 0.5, 0.5),
    hintSize: letter,
    path: {
      left: 0, sheet, columns: LOW_PAGE.columns, pitch: LOW_PAGE.pitch, x: sheet.x + 4, y: 38,
      close, note: { x: EDGE, y: close.y - GAP - LOW_PAGE.note, width: side, height: LOW_PAGE.note }, title: [22, 20], line: [19, 0],
    },
  };
}

/** The grid around `middle`, with all the height. */
function placedAt({ width, height, wide }: Pick<GameShape, 'width' | 'height' | 'wide'>, size: number, middle: number, across: number) {
  const zoom = size / ROOM.width;
  return {
    width, height, wide,
    scene: { x: middle - across / 2, y: 10, width: across, height: height - 18 },
    sheet: { width: VIEW.width, height: height / zoom, left: middle - (ROOM.x + ROOM.width / 2) * zoom, top: height / 2 - (ROOM.y + ROOM.height / 2) * zoom, zoom },
  };
}

/** `words`: of the brushes, in the order of the screen, when there are two. `count`: how many brushes. */
export function layoutFor(shape: GameShape, words: readonly string[] = [], count = 2): Layout {
  const { width, height, wide, over } = shape;
  if (!wide) return UPRIGHT;
  const size = Math.min(height - 2 * EDGE, width - 2 * SIDE);
  const low = over.left > 0 ? over.left > 0.35 * height : width > 2.1 * height;
  if (low) {
    const own = over.left > 0 ? LOW.round : LOW.lesson;
    const whole = height - 2 * EDGE;
    const room = Math.min(own.most, width - own.strip - whole - 2 * EDGE);
    if (room >= LOW_SIDE) return lowLayout(shape, whole, room, own, words, count);
  }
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
    ...placedAt(shape, size, width / 2, Math.max(size, width - 2 * (side + 2 * EDGE))), letter: 0,
    brushes: kept(brushes),
    buttons: [0, 1, 2].map((i) => ({ x: right, y: height - EDGE - (3 - i) * (TALL + GAP) + GAP, width: side, height: TALL })),
    panel, panelButtons: [2, 1].map((up) => ({ x: panel.x + GAP, y: foot - GAP - up * (46 + 4) + 4, width: side - 2 * GAP, height: 46 })),
    hintSize: side > 130 ? 14 : 12.5, path: { ...PAGE, left: (width - VIEW.width) / 2 },
  };
}

/** CSS pixels: where the message of a round ends at the right, on a stage `wide` pixels wide, and the foot of its band: `placeWide` in src/shell/placeBoard.ts. */
const saidTo = (wide: number) => Math.min(296, Math.max(240, wide * 0.24));
const SAID = 174;
const APART = 10;
/** The same places, with the grid moved to the right by what the message of the page would cover of it, as far as there is room. */
export function clearOf(layout: Layout, { width, wide, over }: GameShape, { tray }: Board): Layout {
  if (!wide || over.left === 0) return layout;
  const { sheet, scene } = layout;
  const pixel = over.left / SAID;
  const said = (saidTo(width / pixel) + APART) * pixel;
  const [left, right] = [tray.x, tray.x + tray.width].map((x) => sheet.left + x * sheet.zoom);
  const move = Math.max(0, Math.min(said - left, scene.x + scene.width - right));
  // A scene stands in the middle of its room, and its far rows are narrower.
  const less = Math.max(move, APART * pixel);
  return { ...layout, sheet: { ...sheet, left: sheet.left + move }, scene: { ...scene, x: scene.x + less, width: scene.width - less } };
}

export const holds = ({ x, y, width, height }: Rect, px: number, py: number): boolean => px >= x && px < x + width && py >= y && py < y + height;
