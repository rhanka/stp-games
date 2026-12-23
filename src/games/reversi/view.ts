/** The 2D view: the board from above, on the table, and the two plates that count the discs. */
import { worded, type Words } from '../../core/words';
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { drawDisc as drawRound, drawInset, drawMarkBox, drawMarkDot, drawMarkRing, drawPlate, drawSign, drawTable, woodsOf } from '../../gl/wood';
import { type Board, type LegalMove, type Player, columnOf, opponent, rowOf } from './rules';

export const VIEW_WIDTH = 360;
export const VIEW_HEIGHT = 460;

/**
 * Board geometry in logical units: 45-unit cells spanning the whole width.
 * The view is short enough that the shell scales it by width at 360 px across,
 * so a cell renders at about 42 CSS px: the most 8 columns can reach there.
 */
export const BOARD_LEFT = 0;
export const BOARD_TOP = 70;
export const CELL_SIZE = 45;
export const BOARD_SIZE = CELL_SIZE * 8;

export function cellCenter(index: number): { x: number; y: number } {
  return {
    x: BOARD_LEFT + columnOf(index) * CELL_SIZE + CELL_SIZE / 2,
    y: BOARD_TOP + rowOf(index) * CELL_SIZE + CELL_SIZE / 2,
  };
}

/** The discs that turn in the 2D view now: those of `flips`, one after the other, `step` seconds apart. */
export interface Turning { readonly placed: number; readonly flips: readonly number[]; readonly mover: Player; readonly step: number; time: number }

/** What both views show now. The game writes in the same object each time. */
export interface Scene {
  board: Board;
  counts: readonly [number, number];
  turn: Player;
  /** Null while the round goes on or without a winner. */
  winner: Player | null;
  ended: boolean;
  /** Where the player can go now; none while the other side plays. */
  legal: readonly LegalMove[];
  /** The square aimed at, while someone can play. */
  cursor: number | null;
  lastMove: number | null;
  turning: Turning | null;
  elapsed: number;
  names: readonly [string, string];
}

/** Around the plate of who plays and of who wins, on ivory in both lights. */
const BRASS_EDGE: Color = [0.64, 0.4, 0.1, 1];
const WINS: Color = [0.17, 0.42, 0.2, 1];
/** Names match the drawn symbols: a centre point, and a diamond. */
export const SIGNS = ['Point', 'Losange'] as const;

function ellipsePoints(cx: number, cy: number, rx: number, ry: number): number[] {
  const points: number[] = [];
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    points.push(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry);
  }
  return points;
}

/**
 * A disc, distinguished by a drawn symbol as well as its colour: player 0 is black and carries a centre point,
 * player 1 is of ivory with a centre diamond. `scaleX` squashes the disc edge-on for the flip animation.
 */
function drawDisc(r: Renderer, cx: number, cy: number, radius: number, player: Player, scaleX = 1): void {
  const { ebony, ivory } = woodsOf(r.theme);
  const tone = player === 0 ? ebony : ivory;
  if (scaleX > 0.98) {
    drawRound(r, cx, cy, radius, tone);
    drawSign(r, cx, cy, radius, player === 0 ? 'point' : 'diamond', tone);
    return;
  }
  r.poly(ellipsePoints(cx, cy + 2, Math.max(2.4, radius * scaleX), radius), tone.edge);
  r.poly(ellipsePoints(cx, cy, Math.max(1.6, radius * scaleX), radius), tone.face);
  if (scaleX <= 0.35) return;
  const reach = radius * (player === 0 ? 0.32 : 0.44);
  if (player === 0) r.poly(ellipsePoints(cx, cy, Math.max(0.6, reach * scaleX), reach), tone.mark);
  else r.poly([cx, cy - reach, cx + reach * scaleX, cy, cx, cy + reach, cx - reach * scaleX, cy], tone.mark);
}

const CARD = { width: 172, height: 54 };
const RIM = { radius: 12, stroke: 3 };
const LEFT = { align: 'left' } as const;
const LEFT_BOLD = { align: 'left', weight: 'bold' } as const;
const RIGHT_BOLD = { align: 'right', weight: 'bold' } as const;

/** A plate for each side: a miniature of its disc, colour and sign, its owner and its count. The one who plays has a rim of brass. */
export function drawCards(r: Renderer, { counts, turn, winner, ended, names }: Scene, y: number): void {
  const { mark } = woodsOf(r.theme).ivory;
  for (const player of [0, 1] as const) {
    const x = player * (VIEW_WIDTH - CARD.width);
    drawPlate(r, x + 2, y, CARD.width - 4, CARD.height, 12);
    if (winner === player || (!ended && turn === player)) r.rect(x + 2, y, CARD.width - 4, CARD.height - 2.5, winner === player ? WINS : BRASS_EDGE, RIM);
    drawDisc(r, x + 27, y + CARD.height / 2 - 1, 16, player);
    r.text(names[player], x + 50, y + 18.5, 14, mark, LEFT_BOLD);
    r.text(player === 0 ? 'Disque point' : 'Disque losange', x + 50, y + 36.5, 12, mark, LEFT);
    r.text(String(counts[player]), x + CARD.width - 16, y + 26, 22, mark, RIGHT_BOLD);
  }
}

/** Under the board. */
const HELP: Words = ['Touche une case marquée pour jouer.', 'Flèches + Entrée · X : coup légal suivant.'];

export function drawFlat(r: Renderer, scene: Scene): void {
  const { board, legal, cursor, lastMove, turn, turning, elapsed } = scene;
  const woods = woodsOf(r.theme);
  drawTable(r);
  drawCards(r, scene, 4);

  // Squares of two greens, far enough apart to read in both lights, with a groove between them.
  for (let index = 0; index < 64; index++) {
    const [row, column] = [rowOf(index), columnOf(index)];
    const fill = (row + column) % 2 === 0 ? woods.felt : woods.feltDark;
    r.rect(BOARD_LEFT + column * CELL_SIZE, BOARD_TOP + row * CELL_SIZE, CELL_SIZE, CELL_SIZE, fill);
  }
  for (let i = 1; i < 8; i++) {
    const along = i * CELL_SIZE;
    r.line(BOARD_LEFT + along, BOARD_TOP, BOARD_LEFT + along, BOARD_TOP + BOARD_SIZE, 1.5, woods.feltLine);
    r.line(BOARD_LEFT, BOARD_TOP + along, BOARD_LEFT + BOARD_SIZE, BOARD_TOP + along, 1.5, woods.feltLine);
  }
  drawInset(r, BOARD_LEFT, BOARD_TOP, BOARD_SIZE, BOARD_SIZE);
  r.rect(BOARD_LEFT, BOARD_TOP - 7, BOARD_SIZE, 7, woods.frame.face);
  r.rect(BOARD_LEFT, BOARD_TOP - 7, BOARD_SIZE, 1.5, woods.frame.light);
  r.rect(BOARD_LEFT, BOARD_TOP + BOARD_SIZE, BOARD_SIZE, 8, woods.frame.face);
  r.rect(BOARD_LEFT, BOARD_TOP + BOARD_SIZE + 6, BOARD_SIZE, 2, woods.frame.edge);

  // Legal-move hints on a human turn: a dot, and a ghost disc under the cursor.
  const pulse = r.reducedMotion ? 4.5 : 4.5 + 1.2 * Math.sin(elapsed * 4);
  for (const { index } of legal) {
    const centre = cellCenter(index);
    if (index === cursor) r.circle(centre.x, centre.y, 17, withAlpha((turn === 0 ? woods.ebony : woods.ivory).face, 0.45));
    drawMarkDot(r, centre.x, centre.y, index === cursor ? 6 : pulse);
  }

  // Discs, with the flip animation while it runs (the settled position under reduced motion).
  for (let index = 0; index < 64; index++) {
    const cell = board[index];
    if (cell === null) continue;
    const centre = cellCenter(index);
    let shown: Player = cell;
    let scaleX = 1;
    let radius = 18;
    if (turning && !r.reducedMotion) {
      if (index === turning.placed) {
        const progress = Math.min(1, turning.time / 0.22);
        radius = 18 * (0.65 + 0.35 * progress + 0.08 * Math.sin(Math.PI * progress));
      } else {
        const place = turning.flips.indexOf(index);
        if (place >= 0) {
          const local = Math.min(1, Math.max(0, (turning.time - place * turning.step) / 0.26));
          scaleX = Math.abs(Math.cos(Math.PI * local));
          if (local < 0.5) shown = opponent(turning.mover);
        }
      }
    }
    drawDisc(r, centre.x, centre.y, radius, shown, scaleX);
  }

  // The square just played, and the keyboard/touch cursor on a human turn.
  if (lastMove !== null && board[lastMove] !== null) {
    const centre = cellCenter(lastMove);
    drawMarkRing(r, centre.x, centre.y, 20);
  }
  if (cursor !== null) {
    const centre = cellCenter(cursor);
    drawMarkBox(r, centre.x - CELL_SIZE / 2 + 2, centre.y - CELL_SIZE / 2 + 2, CELL_SIZE - 4, CELL_SIZE - 4);
  }
  r.text(worded(HELP), VIEW_WIDTH / 2, BOARD_TOP + BOARD_SIZE + 19.5, 12, woods.ink);
}
