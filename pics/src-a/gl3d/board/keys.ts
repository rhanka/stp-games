/** The arrow keys on a board that the player has turned: an arrow goes where the player sees it go. */
import type { BoardSize } from './board';

export interface BoardStep {
  columns: number;
  rows: number;
}

const QUARTER = Math.PI / 2;
/** A turn by steps of the keyboard stops exactly between two directions: the numbers must not choose there. */
const NEAR = 1e-6;

/**
 * The step on the board for an arrow of the screen, `across` to the right and `down` towards the player. `yaw`: of the eye, as shown now.
 * Of the directions of the board, it is the one seen the closest to the arrow; between two of them, the one of the view nearer the front.
 * A board of one row has two directions only: they change sides once the eye has passed behind, and from the side they are those of the front.
 */
export function seenStep({ rows }: BoardSize, yaw: number, across: number, down: number): BoardStep {
  const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const away = Math.abs(turn);
  if (rows === 1) return { columns: away > QUARTER + NEAR ? -across : across, rows: 0 };
  const quarter = Math.sign(turn) * Math.max(0, Math.ceil((away - NEAR) / QUARTER - 0.5));
  const [cos, sin] = [Math.round(Math.cos(quarter * QUARTER)), Math.round(Math.sin(quarter * QUARTER))];
  return { columns: across * cos + down * sin, rows: down * cos - across * sin };
}
