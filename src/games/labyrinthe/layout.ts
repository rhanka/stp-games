/** Shared geometry, in logical units. At 360 x 640 the shell scales the view by about 0.915, so 14 units of text are about 13 CSS px and the 54-unit pads 49 CSS px. */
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

export interface MazeLayout {
  /** Top left corner of the first cell. The outer hedge stands half outside. */
  x: number;
  y: number;
  cell: number;
  width: number;
  height: number;
}

/** The whole maze with its outer hedge, centred in the field below the strip. */
export function mazeLayout(cols: number, rows: number): MazeLayout {
  const availableW = VIEW.width - 12;
  const availableH = FIELD_HEIGHT - HUD_HEIGHT - 8;
  const cell = Math.min(availableW / (cols + HEDGE), availableH / (rows + HEDGE));
  const width = cell * cols;
  const height = cell * rows;
  return {
    x: (VIEW.width - width) / 2,
    y: HUD_HEIGHT + (availableH - height) / 2,
    cell,
    width,
    height,
  };
}

/** Centre of a cell in logical units, for the 2D view. */
export const cellCentre = (layout: MazeLayout, col: number, row: number): { x: number; y: number } => ({
  x: layout.x + (col + 0.5) * layout.cell,
  y: layout.y + (row + 0.5) * layout.cell,
});

/** Left to right. Each touch zone is 90 x 66 units, so it stays above 44 CSS px at 360 x 640. */
export const PAD: readonly Dir[] = ['left', 'down', 'up', 'right'];
const ZONE = VIEW.width / PAD.length;

export function padButton(direction: Dir): { x: number; y: number; width: number; height: number } {
  return { x: PAD.indexOf(direction) * ZONE + 4, y: FIELD_HEIGHT + 6, width: ZONE - 8, height: VIEW.height - FIELD_HEIGHT - 12 };
}

export function padAt(x: number, y: number): Dir | null {
  if (y < FIELD_HEIGHT || y > VIEW.height || x < 0 || x >= VIEW.width) return null;
  return PAD[Math.floor(x / ZONE)];
}
