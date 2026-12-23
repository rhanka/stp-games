/** Layout, hit testing and drawing. No state is changed here. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawGround } from '../../gl3d/board/seat';
import { type Side, WHITE, columnOf, isKing, rowOf, squareAtCell } from './rules';

export const CELL = 33;
export const VIEW = { width: 336, height: 432 };
export const BOARD = { x: 3, y: 43, size: CELL * 10 };
const TOP_BAR_Y = 20;
const BOTTOM_BAR_Y = 406;
/** The board of the 3D view, its frame and its pieces, between the two bars, with room under it for the arc. */
export const SEATED_AREA = { x: 0, y: 36, width: VIEW.width, height: 296 };
/** The line that says how to turn around the board. */
export const HELP_Y = 365;
/** The only button. 48 logical units stay above 44 CSS px down to a scale of 0.92. */
export const BACK_BUTTON = { x: 215, y: 382, width: 118, height: 48 };
const PIECE_RADIUS = 13;

export interface Target {
  square: number;
  /** Piece jumped on the way, or null for a plain move. */
  victim: number | null;
}

export interface PlayerBar {
  name: string;
  side: Side;
  captures: number;
  active: boolean;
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
  light: Color;
  dark: Color;
}

export function paletteOf(theme: Theme): Palette {
  const paper = theme.dark ? theme.text : theme.background;
  const ink = theme.dark ? theme.background : theme.text;
  return {
    paper,
    ink,
    light: mix(paper, ink, theme.dark ? 0.2 : 0.06),
    dark: mix(mix(paper, ink, theme.dark ? 0.55 : 0.42), theme.accent, 0.2),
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
function drawPiece(r: Renderer, palette: Palette, cell: number, x: number, y: number, radius = PIECE_RADIUS, alpha = 1): void {
  const white = cell > 0;
  const fill = withAlpha(white ? palette.paper : palette.ink, alpha);
  const mark = withAlpha(white ? palette.ink : palette.paper, alpha);
  r.circle(x, y + 1.5, radius, withAlpha(palette.ink, 0.35 * alpha));
  r.circle(x, y, radius, fill);
  r.circle(x, y, radius, mark, { stroke: 1.2 });
  const inner = radius * 0.76;
  if (white) {
    r.circle(x, y, inner, withAlpha(palette.ink, 0.55 * alpha), { stroke: 1.2 });
  } else {
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) r.circle(x + dx * inner, y + dy * inner, 1.4, mark);
  }
  if (isKing(cell)) drawCrown(r, x, y, mark);
}

export function drawCross(r: Renderer, palette: Palette, x: number, y: number): void {
  for (const [width, color] of [[6, palette.paper], [3, r.theme.error]] as const) {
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

const capturesOf = (bar: PlayerBar) => `Prises : ${bar.captures}`;

function drawBar(r: Renderer, palette: Palette, bar: PlayerBar, y: number, twoLines: boolean): void {
  const { theme } = r;
  if (bar.active) r.poly([4, y - 7, 4, y + 7, 12, y], theme.accent);
  drawPiece(r, palette, bar.side, 30, y);
  r.text(bar.name, 52, twoLines ? y - 9 : y, 15, theme.text, { align: 'left', weight: bar.active ? 'bold' : 'normal' });
  const captures = capturesOf(bar);
  if (twoLines) r.text(captures, 52, y + 10, 13, theme.textSecondary, { align: 'left' });
  else r.text(captures, VIEW.width - 6, y, 13, theme.textSecondary, { align: 'right' });
}

function drawBackButton(r: Renderer, enabled: boolean): void {
  const { theme } = r;
  const { x, y, width, height } = BACK_BUTTON;
  if (enabled) r.rect(x, y, width, height, theme.accent, { radius: 10 });
  else r.rect(x, y, width, height, theme.border, { radius: 10, stroke: 1.5 });
  const color = enabled ? theme.accentText : theme.textMuted;
  const middle = y + height / 2;
  r.line(x + 16, middle, x + 28, middle, 2, color);
  r.line(x + 16, middle, x + 21, middle - 5, 2, color);
  r.line(x + 16, middle, x + 21, middle + 5, 2, color);
  r.text('Revenir', x + 38, middle, 15, color, { align: 'left', weight: enabled ? 'bold' : 'normal' });
}

/** Players and button: the same over the 2D board and over the 3D one, where each has a ground. `room` is 0 over the 2D board. */
export function drawOver(r: Renderer, scene: Scene, room = 0): void {
  const palette = paletteOf(r.theme);
  // The room is seen between the name and the captures.
  const [name, captures] = [r.measureText(scene.top.name, 15, { weight: scene.top.active ? 'bold' : 'normal' }), r.measureText(capturesOf(scene.top), 13)];
  drawGround(r, 0, TOP_BAR_Y - 15, 62 + name, 30, room);
  drawGround(r, VIEW.width - captures - 16, TOP_BAR_Y - 15, captures + 16, 30, room);
  drawGround(r, 0, BOTTOM_BAR_Y - 24, BACK_BUTTON.x - 6, 48, room);
  drawGround(r, BACK_BUTTON.x, BACK_BUTTON.y, BACK_BUTTON.width, BACK_BUTTON.height, room);
  drawBar(r, palette, scene.top, TOP_BAR_Y, false);
  drawBar(r, palette, scene.bottom, BOTTOM_BAR_Y, true);
  drawBackButton(r, scene.canGoBack);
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

  r.clear();
  // Only a frame: a full sheet would darken the board while it appears over the 3D one.
  r.rect(BOARD.x - 3, BOARD.y - 3, BOARD.size + 6, BOARD.size + 6, palette.ink, { radius: 4, stroke: 3.5 });
  r.rect(BOARD.x, BOARD.y, BOARD.size, BOARD.size, palette.light);
  for (let square = 0; square < 50; square++) {
    fillSquare(square, palette.dark);
    if (scene.board[square] === 0) {
      const { x, y } = at(square);
      // As large as the dot of a possible move allows, in the colour that contrasts most with the square.
      r.text(String(square + 1), x - CELL / 2 + 2, y - CELL / 2 + 6, 10, palette.ink, { align: 'left' });
    }
  }

  if (scene.lastMove) {
    for (const square of [scene.lastMove.from, scene.lastMove.to]) {
      const { x, y } = at(square);
      r.rect(x - CELL / 2 + 1, y - CELL / 2 + 1, CELL - 2, CELL - 2, withAlpha(palette.paper, 0.75), { stroke: 1.5 });
    }
  }
  for (const square of scene.mustCapture) {
    const { x, y } = at(square);
    fillSquare(square, mix(palette.dark, theme.warning, 0.75));
    drawBrackets(r, x, y, palette.paper);
  }
  if (scene.selected !== null) fillSquare(scene.selected, theme.accent);

  const { moving, dragged } = scene;
  for (let square = 0; square < 50; square++) {
    const cell = scene.board[square];
    if (cell === 0 || square === moving?.to || square === dragged?.square) continue;
    const { x, y } = at(square);
    const taken = scene.taken.includes(square);
    drawPiece(r, palette, cell, x, y, PIECE_RADIUS, taken ? 0.45 : 1);
    if (square === scene.selected) r.circle(x, y, PIECE_RADIUS + 2.5, palette.paper, { stroke: 2 });
    if (taken) drawCross(r, palette, x, y);
  }

  for (const { square, victim } of scene.targets) {
    const { x, y } = at(square);
    if (victim !== null) {
      const jumped = at(victim);
      r.circle(jumped.x, jumped.y, PIECE_RADIUS + 3, palette.paper, { stroke: 3.5 });
      r.circle(jumped.x, jumped.y, PIECE_RADIUS + 2.4, theme.error, { stroke: 2.2 });
      r.circle(x, y, 11.5, palette.paper, { stroke: 2 });
    }
    r.circle(x, y, 7.5, palette.paper);
    r.circle(x, y, 5, theme.accent);
  }

  if (scene.cursor !== null) {
    const { x, y } = at(scene.cursor);
    const half = CELL / 2;
    r.rect(x - half - 2, y - half - 2, CELL + 4, CELL + 4, palette.paper, { radius: 6, stroke: 5 });
    r.rect(x - half - 1, y - half - 1, CELL + 2, CELL + 2, theme.accent, { radius: 5, stroke: 3 });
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
    drawPiece(r, palette, scene.board[moving.to], from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, PIECE_RADIUS + lift);
  }
}

export function drawDragged(r: Renderer, { board, dragged }: Scene): void {
  if (dragged) drawPiece(r, paletteOf(r.theme), board[dragged.square], dragged.x, dragged.y, PIECE_RADIUS + 3);
}

/** Name of a side in the plural, used by every message. */
export const sideName = (side: Side): string => (side === WHITE ? 'blancs' : 'noirs');
