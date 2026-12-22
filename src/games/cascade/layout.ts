/** Positions in logical units, shared by drawing and pointer input. */
import { COLUMNS, ROWS } from './rules';

export const VIEW = { width: 360, height: 508 };
export const CELL = 30;
export const WELL = { x: 8, y: 8, width: COLUMNS * CELL, height: ROWS * CELL };
export const PANEL = { x: 258, y: 8, width: 94 };

export type ButtonId = 'left' | 'right' | 'rotate' | 'down' | 'drop';
export interface Button { id: ButtonId; label: string; x: number; y: number; width: number; height: number }

const BUTTON_WIDTH = 64;
const BUTTON_GAP = 6;

/** The instant drop sits at the far end, away from the turn button, to avoid dropping by mistake. */
export const BUTTONS: readonly Button[] = (
  [['left', 'Gauche'], ['right', 'Droite'], ['rotate', 'Tourner'], ['down', 'Bas'], ['drop', 'Poser']] as const
).map(([id, label], i) => ({
  id, label, x: 8 + i * (BUTTON_WIDTH + BUTTON_GAP), y: 438, width: BUTTON_WIDTH, height: 62,
}));

/**
 * The button at this position. Half of each gap belongs to its neighbours and the outer buttons reach the edges of the
 * view, so no tap in the button row counts as a tap on the well.
 */
export function buttonAt(x: number, y: number): ButtonId | null {
  const margin = BUTTON_GAP / 2;
  if (x < 0 || x > VIEW.width || y < BUTTONS[0].y - margin || y > VIEW.height) return null;
  const index = Math.floor((x - BUTTONS[0].x + margin) / (BUTTON_WIDTH + BUTTON_GAP));
  return BUTTONS[Math.max(0, Math.min(BUTTONS.length - 1, index))].id;
}
