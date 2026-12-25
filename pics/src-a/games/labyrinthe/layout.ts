/** Shared geometry, in logical units. At 360 x 640 the shell scales the view by about 0.915, so 14 units of text are about 13 CSS px and the 54-unit pads 49 CSS px. */
import type { GameShape, Rect } from '../../core/contract';
import { hedgeTiles, type Dir, type Maze } from './rules';

export const VIEW = { width: 360, height: 540 };
/** The maze fills the view down to this line; the direction buttons sit below it. */
export const FIELD_HEIGHT = 474;
/** Height of the strip over the maze, for the wave, the lives and the bonus timer. */
export const HUD_HEIGHT = 34;

/** Thickness of a hedge, in cells. A corridor takes the rest, so that a light, a flower and a face fit in it. */
export const HEDGE = 0.34;

/** A straight piece of hedge, in cells: a cell spans half a cell around its centre, which has integer coordinates. */
export interface HedgePiece { x: number; y: number; width: number; height: number }

/** Start of a tile of `hedgeTiles`: even ones are hedge lines, on the edge between two cells, odd ones are the cells between. */
const tileStart = (tile: number): number => (tile % 2 === 0 ? tile / 2 - 0.5 - HEDGE / 2 : (tile - 1) / 2 - 0.5 + HEDGE / 2);

/**
 * The hedges of a maze as long pieces that touch without overlapping: first along the rows, then what is left along the columns.
 * Both views draw these, so they show the same garden.
 */
export function hedgePieces(maze: Maze): HedgePiece[] {
  const { width, height, hedge } = hedgeTiles(maze);
  const free = [...hedge];
  const pieces: HedgePiece[] = [];
  const add = (fromX: number, fromY: number, toX: number, toY: number) => {
    for (let y = fromY; y < toY; y++) for (let x = fromX; x < toX; x++) free[y * width + x] = false;
    pieces.push({ x: tileStart(fromX), y: tileStart(fromY), width: tileStart(toX) - tileStart(fromX), height: tileStart(toY) - tileStart(fromY) });
  };
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x++) {
      let end = x;
      while (end < width && free[y * width + end]) end++;
      if (end > x + 1) add(x, y, end, y + 1);
      x = Math.max(x, end);
    }
  }
  for (let x = 0; x < width; x += 2) {
    for (let y = 0; y < height; y++) {
      let end = y;
      while (end < height && free[end * width + x]) end++;
      if (end > y) add(x, y, x + 1, end);
      y = Math.max(y, end);
    }
  }
  return pieces;
}

/** Where everything lies in the box. */
export interface Layout {
  readonly width: number;
  readonly height: number;
  /** On a screen held flat: the garden has all the height, a cross of arrows is under the left thumb, and the lives are at the right. */
  readonly wide: boolean;
  /** On a phone the paths are narrow: the firefly and its light are drawn that much larger, to be found in one look. */
  readonly player: number;
  /** What the garden can take, seen from above, then in 3D. */
  readonly flat: Rect;
  readonly solid: Rect;
  /** The arrows, in the order of `PAD`. */
  readonly buttons: readonly Rect[];
  /** Top left corner of the wave, the lives and the timer of the flower. */
  readonly hud: { readonly x: number; readonly y: number };
}

/** Left to right. Each touch zone is 90 x 66 units, so it stays above 44 CSS px at 360 x 640. */
export const PAD: readonly Dir[] = ['left', 'down', 'up', 'right'];
const ZONE = VIEW.width / PAD.length;
const PHONE = 1.3;
export const UPRIGHT: Layout = {
  ...VIEW, wide: false, player: PHONE,
  flat: { x: 6, y: HUD_HEIGHT, width: VIEW.width - 12, height: FIELD_HEIGHT - HUD_HEIGHT - 8 },
  solid: { x: 0, y: HUD_HEIGHT, width: VIEW.width, height: FIELD_HEIGHT - HUD_HEIGHT },
  buttons: PAD.map((_, i) => ({ x: i * ZONE + 4, y: FIELD_HEIGHT + 6, width: ZONE - 8, height: VIEW.height - FIELD_HEIGHT - 12 })),
  hud: { x: 0, y: 0 },
};

/** Of a wide box: what is left around the pieces of the page and of the game, and between two arrows. */
const [EDGE, GAP] = [8, 4];
/** The column at the left holds the pause, the capsule and the message of the page, then the lives and the arrows. */
const LEFT = 200;
/** What the wave, the lives and the timer take. */
export const LIVES = { width: 118, height: 80 };
/** The help of the page, in the corner at the right, seen from above; in 3D the garden is narrower there. */
const HELP = 40;
/** Width of the capsule and of the message, for the height of what lies in their corner. */
const CAPSULE = 1.71;
const ARROW = 84;

export function layoutFor({ width, height, wide, over }: GameShape): Layout {
  if (!wide) return UPRIGHT;
  const left = Math.max(LEFT, over.left * CAPSULE);
  const size = Math.min(ARROW, (left - 2 * EDGE - 2 * GAP) / 3, (height - over.left - 2 * EDGE - 2 * GAP) / 3);
  const arrow = (column: number, row: number): Rect =>
    ({ x: (left - 3 * size) / 2 + column * (size + GAP) - GAP, y: height - EDGE - size - (2 - row) * (size + GAP), width: size, height: size });
  // On a phone, the capsule and the arrows take the whole column: the lives are then at the right.
  const spare = arrow(0, 0).y - over.left;
  const aside = spare >= LIVES.height + EDGE;
  const right = width - left - (aside ? 0 : LIVES.width + GAP);
  return {
    width, height, wide, player: aside ? 1 : PHONE,
    flat: { x: left, y: 2, width: right - (aside ? HELP : 0), height: height - 4 },
    solid: { x: left, y: 0, width: right, height },
    buttons: [arrow(0, 1), arrow(1, 2), arrow(1, 0), arrow(2, 1)],
    hud: aside ? { x: (left - LIVES.width) / 2, y: over.left + (spare - LIVES.height) / 2 } : { x: width - LIVES.width, y: over.right + 8 },
  };
}

export interface MazeLayout {
  /** Top left corner of the first cell. The outer hedge stands half outside. */
  x: number;
  y: number;
  /** The smaller side of a cell: figures and lights are drawn for it. */
  cell: number;
  /** On a wide box a cell is wider than high, as it is in the 3D view. */
  cellX: number;
  cellY: number;
  width: number;
  height: number;
}

/** How much wider than high a cell can be. */
const WIDER = 1.2;

/** The whole maze with its outer hedge, in the middle of its room. */
export function mazeLayout(cols: number, rows: number, { flat, wide }: Layout = UPRIGHT): MazeLayout {
  const [most, tall] = [flat.width / (cols + HEDGE), flat.height / (rows + HEDGE)];
  const cellY = Math.min(most, tall);
  const cellX = wide ? Math.min(most, cellY * WIDER) : cellY;
  const width = cellX * cols;
  const height = cellY * rows;
  return { x: flat.x + (flat.width - width) / 2, y: flat.y + (flat.height - height) / 2, cell: cellY, cellX, cellY, width, height };
}

/** Centre of a cell in logical units, for the 2D view. */
export const cellCentre = (layout: MazeLayout, col: number, row: number): { x: number; y: number } => ({
  x: layout.x + (col + 0.5) * layout.cellX,
  y: layout.y + (row + 0.5) * layout.cellY,
});

export const padButton = (direction: Dir, layout = UPRIGHT): Rect => layout.buttons[PAD.indexOf(direction)];

export function padAt(x: number, y: number, layout = UPRIGHT): Dir | null {
  if (layout.wide) {
    // The whole square of the cross, as far as the edges of the screen, cut along its two diagonals.
    const [{ width: size, y: middle }, { x: column }] = layout.buttons;
    const [right, down] = [x - (column + size / 2), y - (middle + size / 2)];
    const far = Math.max(Math.abs(right), Math.abs(down));
    if (far < size / 6 || right > size * 1.5 + 2 * GAP || down < -size * 1.5 - 2 * GAP) return null;
    return Math.abs(right) > Math.abs(down) ? (right < 0 ? 'left' : 'right') : down < 0 ? 'up' : 'down';
  }
  if (y < FIELD_HEIGHT || y > VIEW.height || x < 0 || x >= VIEW.width) return null;
  return PAD[Math.floor(x / ZONE)];
}
