/**
 * The same game with real volumes. The marks come from the same `Scene` as those of the 2D view, the movements only from
 * the events of the game. Texts, badges and buttons are drawn in 2D over the scene.
 */
import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import {
  columnX, createBoardCamera, drawBoard, drawCorners, drawDot, drawFrame, drawRing, pickSquare, pushPiece, rowZ,
} from '../../gl3d/board/board';
import type { BoardEvent } from '../../gl3d/board/events';
import { createPlayback, type ShownPiece } from '../../gl3d/board/playback';
import { pickGround, project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { COLUMNS } from './events';
import { REACH, SCENE_AREA, VIEW } from './layout';
import { FOOT_RADIUS, HEIGHTS, type PieceColors, drawPiece3D } from './pieces3d';
import { BLACK, PROMOTIONS, castlingRookSquare, isEnPassant, kindOf, moveFrom, movePromotion, moveTo, type Move } from './rules';
import { type Palette, type Scene, drawCastlingSign, drawExclamation, drawOver, drawQuestion, palette } from './view';

const SIZE = { columns: COLUMNS, rows: 8 };
/** The piece in hand is above the finger, in logical units and in squares. */
const DRAG_ABOVE = 16;
const DRAG_LIFT = 0.45;
/** The chosen piece stands a little above the others. */
const CHOSEN_LIFT = 0.1;
/** Height above which a piece no longer answers to a touch: the cross of a king is narrower than a head. */
const HEAD = 1.04;
/** Badges sit in the far right corner of a square, clear of its piece. */
const BADGE = 0.34;

/** A colour for a light square, then for a dark one. */
type Pair = readonly [light: Color, dark: Color];

/** Every colour of a frame, mixed once for each theme. */
interface Colors extends Palette {
  look: SceneLook;
  border: Color;
  plain: Pair;
  last: Pair;
  check: Pair;
  chosen: Pair;
  /** Added to any of the others under the "?" badge. */
  corner: Color;
  white: PieceColors;
  black: PieceColors;
}

function createColors(theme: Theme): Colors {
  const flat = palette(theme);
  const { light, dark, lightSquare, darkSquare } = flat;
  const pair = (tint: Color, amount: number): Pair => [mix(lightSquare, tint, amount), mix(darkSquare, tint, amount)];
  const body = mix(dark, light, 0.2);
  return {
    ...flat,
    look: { background: theme.background, ambient: 0.5, shadow: [dark[0], dark[1], dark[2], 0.32] },
    border: mix(dark, theme.accent, 0.3),
    plain: [lightSquare, darkSquare],
    last: pair(theme.warning, 0.3),
    check: pair(theme.error, 0.45),
    chosen: pair(theme.accent, 0.35),
    corner: mix(theme.warning, dark, 0.35),
    white: { body: light, trim: body },
    black: { body, trim: light },
  };
}

/** Of the sign of castling: on the board in squares, over the corner of the rook in logical units. */
const SIGN = 0.34;
const SIGN_BADGE = 10;

/** The sign of the 2D view, lying on the board: two opposite arrows on a disc, the same for both players. */
function drawCastlingMark(r3: Renderer3D, x: number, z: number, { light, dark }: Palette): void {
  r3.cylinder(x, 0.015, z, SIGN, 0.03, light);
  r3.cylinder(x, 0.03, z, SIGN * 0.89, 0.05, dark);
  const tip = SIGN * 0.62;
  const head = SIGN * 0.4;
  for (let way = -1; way <= 1; way += 2) {
    const side = z - way * SIGN * 0.32;
    r3.box(x - (way * head) / 2, 0.06, side, 2 * tip - head, 0.03, SIGN * 0.16, light);
    r3.push();
    r3.translate(x + way * (tip - head / 2), 0.06, side);
    r3.rotateZ((-way * Math.PI) / 2);
    r3.scale(0.2, 1, 1); // a flat cone is a triangle
    r3.cone(0, 0, 0, SIGN * 0.27, head, light);
    r3.pop();
  }
}

export interface View3D {
  /** True while something still moves. */
  readonly busy: boolean;
  /** Square meant by a touch, or -1, as the board is shown now. A dragged piece aims at squares, not at other pieces. */
  squareAt(x: number, y: number, isUseful: (square: number) => boolean, dragging: boolean): number;
  show(events: readonly BoardEvent[]): void;
  /** Ends the movements at once. */
  settle(): void;
  update(dt: number): void;
  draw(r3: Renderer3D): void;
  /** Texts, badges and buttons over the scene. */
  drawOver(r: Renderer): void;
}

export function createView3D(scene: Scene): View3D {
  const { match } = scene;
  const camera = createBoardCamera(VIEW, SIZE, SCENE_AREA, scene.bottom === BLACK);
  const playback = createPlayback(match.position.board, COLUMNS);
  const point: MutableVec3 = [0, 0, 0];
  /** The piece in hand; reused, so that a frame allocates nothing. */
  const inHand = { piece: 0, square: -1, column: 0, row: 0, lift: 0, scale: 1.1, fall: 0 };
  let theme: Theme | null = null;
  let colors: Colors;
  /** The mark of a check waits for the end of the move that gives it. */
  let calm = true;

  const useTheme = (next: Theme) => {
    if (next === theme) return;
    theme = next;
    colors = createColors(next);
  };
  const xOf = (square: number) => columnX(SIZE, square % COLUMNS);
  const zOf = (square: number) => rowZ(SIZE, square >> 3);
  const heightAt = (square: number) => {
    const piece = match.position.board[square];
    return piece ? Math.min(HEAD, HEIGHTS[kindOf(piece)]) : 0;
  };
  const checkedSquare = () => (match.check && calm ? match.position.kingSquare(match.turn) : -1);

  const colorOf = (square: number): Color => {
    const { last } = match;
    let pair = colors.plain;
    if (last && (square === moveFrom(last.move) || square === moveTo(last.move))) pair = colors.last;
    if (square === checkedSquare()) pair = colors.check;
    if (square === scene.selected) pair = colors.chosen;
    return pair[((square >> 3) + square) & 1];
  };

  /**
   * A dot for a plain move, a ring for a capture, including en passant where the square is empty, two arrows for castling:
   * a colour is not enough. The rook that castles wears the same arrows as a badge, clear of its walls.
   */
  const drawTarget = (r3: Renderer3D, move: Move) => {
    const promotion = movePromotion(move);
    if (promotion && promotion !== PROMOTIONS[0]) return; // the four choices share one mark
    const square = moveTo(move);
    const x = xOf(square);
    const z = zOf(square);
    const { accent } = r3.theme;
    const rook = castlingRookSquare(move);
    if (rook >= 0) {
      drawCastlingMark(r3, x, z, colors);
      if (scene.hover === rook) drawFrame(r3, xOf(rook), zOf(rook), 0.08, 0.06, accent);
    } else if (match.position.board[square] || isEnPassant(move)) {
      drawRing(r3, x, z, 0.4, 0.15, 0.03, colors.light);
      drawRing(r3, x, z, 0.4, 0.09, 0.08, accent);
    } else {
      drawDot(r3, x, z, accent, colors.light);
    }
    if (scene.hover === square) drawFrame(r3, x, z, 0.08, 0.06, accent);
  };

  const drawMarks = (r3: Renderer3D) => {
    const { last } = match;
    const { selected, targets, focus, promotion, hint } = scene;
    if (last) {
      drawCorners(r3, xOf(moveFrom(last.move)), zOf(moveFrom(last.move)), colors.corner);
      drawCorners(r3, xOf(moveTo(last.move)), zOf(moveTo(last.move)), colors.corner);
    }
    const checked = checkedSquare();
    if (checked >= 0) drawRing(r3, xOf(checked), zOf(checked), 0.42, 0.07, 0.05, r3.theme.error);
    if (selected >= 0) drawFrame(r3, xOf(selected), zOf(selected), 0.08, 0.05, r3.theme.accent);
    for (let i = 0; i < targets.length; i++) drawTarget(r3, targets[i]);
    if (hint) drawFrame(r3, xOf(hint.square), zOf(hint.square), 0.05, 0.03, colors.dark);
    if (focus && !focus.onButton && !promotion) {
      drawFrame(r3, xOf(focus.square), zOf(focus.square), 0.07, 0.1, colors.dark);
      drawFrame(r3, xOf(focus.square), zOf(focus.square), 0.05, 0.1, colors.light, 0.07);
    }
  };

  const drawPose = (r3: Renderer3D, pose: ShownPiece, raise = 0) => {
    pushPiece(r3, SIZE, pose, HEIGHTS[kindOf(pose.piece)], FOOT_RADIUS);
    r3.translate(0, raise, 0);
    drawPiece3D(r3, pose.piece, pose.piece > 0 ? colors.white : colors.black);
    r3.pop();
  };

  const drawInHand = (r3: Renderer3D, { square, x, y }: { square: number; x: number; y: number }) => {
    const { x: left, y: top, width, height } = SCENE_AREA;
    const shownX = Math.min(left + width, Math.max(left, x));
    const shownY = Math.min(top + height, Math.max(top, y - DRAG_ABOVE));
    inHand.piece = match.position.board[square];
    if (!inHand.piece || !pickGround(camera, shownX, shownY, point, DRAG_LIFT)) return;
    inHand.column = point[0] + (SIZE.columns - 1) / 2;
    inHand.row = point[2] + (SIZE.rows - 1) / 2;
    inHand.lift = DRAG_LIFT;
    drawPose(r3, inHand);
  };

  /** Coordinates: letters on the front of the board, numbers in the far left corner of the first squares. */
  const drawLabels = (r: Renderer) => {
    const side = scene.bottom;
    for (let i = 0; i < 8; i++) {
      const across = columnX(SIZE, i);
      project(camera, across, -0.22, side * 4.1, point);
      r.text('abcdefgh'[i], point[0], point[1], 9, colors.light, { weight: 'bold' });
      project(camera, side * -3.9, 0, rowZ(SIZE, i) - side * 0.34, point);
      r.text(String(8 - i), point[0], point[1], 9, colors.border, { weight: 'bold' });
    }
  };

  /** Writes in `point` the place of a badge on a square. */
  const findBadge = (square: number) =>
    project(camera, xOf(square) + scene.bottom * BADGE, 0.05, zOf(square) - scene.bottom * BADGE, point);

  return {
    get busy() { return playback.busy; },
    squareAt: (x, y, isUseful, dragging) =>
      pickSquare(camera, SIZE, x, y, { reach: REACH, isUseful, heightAt: dragging ? undefined : heightAt }),
    show: playback.push,
    settle: playback.settle,
    update(dt) {
      playback.update(dt);
      if (!playback.busy && !scene.held) camera.face(scene.bottom === BLACK, dt);
    },
    draw(r3) {
      useTheme(r3.theme);
      if (r3.reducedMotion && !scene.held) camera.face(scene.bottom === BLACK);
      calm = r3.reducedMotion || !playback.busy;
      r3.begin(camera, colors.look);
      drawBoard(r3, SIZE, colors.border, colorOf);
      drawMarks(r3);
      const pieces = r3.reducedMotion ? playback.settled : playback.pieces;
      for (let i = 0; i < pieces.length; i++) {
        const { square } = pieces[i];
        if (scene.drag?.square !== square) drawPose(r3, pieces[i], square === scene.selected ? CHOSEN_LIFT : 0);
      }
      if (scene.drag) drawInHand(r3, scene.drag);
    },
    drawOver(r) {
      useTheme(r.theme);
      if (!camera.isTurning()) {
        drawLabels(r);
        const checked = checkedSquare();
        if (checked >= 0 && findBadge(checked)) drawExclamation(r, point[0], point[1]);
        const { hint, targets } = scene;
        for (let i = 0; i < targets.length; i++) {
          const rook = castlingRookSquare(targets[i]);
          if (rook >= 0 && findBadge(rook)) drawCastlingSign(r, point[0], point[1], SIGN_BADGE);
        }
        if (hint && findBadge(hint.square)) {
          drawQuestion(r, point[0], point[1], r.reducedMotion ? 1 : 0.6 + 0.4 * hint.progress, colors);
        }
      }
      drawOver(r, scene, colors);
    },
  };
}
