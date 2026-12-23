/** The 2D view: the grid seen from the front, on its foot. The 3D view stands at the same place, so that a column is under the same finger. */
import type { Renderer } from '../../core/contract';
import { withAlpha } from '../../gl/color';
import { drawDisc, drawHole, drawMarkRing, drawSign, woodsOf, drawTable } from '../../gl/wood';
import { COLUMNS, ROWS, type Board, type Player } from './rules';

export const CELL = 48;
/** Room for the piece waiting above the board. */
export const TOP = 56;
/** Foot of the lowest row. */
export const FOOT = TOP + ROWS * CELL;
export const VIEW = { width: COLUMNS * CELL, height: FOOT + 48 };
const RADIUS = 19;

export const centreX = (column: number) => (column + 0.5) * CELL;
export const centreY = (row: number) => TOP + (row + 0.5) * CELL;

/** What both views show now. */
export interface Scene {
  board: Board;
  /** The disc in the air, with the height of its middle in logical units of the 2D view. It is already on the board. */
  falling: { readonly cell: number; readonly player: Player; readonly y: number } | null;
  /** The last disc that landed, and how high it bounces now, in cells. */
  landed: { readonly cell: number; readonly height: number } | null;
  /** The column aimed at, while someone can play. */
  aimed: number | null;
  player: Player;
  winners: readonly number[];
  /** Before the first move: the 3D view says that it turns. */
  fresh: boolean;
}

export const columnAt = (x: number, y: number): number | null =>
  x >= 0 && x < VIEW.width && y >= 0 && y <= VIEW.height ? Math.floor(x / CELL) : null;

export function drawFlat(r: Renderer, { board, falling, landed, aimed, player, winners }: Scene): void {
  const { lacquer, hole, shine, shades, frame } = woodsOf(r.theme);
  drawTable(r);
  if (aimed !== null) drawPiece(r, centreX(aimed), TOP / 2, player);
  // The foot, wider than the grid is thick: it stands on the table.
  r.rect(4, FOOT + 22, VIEW.width - 8, 9, shades[1], { radius: 4 });
  for (const x of [10, VIEW.width - 58]) {
    r.rect(x, FOOT + 6, 48, 20, frame.edge, { radius: 5 });
    r.rect(x, FOOT + 6, 48, 17, frame.face, { radius: 5 });
  }
  r.rect(0, FOOT - 4, VIEW.width, 20, frame.edge, { radius: 6 });
  r.rect(0, FOOT - 4, VIEW.width, 17, frame.face, { radius: 6 });
  r.rect(4, FOOT + 0.5, VIEW.width - 8, 1.5, frame.light);
  // The board: a thick plate in blue lacquer, with a slit over each column.
  r.rect(0, TOP - 4, VIEW.width, ROWS * CELL + 4, lacquer.light, { radius: 10 });
  r.rect(0, TOP - 2.5, VIEW.width, ROWS * CELL + 2.5, lacquer.face, { radius: 10 });
  r.rect(0, FOOT - 4, VIEW.width, 4, lacquer.edge, { radius: 2 });
  if (aimed !== null) r.rect(aimed * CELL + 2, TOP - 1, CELL - 4, ROWS * CELL - 3, shine, { radius: 8 });

  board.forEach((cell, index) => {
    const x = centreX(index % COLUMNS);
    const y = centreY(Math.floor(index / COLUMNS));
    drawHole(r, x, y, RADIUS + 0.5, lacquer);
    const moves = !r.reducedMotion && (falling?.cell === index || (landed?.cell === index && landed.height > 0));
    if (cell === 0 || moves) return;
    drawPiece(r, x, y, cell);
    if (winners.includes(index)) drawMarkRing(r, x, y, RADIUS + 2);
    else if (winners.length > 0) r.circle(x, y, RADIUS + 0.5, withAlpha(hole, 0.6));
  });
  if (r.reducedMotion) return;
  if (landed && landed.height > 0) {
    drawPiece(r, centreX(landed.cell % COLUMNS), centreY(Math.floor(landed.cell / COLUMNS)) - landed.height * CELL, board[landed.cell] as Player);
  }
  if (falling) drawPiece(r, centreX(falling.cell % COLUMNS), falling.y, falling.player);
}

/** The mark tells the sides apart without the colour. */
function drawPiece(r: Renderer, x: number, y: number, player: Player) {
  const { red, yellow } = woodsOf(r.theme);
  const tone = player === 1 ? red : yellow;
  drawDisc(r, x, y - 1, RADIUS - 1, tone, false);
  drawSign(r, x, y - 0.5, RADIUS - 1, player === 1 ? 'ring' : 'cross', tone);
}
