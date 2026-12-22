/** Shared geometry, in logical units. At 360 x 640 the shell scales the view by about 0.915, so 14 units of text are about 13 CSS px and the 54-unit pads 49 CSS px. */
import type { Dir } from './rules';

export const VIEW = { width: 360, height: 540 };
/** The maze fills the view down to this line; the direction buttons sit below it. */
export const FIELD_HEIGHT = 474;
/** Height of the strip over the maze, for the wave, the lives and the bonus timer. */
export const HUD_HEIGHT = 34;

export interface MazeLayout {
  x: number;
  y: number;
  cell: number;
  width: number;
  height: number;
}

/** The whole maze, centred in the field below the strip. */
export function mazeLayout(cols: number, rows: number): MazeLayout {
  const availableW = VIEW.width - 12;
  const availableH = FIELD_HEIGHT - HUD_HEIGHT - 8;
  const cell = Math.min(availableW / cols, availableH / rows);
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
