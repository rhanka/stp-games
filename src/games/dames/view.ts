/** Layout, hit testing and drawing. No state is changed here. */
import { withAlpha } from '../../gl/color';
import { drawUndo } from '../../gl/ivory';
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawDisc, drawFrame, drawInset, drawMarkBox, drawMarkDot, drawSquare, drawTable, woodsOf } from '../../gl/wood';
import { drawGround } from '../../gl3d/board/seat';
import { type Side, WHITE, columnOf, isKing, rowOf, squareAtCell } from './rules';

export const CELL = 33;
export const VIEW = { width: 336, height: 432 };
export const BOARD = { x: 3, y: 43, size: CELL * 10 };
/** The board of the 3D view, its frame and its pieces, between the two bars, with room under it for the arc. */
export const SEATED_AREA = { x: 0, y: 36, width: VIEW.width, height: 296 };
/** The line that says how to turn around the board. */
export const HELP_Y = 365;
/** The only button. 48 logical units stay above 44 CSS px down to a scale of 0.92. */
export const BACK_BUTTON = { x: 215, y: 382, width: 118, height: 48 };
/** What each player has taken, one above the other as the players are: beside the button, never over what stands on the table. */
const TAKEN_Y = [BACK_BUTTON.y + 12, BACK_BUTTON.y + 36] as const;
const PIECE_RADIUS = 13;

export interface Target {
  square: number;
  /** Piece jumped on the way, or null for a plain move. */
  victim: number | null;
}

/** What a player has taken. The page says who plays. */
export interface PlayerBar {
  side: Side;
  captures: number;
}

export interface Scene {
  board: readonly number[];
  /** True when black sits at the bottom. */
  flipped: boolean;
  /** Pieces that must capture, while none is selected. */
  mustCapture: readonly number[];
  selected: number | null;
  targets: readonly Target[];
  /** Pieces jumped by the capture in progress: they stay on the board until it ends. */
  taken: readonly number[];
  /** Squares already left by the capture in progress. Only the 3D view shows them. */
  trail: readonly number[];
  lastMove: { from: number; to: number } | null;
  cursor: number | null;
  /** Touched square where nothing can be done; its mark grows while `progress` goes from 0 to 1. */
  mark: { square: number; progress: number } | null;
  /** The piece standing on `to` is drawn between `from` and `to`. */
  moving: { from: number; to: number; progress: number } | null;
  /** The piece standing on `square` follows the pointer. */
  dragged: { square: number; x: number; y: number } | null;
  canGoBack: boolean;
  top: PlayerBar;
  bottom: PlayerBar;
}

export function centreOf(square: number, flipped: boolean): { x: number; y: number } {
  const shown = flipped ? 49 - square : square;
  return { x: BOARD.x + (columnOf(shown) + 0.5) * CELL, y: BOARD.y + (rowOf(shown) + 0.5) * CELL };
}

/**
 * Dark square nearest to a point. Light squares never matter, so each dark square owns a diamond that covers
 * the nearest quarter of its four neighbours: its side is 46.7 logical units, more than 44 CSS px at 360 px wide.
 */
export function squareAt(x: number, y: number, flipped: boolean): number | null {
  const column = Math.floor((x - BOARD.x) / CELL);
  const row = Math.floor((y - BOARD.y) / CELL);
  if (column < 0 || column > 9 || row < 0 || row > 9) return null;
  let nearest: number | null = null;
  let shortest = Infinity;
  for (const [dr, dc] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const shown = squareAtCell(row + dr, column + dc);
    if (shown === null) continue;
    const centre = centreOf(shown, false);
    const distance = Math.hypot(centre.x - x, centre.y - y);
    if (distance < shortest) {
      shortest = distance;
      nearest = flipped ? 49 - shown : shown;
    }
  }
  return nearest;
}

export function onBackButton(x: number, y: number): boolean {
  const { x: left, y: top, width, height } = BACK_BUTTON;
  return x >= left && x <= left + width && y >= top && y <= top + height;
}

export interface Palette {
  /** Lightest and darkest theme colours, whatever the mode: white pieces stay light, black ones dark. */
  paper: Color;
  ink: Color;
}

const palettes = new WeakMap<Theme, Palette>();

/** The palette of a theme, mixed once and kept: a frame builds none. */
export function paletteOf(theme: Theme): Palette {
  let palette = palettes.get(theme);
  if (!palette) palettes.set(theme, (palette = createPalette(theme)));
  return palette;
}

function createPalette(theme: Theme): Palette {
  const paper = theme.dark ? theme.text : theme.background;
  const ink = theme.dark ? theme.background : theme.text;
  return {
    paper,
    ink,
  };
}

function drawCrown(r: Renderer, x: number, y: number, color: Color): void {
  const top = y - 5;
  const base = y + 3;
  r.poly([x - 7, top, x - 7, base, x - 1, base], color);
  r.poly([x, top - 2, x - 4, base, x + 4, base], color);
  r.poly([x + 7, top, x + 1, base, x + 7, base], color);
  r.rect(x - 7, y + 4, 14, 2.5, color);
}

/** White pieces carry a ring, black pieces four studs, kings a crown: colour is never the only clue. */
function drawPiece(r: Renderer, cell: number, x: number, y: number, radius = PIECE_RADIUS): void {
  const white = cell > 0;
  const { ivory, ebony } = woodsOf(r.theme);
  const tone = white ? ivory : ebony;
  const { mark } = tone;
  drawDisc(r, x, y, radius, tone);
  const inner = radius * 0.66;
  if (white) {
    r.circle(x, y, inner, tone.edge, { stroke: 1.4 });
  } else {
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) r.circle(x + dx * inner, y + dy * inner, 1.4, mark);
  }
  if (isKing(cell)) drawCrown(r, x, y, mark);
}

export function drawCross(r: Renderer, palette: Palette, x: number, y: number): void {
  for (const [width, color] of [[6, palette.paper], [3, woodsOf(r.theme).alarm]] as const) {
    r.line(x - 6, y - 6, x + 6, y + 6, width, color);
    r.line(x - 6, y + 6, x + 6, y - 6, width, color);
  }
}

function drawBrackets(r: Renderer, x: number, y: number, color: Color): void {
  const edge = CELL / 2 - 2.5;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    r.line(x + sx * edge, y + sy * edge, x + sx * (edge - 7), y + sy * edge, 2.5, color);
    r.line(x + sx * edge, y + sy * edge, x + sx * edge, y + sy * (edge - 7), 2.5, color);
  }
}

/** A question mark in the corner of the square, clear of the finger and of the piece. */
function drawMark(r: Renderer, palette: Palette, x: number, y: number, progress: number): void {
  r.rect(x - CELL / 2, y - CELL / 2, CELL, CELL, withAlpha(palette.ink, 0.15));
  drawQuestion(r, palette, x + CELL / 2 - 7, y - CELL / 2 + 7, progress);
}

/** The badge of a touch that starts nothing. */
export function drawQuestion(r: Renderer, palette: Palette, cx: number, cy: number, progress: number): void {
  const scale = r.reducedMotion ? 1 : 0.6 + 0.4 * progress;
  r.circle(cx, cy, 9 * scale, palette.paper);
  r.circle(cx, cy, 7.5 * scale, palette.ink);
  r.text('?', cx, cy, 11 * scale, palette.paper, { weight: 'bold' });
}

const TAKEN_SIZE = 9;

/** What a player has taken, once there is something: nothing is written over the table for a zero. */
function drawTaken(r: Renderer, bar: PlayerBar, y: number, room: number): void {
  if (bar.captures === 0) return;
  const text = `Prises : ${bar.captures}`;
  drawGround(r, 0, y - 11, 38 + r.measureText(text, 14), 22, room);
  drawPiece(r, bar.side, 14, y, TAKEN_SIZE);
  r.text(text, 30, y, 14, room > 0.5 ? r.theme.text : woodsOf(r.theme).ink, { align: 'left' });
}

/** Pieces taken and button: the same over the 2D board and over the 3D one, where each has a ground. `room` is 0 over the 2D board. */
export function drawOver(r: Renderer, scene: Scene, room = 0): void {
  drawTaken(r, scene.top, TAKEN_Y[0], room);
  drawTaken(r, scene.bottom, TAKEN_Y[1], room);
  drawUndo(r, BACK_BUTTON, scene.canGoBack ? 'ready' : 'flat');
}

/** The 2D board and all that is on it, but for the piece in hand. */
export function drawFlat(r: Renderer, scene: Scene): void {
  const { theme } = r;
  const palette = paletteOf(theme);
  const at = (square: number) => centreOf(square, scene.flipped);
  const fillSquare = (square: number, color: Color) => {
    const { x, y } = at(square);
    r.rect(x - CELL / 2, y - CELL / 2, CELL, CELL, color);
  };

  const woods = woodsOf(theme);
  drawTable(r);
  drawFrame(r, BOARD.x, BOARD.y, BOARD.size, BOARD.size, woods.frame, 3, 5);
  for (let index = 0; index < 100; index++) {
    const [row, column] = [Math.floor(index / 10), index % 10];
    drawSquare(r, BOARD.x + column * CELL, BOARD.y + row * CELL, CELL, (row + column) % 2 === 1, index);
  }
  drawInset(r, BOARD.x, BOARD.y, BOARD.size, BOARD.size, 2);
  for (let square = 0; square < 50; square++) {
    if (scene.board[square] !== 0) continue;
    const { x, y } = at(square);
    // As large as the dot of a possible move allows, in the colour that contrasts most with the square.
    r.text(String(square + 1), x - CELL / 2 + 2, y - CELL / 2 + 6, 10, woods.ink, { align: 'left' });
  }

  if (scene.lastMove) {
    for (const square of [scene.lastMove.from, scene.lastMove.to]) {
      const { x, y } = at(square);
      r.rect(x - CELL / 2 + 1, y - CELL / 2 + 1, CELL - 2, CELL - 2, withAlpha(palette.paper, 0.75), { stroke: 1.5 });
    }
  }
  for (const square of scene.mustCapture) {
    const { x, y } = at(square);
    fillSquare(square, woods.brass);
    drawBrackets(r, x, y, woods.markRim);
  }
  if (scene.selected !== null) fillSquare(scene.selected, woods.mark);

  const { moving, dragged } = scene;
  for (let square = 0; square < 50; square++) {
    const cell = scene.board[square];
    if (cell === 0 || square === moving?.to || square === dragged?.square) continue;
    const { x, y } = at(square);
    const taken = scene.taken.includes(square);
    drawPiece(r, cell, x, y);
    if (square === scene.selected) r.circle(x, y, PIECE_RADIUS + 2.5, woods.markRim, { stroke: 2 });
    if (taken) {
      r.circle(x, y + 1, PIECE_RADIUS + 2, withAlpha(woods.walnut, 0.55));
      drawCross(r, palette, x, y);
    }
  }

  for (const { square, victim } of scene.targets) {
    const { x, y } = at(square);
    if (victim !== null) {
      const jumped = at(victim);
      r.circle(jumped.x, jumped.y, PIECE_RADIUS + 3, palette.paper, { stroke: 3.5 });
      r.circle(jumped.x, jumped.y, PIECE_RADIUS + 2.4, woods.alarm, { stroke: 2.2 });
      r.circle(x, y, 11.5, palette.paper, { stroke: 2 });
    }
    drawMarkDot(r, x, y, 6);
  }

  if (scene.cursor !== null) {
    const { x, y } = at(scene.cursor);
    const half = CELL / 2;
    drawMarkBox(r, x - half - 1, y - half - 1, CELL + 2, CELL + 2, 5);
  }

  if (scene.mark) {
    const { x, y } = at(scene.mark.square);
    drawMark(r, palette, x, y, scene.mark.progress);
  }

  if (moving) {
    const from = at(moving.from);
    const to = at(moving.to);
    const t = r.reducedMotion ? 1 : moving.progress * moving.progress * (3 - 2 * moving.progress);
    const lift = 1.5 * Math.sin(Math.PI * t);
    drawPiece(r, scene.board[moving.to], from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, PIECE_RADIUS + lift);
  }
}

export function drawDragged(r: Renderer, { board, dragged }: Scene): void {
  if (dragged) drawPiece(r, board[dragged.square], dragged.x, dragged.y, PIECE_RADIUS + 3);
}

/** Name of a side in the plural, used by every message. */
export const sideName = (side: Side): string => (side === WHITE ? 'blancs' : 'noirs');
