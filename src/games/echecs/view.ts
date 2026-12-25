/** Draws a game of chess. Reads the scene, never changes it. */
import { withAlpha } from '../../gl/color';
import { drawUndo } from '../../gl/ivory';
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawAlarmSquare, drawInset, drawMarkBox, drawMarkDot, drawMarkRing, drawSquare, drawTable, woodsOf } from '../../gl/wood';
import { drawGround } from '../../gl3d/board/seat';
import {
  BOARD, BOARD_BOTTOM, BOARD_TOP, PROMOTION_PANEL, SQUARE, TAKE_BACK_BUTTON,
  promotionTile, squarePosition, type Box,
} from './layout';
import { drawPiece, tones } from './pieces';
import {
  PROMOTIONS, castlingRook, isEnPassant, moveFrom, moveTo,
  type Match, type Move, type PlayedMove, type Side,
} from './rules';
import { promotionNames } from './sentences';
import { texts } from './texts';

export interface Scene {
  readonly match: Match;
  /** Side whose first row is at the bottom of the screen. */
  readonly bottom: Side;
  readonly selected: number;
  /** Legal moves of the selected piece. */
  readonly targets: readonly Move[];
  /** Keyboard cursor, or null when the keyboard is not in use. */
  readonly focus: { readonly square: number; readonly onButton: boolean; readonly button?: number } | null;
  /** Square under the finger while it is held down, or -1. */
  readonly hover: number;
  readonly drag: { readonly square: number; readonly x: number; readonly y: number } | null;
  /** A finger is down: a board that turned now would put another square under it. */
  readonly held: boolean;
  /** Move being shown, from 0 to 1. */
  readonly animation: { readonly played: PlayedMove; readonly progress: number } | null;
  /** Touched square where nothing can start; its mark grows while `progress` goes from 0 to 1. */
  readonly mark: { readonly square: number; readonly progress: number } | null;
  /** Promotion being chosen; `index` is the marked choice, or -1. */
  readonly promotion: { readonly index: number } | null;
  /** Name of the player of each side. */
  readonly canTakeBack: boolean;
  /** Before the first move of the player: the 3D view says that it turns. */
  readonly showsHelp: boolean;
  /** In a lesson: what it says, what it lights, and its two buttons. */
  readonly school?: Lesson | null;
}
export interface Lesson {
  readonly lit: readonly number[];
  readonly arrow: { readonly from: number; readonly to: number } | null;
  /** Around a square; `x`, `y` is its corner. */
  drawLight(r: Renderer, x: number, y: number): void;
  drawArrow(r: Renderer, x1: number, y1: number, x2: number, y2: number): void;
  /** The sentence and the buttons. `focused`: the button of the keyboard, or -1. */
  drawOver(r: Renderer, focused: number): void;
}

export interface Palette {
  light: Color;
  dark: Color;
  lightSquare: Color;
  darkSquare: Color;
}

export function palette(theme: Theme): Palette {
  const { light, dark } = tones(theme);
  const { maple, walnut } = woodsOf(theme);
  return { light, dark, lightSquare: maple, darkSquare: walnut };
}

/** The 2D board and all that is on it. */
export function drawFlat(r: Renderer, scene: Scene): void {
  const colors = palette(r.theme);
  drawTable(r);
  drawBoard(r, scene, colors);
  if (scene.school) for (const square of scene.school.lit) {
    const { x, y } = squarePosition(square, scene.bottom);
    scene.school.drawLight(r, x, y);
  }
  drawPieces(r, scene);
  if (scene.school?.arrow) {
    const [from, to] = [squarePosition(scene.school.arrow.from, scene.bottom), squarePosition(scene.school.arrow.to, scene.bottom)];
    scene.school.drawArrow(r, from.x + SQUARE / 2, from.y + SQUARE / 2, to.x + SQUARE / 2, to.y + SQUARE / 2);
  }
  drawFocus(r, scene, colors);
  drawMark(r, scene, colors);
}

/** Pieces taken, button and promotion choice: the same over the 2D board and over the 3D one. `room` is 0 over the 2D board. */
export function drawOver(r: Renderer, scene: Scene, room = 0): void {
  const colors = palette(r.theme);
  if (scene.school) {
    scene.school.drawOver(r, scene.focus?.onButton ? scene.focus.button ?? 0 : -1);
    if (scene.promotion) drawPromotion(r, scene, scene.promotion.index, colors);
    return;
  }
  const top = -scene.bottom as Side;
  // One above the other, as the players are: beside the button, never over what stands on the table.
  drawTaken(r, scene, top, TAKEN_Y[0], room);
  drawTaken(r, scene, scene.bottom, TAKEN_Y[1], room);
  drawTakeBack(r, scene);
  if (scene.promotion) drawPromotion(r, scene, scene.promotion.index, colors);
}

function drawBoard(r: Renderer, scene: Scene, colors: Palette): void {
  const { match, bottom } = scene;
  const { theme } = r;
  const { frame, brass, mark, markRim, ink } = woodsOf(theme);
  r.rect(0, BOARD_TOP - 6, BOARD, 6, frame.face);
  r.rect(0, BOARD_TOP - 6, BOARD, 1.5, frame.light);
  r.rect(0, BOARD_BOTTOM, BOARD, 6, frame.face);
  r.rect(0, BOARD_BOTTOM + 4.5, BOARD, 1.5, frame.edge);
  for (let square = 0; square < 64; square++) {
    const { x, y } = squarePosition(square, bottom);
    drawSquare(r, x, y, SQUARE, (((square >> 3) + square) & 1) === 1, square);
  }
  drawInset(r, 0, BOARD_TOP, BOARD, BOARD, 2);

  // Last move: tint and corner marks on both squares.
  if (match.last) {
    for (const square of [moveFrom(match.last.move), moveTo(match.last.move)]) {
      const { x, y } = squarePosition(square, bottom);
      r.rect(x, y, SQUARE, SQUARE, withAlpha(brass, 0.5));
      drawCorners(r, x, y, colors.dark);
    }
  }
  const checked = match.check && !scene.animation ? match.position.kingSquare(match.turn) : -1;
  if (checked >= 0) {
    const { x, y } = squarePosition(checked, bottom);
    drawAlarmSquare(r, x, y, SQUARE);
  }
  if (scene.selected >= 0) {
    const { x, y } = squarePosition(scene.selected, bottom);
    r.rect(x, y, SQUARE, SQUARE, withAlpha(mark, 0.6));
    r.rect(x, y, SQUARE, SQUARE, markRim, { stroke: 2.5 });
  }

  /** Whether the square at this place of the picture is dark, or red. */
  const isDeep = (shown: number) => (((shown >> 3) + shown) & 1) === 1 || (bottom === 1 ? shown : 63 - shown) === checked;
  for (let i = 0; i < 8; i++) {
    const row = bottom === 1 ? String(8 - i) : String(i + 1);
    const col = bottom === 1 ? 'abcdefgh'[i] : 'hgfedcba'[i];
    // Ivory on a dark square, brown on the others.
    r.text(row, 2.5, BOARD_TOP + i * SQUARE + 2, 9, isDeep(8 * i) ? ink : colors.dark, { align: 'left', baseline: 'top', weight: 'bold' });
    r.text(col, (i + 1) * SQUARE - 2.5, BOARD_BOTTOM - 1.5, 9, isDeep(56 + i) ? ink : colors.dark, { align: 'right', baseline: 'bottom', weight: 'bold' });
  }
}

function drawCorners(r: Renderer, x: number, y: number, color: Color): void {
  const near = 2;
  const far = SQUARE - 2;
  const length = 6;
  for (const [cx, cy, dx, dy] of [[near, near, 1, 1], [far, near, -1, 1], [near, far, 1, -1], [far, far, -1, -1]]) {
    r.line(x + cx, y + cy, x + cx + dx * length, y + cy, 2, color);
    r.line(x + cx, y + cy, x + cx, y + cy + dy * length, 2, color);
  }
}

function drawPieces(r: Renderer, scene: Scene): void {
  const { match, bottom } = scene;
  const { board } = match.position;
  const animation = r.reducedMotion ? null : scene.animation;
  const moving: { piece: number; from: number; to: number }[] = [];
  if (animation) {
    const { move, piece } = animation.played;
    moving.push({ piece, from: moveFrom(move), to: moveTo(move) });
    const rook = castlingRook(move);
    if (rook) moving.push({ piece: board[rook.to], ...rook });
  }
  const middle = SQUARE / 2;
  for (let square = 0; square < 64; square++) {
    const piece = board[square];
    if (!piece || scene.drag?.square === square || moving.some(({ to }) => to === square)) continue;
    const { x, y } = squarePosition(square, bottom);
    drawPiece(r, piece, x + middle, y + middle, SQUARE);
  }

  for (const move of scene.targets) {
    const rook = castlingRook(move);
    if (rook) drawCastling(r, scene, moveTo(move), rook.from);
    else drawTarget(r, scene, moveTo(move), board[moveTo(move)] !== 0 || isEnPassant(move));
  }
  if (match.check && !scene.animation) drawCheckBadge(r, scene);

  if (animation) {
    const eased = 1 - (1 - Math.min(1, animation.progress)) ** 3;
    for (const { piece, from, to } of moving) {
      const start = squarePosition(from, bottom);
      const end = squarePosition(to, bottom);
      drawPiece(r, piece, start.x + (end.x - start.x) * eased + middle, start.y + (end.y - start.y) * eased + middle, SQUARE);
    }
  }
}

const drawHover = (r: Renderer, x: number, y: number) =>
  drawMarkBox(r, x + 2, y + 2, SQUARE - 4, SQUARE - 4, 5);

/** A dot for a plain move, a ring for a capture, including en passant where the square is empty. */
function drawTarget(r: Renderer, scene: Scene, square: number, captures: boolean): void {
  const { x, y } = squarePosition(square, scene.bottom);
  const cx = x + SQUARE / 2;
  const cy = y + SQUARE / 2;
  if (scene.hover === square) drawHover(r, x, y);
  if (captures) {
    drawMarkRing(r, cx, cy, 19);
  } else {
    drawMarkDot(r, cx, cy, 6.5);
  }
}

/** The same sign on both squares that castle: in the middle of the empty one, in the corner of the rook. */
function drawCastling(r: Renderer, scene: Scene, arrival: number, rook: number): void {
  for (const square of [arrival, rook]) {
    const { x, y } = squarePosition(square, scene.bottom);
    if (scene.hover === square) drawHover(r, x, y);
    if (square === arrival) drawCastlingSign(r, x + SQUARE / 2, y + SQUARE / 2, 14);
    else drawCastlingSign(r, x + SQUARE - 11, y + 11, 11);
  }
}

/** Two opposite arrows, one above the other: the king and the rook pass each other. */
export function drawCastlingSign(r: Renderer, cx: number, cy: number, radius: number): void {
  const { light, dark } = tones(r.theme);
  r.circle(cx, cy, radius, light);
  r.circle(cx, cy, radius - 1.5, dark);
  const tip = radius * 0.6;
  const head = radius * 0.26;
  for (const way of [1, -1]) {
    const y = cy - way * radius * 0.3;
    r.line(cx - way * tip, y, cx + way * (tip - head), y, radius * 0.17, light);
    r.poly([cx + way * tip, y, cx + way * (tip - head * 1.5), y - head, cx + way * (tip - head * 1.5), y + head], light);
  }
}

function drawCheckBadge(r: Renderer, scene: Scene): void {
  const { x, y } = squarePosition(scene.match.position.kingSquare(scene.match.turn), scene.bottom);
  drawExclamation(r, x + SQUARE - 8, y + 8);
}

/** The badge of a king in check. */
export function drawExclamation(r: Renderer, cx: number, cy: number): void {
  const { light } = tones(r.theme);
  r.circle(cx, cy, 8.5, light);
  r.circle(cx, cy, 7, woodsOf(r.theme).alarm);
  // An exclamation mark.
  r.line(cx, cy - 3.6, cx, cy + 0.4, 2.2, light);
  r.circle(cx, cy + 3.6, 1.3, light);
}

/** A question mark in the corner of the square, clear of the finger and of the piece. */
function drawMark(r: Renderer, { mark, bottom }: Scene, colors: Palette): void {
  if (!mark) return;
  const { x, y } = squarePosition(mark.square, bottom);
  r.rect(x, y, SQUARE, SQUARE, withAlpha(colors.dark, 0.15));
  const scale = r.reducedMotion ? 1 : 0.6 + 0.4 * mark.progress;
  drawQuestion(r, x + SQUARE - 10, y + 10, scale, colors);
}

/** The badge of a touch that starts nothing. */
export function drawQuestion(r: Renderer, cx: number, cy: number, scale: number, colors: Palette): void {
  r.circle(cx, cy, 9.5 * scale, colors.light);
  r.circle(cx, cy, 8 * scale, colors.dark);
  r.text('?', cx, cy, 12 * scale, colors.light, { weight: 'bold' });
}

function drawFocusBox(r: Renderer, box: Box, colors: Palette, radius = 7): void {
  r.rect(box.x, box.y, box.width, box.height, colors.dark, { stroke: 5, radius });
  r.rect(box.x + 1.5, box.y + 1.5, box.width - 3, box.height - 3, colors.light, { stroke: 2, radius: radius - 1.5 });
}

function drawFocus(r: Renderer, scene: Scene, colors: Palette): void {
  if (!scene.focus || scene.focus.onButton || scene.promotion) return;
  drawFocusBox(r, { ...squarePosition(scene.focus.square, scene.bottom), width: SQUARE, height: SQUARE }, colors);
}

const TAKEN_Y = [TAKE_BACK_BUTTON.y + 12, TAKE_BACK_BUTTON.y + 36] as const;
const MATERIAL = [0, 1, 3, 3, 5, 9, 0];

/** The pieces that a player has taken, and the material lead. The page says who plays. */
function drawTaken(r: Renderer, scene: Scene, side: Side, y: number, room: number): void {
  const { theme } = r;
  const { match } = scene;
  const taken = match.history
    .filter(({ piece, captured }) => captured && Math.sign(piece) === side)
    .map(({ captured }) => captured)
    .sort((a, b) => Math.abs(b) - Math.abs(a));
  const width = TAKE_BACK_BUTTON.x - 8;
  const step = Math.min(13, (width - 50) / Math.max(1, taken.length));
  let lead = 0;
  for (const piece of match.position.board) lead += MATERIAL[Math.abs(piece)] * Math.sign(piece) * side;
  if (!taken.length && lead <= 0) return;
  // As small as it can be, so that the room is seen around it.
  drawGround(r, 0, y - 11, Math.min(width, 16 + taken.length * step + (lead > 0 ? 24 : 0)), 22, room);
  taken.forEach((piece, i) => drawPiece(r, piece, 13 + i * step, y, 20));
  if (lead > 0) {
    r.text(`+${lead}`, 13 + taken.length * step + 2, y, 12, room > 0.5 ? theme.textSecondary : woodsOf(theme).ink, { align: 'left', weight: 'bold' });
  }
}

function drawTakeBack(r: Renderer, scene: Scene): void {
  drawUndo(r, TAKE_BACK_BUTTON, scene.canTakeBack ? 'ready' : 'flat', false, scene.focus?.onButton);
}

function drawPromotion(r: Renderer, scene: Scene, index: number, colors: Palette): void {
  const { theme } = r;
  const panel = PROMOTION_PANEL;
  r.rect(0, BOARD_TOP, BOARD, BOARD, withAlpha(colors.dark, 0.45));
  r.rect(panel.x, panel.y, panel.width, panel.height, theme.raised, { radius: 10 });
  r.rect(panel.x, panel.y, panel.width, panel.height, theme.borderStrong, { radius: 10, stroke: 1.5 });
  r.text(texts.becomes, panel.x + panel.width / 2, panel.y + 20, 15, theme.text, { weight: 'bold' });
  PROMOTIONS.forEach((kind, i) => {
    const tile = promotionTile(i);
    const cx = tile.x + tile.width / 2;
    r.rect(tile.x, tile.y, tile.width, tile.height, colors.lightSquare, { radius: 8 });
    drawPiece(r, kind * scene.match.turn, cx, tile.y + 38, 62);
    r.text(promotionNames[i], cx, tile.y + 81, 13, colors.dark, { weight: 'bold' });
    if (i === index) drawFocusBox(r, tile, colors);
  });
}

/** The dragged piece is larger and above the finger, so that it stays visible. */
export function drawDrag(r: Renderer, scene: Scene): void {
  if (!scene.drag) return;
  drawPiece(r, scene.match.position.board[scene.drag.square], scene.drag.x, scene.drag.y - 16, SQUARE * 1.3);
}
