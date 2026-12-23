/** Shared geometry, in logical units. The shell shows the canvas at about 336 x 494 CSS px for a 360 x 540 view. */

export const VIEW = { width: 360, height: 540 } as const;
/** Top strip with the level, the goal and the moves left. */
export const HUD_HEIGHT = 58;
/** Bottom strip with the round's buttons. */
export const BAR_Y = 484;
export const BAR_HEIGHT = VIEW.height - BAR_Y;
/** Board area between the HUD and the button bar. */
export const BOARD_TOP = HUD_HEIGHT + 6;
export const BOARD_HEIGHT = BAR_Y - BOARD_TOP - 6;

export interface BoardGeom {
  readonly cols: number;
  readonly rows: number;
  readonly cell: number;
  readonly originX: number;
  readonly originY: number;
}

export function boardGeom(cols: number, rows: number): BoardGeom {
  const cell = Math.max(36, Math.min(54, Math.floor((VIEW.width - 16) / cols), Math.floor(BOARD_HEIGHT / rows)));
  return {
    cols,
    rows,
    cell,
    originX: (VIEW.width - cols * cell) / 2,
    originY: BOARD_TOP + (BOARD_HEIGHT - rows * cell) / 2,
  };
}

export const centreX = (g: BoardGeom, col: number) => g.originX + (col + 0.5) * g.cell;
export const centreY = (g: BoardGeom, row: number) => g.originY + (row + 0.5) * g.cell;

/** fractional cell coordinates -> logical units */
export const fracX = (g: BoardGeom, x: number) => g.originX + x * g.cell;
export const fracY = (g: BoardGeom, y: number) => g.originY + y * g.cell;

/** Board point under a logical point, in fractional cells, or null outside the board rectangle. */
export function pointAt(g: BoardGeom, x: number, y: number): { x: number; y: number } | null {
  const col = (x - g.originX) / g.cell;
  const row = (y - g.originY) / g.cell;
  return col >= 0 && col < g.cols && row >= 0 && row < g.rows ? { x: col, y: row } : null;
}

export interface ButtonRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Bottom buttons. Heights are 50 logical units, above 44 CSS px at the shell scale. */
export function buttonRects(mode: 'aventure' | 'libre'): { prev: ButtonRect; next: ButtonRect; hint: ButtonRect; shuffle: ButtonRect } {
  const height = 50;
  const y = BAR_Y + (BAR_HEIGHT - height) / 2;
  if (mode === 'libre') {
    return {
      prev: { x: 8, y, width: 0, height },
      next: { x: 0, y, width: 0, height },
      hint: { x: 8, y, width: 168, height },
      shuffle: { x: 184, y, width: 168, height },
    };
  }
  return {
    prev: { x: 8, y, width: 56, height },
    hint: { x: 72, y, width: 216, height },
    next: { x: 296, y, width: 56, height },
    shuffle: { x: 0, y, width: 0, height },
  };
}

export function hitButton(rect: ButtonRect, x: number, y: number): boolean {
  return rect.width > 0 && x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}
