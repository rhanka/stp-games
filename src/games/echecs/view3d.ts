/**
 * The same game with real volumes. The marks come from the same `Scene` as those of the 2D view, the movements only from
 * the events of the game. Texts and badges are drawn in 2D over the scene. The player turns around it, and flattens it into
 * the 2D view.
 */
import type { InputEvent } from '../../core/contract';
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import {
  BOARD_LIGHT, type BoardPieces, type TableColors, columnX, createBoardCamera, createOpenSpots, createSeatedCamera, drawArc, drawBoard,
  drawCorners, drawDot, drawDust, drawFrame, drawRing, drawTable, firstSides, followSides, pickSquare, projectBadge, projectLabel,
  pushPiece, rowZ,
} from '../../gl3d/board/board';
import type { BoardEvent } from '../../gl3d/board/events';
import { createPlayback, type ShownPiece } from '../../gl3d/board/playback';
import type { Orbit } from '../../gl3d/orbit';
import { pickGround, project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { COLUMNS } from './events';
import { BOARD, BOARD_TOP, CLEAR, HELP_Y, REACH, SCENE_AREA, SEATED_AREA, SQUARE, VIEW } from './layout';
import { FOOT_RADIUS, HEIGHTS, type PieceColors, drawPiece3D, solidOf } from './pieces3d';
import { BLACK, PROMOTIONS, castlingRookSquare, isEnPassant, kindOf, moveFrom, movePromotion, moveTo, type Move } from './rules';
import { HELP } from './texts';
import { type Palette, type Scene, drawCastlingSign, drawExclamation, drawQuestion, palette } from './view';

const SIZE = { columns: COLUMNS, rows: 8 };
/** The piece in hand is above the finger, in logical units and in squares. */
const DRAG_ABOVE = 16;
const DRAG_LIFT = 0.45;
/** The chosen piece stands a little above the others. */
export const CHOSEN_LIFT = 0.1;

/** Of a mark that a piece hides whatever its place, over that piece. */
const THROUGH = 0.45;
/** What is left of the arc after the first turn, and how fast it fades, per second. */
const ARC_LEFT = 0.35;
const ARC_FADE = 2;

/** A colour for a light square, then for a dark one. */
type Pair = readonly [light: Color, dark: Color];

/** Every colour of a frame, mixed once for each theme. */
interface Colors extends Palette {
  look: SceneLook;
  table: TableColors;
  border: Color;
  plain: Pair;
  last: Pair;
  check: Pair;
  chosen: Pair;
  dust: Color;
  arc: Color;
  knob: Color;
  /** Added to any of the others under the "?" badge. */
  corner: Color;
  white: PieceColors;
  black: PieceColors;
}

function createColors(theme: Theme): Colors {
  const flat = palette(theme);
  const { light, dark, lightSquare, darkSquare } = flat;
  const pair = (tint: Color, amount: number): Pair => [mix(lightSquare, tint, amount), mix(darkSquare, tint, amount)];
  const body = mix(dark, light, 0.26);
  const wood = mix(theme.raised, theme.pieces[1], theme.dark ? 0.3 : 0.4);
  return {
    ...flat,
    look: { background: theme.background, light: BOARD_LIGHT, ambient: 0.42, shadow: [dark[0], dark[1], dark[2], 0.42] },
    table: { top: wood, plank: mix(wood, theme.raised, theme.dark ? 0.12 : 0.16), side: mix(wood, dark, 0.35) },
    border: mix(dark, theme.accent, 0.3),
    plain: [lightSquare, darkSquare],
    last: pair(theme.warning, 0.3),
    check: pair(theme.error, 0.45),
    chosen: pair(theme.accent, 0.35),
    dust: mix(light, wood, 0.35),
    arc: mix(theme.warning, dark, 0.2),
    knob: mix(theme.warning, light, 0.45),
    corner: mix(theme.warning, dark, 0.35),
    white: { body: light, trim: body, shade: mix(light, dark, 0.4) },
    black: { body, trim: light, shade: dark },
  };
}

/** Size of a coordinate. */
const LABEL = 10;
const LETTERS = 'abcdefgh';
const NUMBERS = '87654321';

/** Of the sign of castling: on the board in squares, over the corner of the rook in logical units. */
const SIGN = 0.34;
const SIGN_BADGE = 10;

/** The sign of the 2D view, lying on the board: two opposite arrows on a disc, the same for both players. `yaw`: of the eye. */
function drawCastlingMark(r3: Renderer3D, x: number, z: number, yaw: number, { light, dark }: Palette): void {
  r3.push();
  r3.translate(x, 0, z);
  r3.rotateY(yaw);
  r3.cylinder(0, 0.015, 0, SIGN, 0.03, light);
  r3.cylinder(0, 0.03, 0, SIGN * 0.89, 0.05, dark);
  const tip = SIGN * 0.62;
  const head = SIGN * 0.4;
  for (let way = -1; way <= 1; way += 2) {
    const side = -way * SIGN * 0.32;
    r3.box((-way * head) / 2, 0.06, side, 2 * tip - head, 0.03, SIGN * 0.16, light);
    r3.push();
    r3.translate(way * (tip - head / 2), 0.06, side);
    r3.rotateZ((-way * Math.PI) / 2);
    r3.scale(0.2, 1, 1); // a flat cone is a triangle
    r3.cone(0, 0, 0, SIGN * 0.27, head, light);
    r3.pop();
  }
  r3.pop();
}

export interface View3D {
  /** What the player turns. The shell and the game read which view is shown from it. */
  readonly camera: Orbit;
  /** True while something is still seen moving in the scene. */
  readonly busy: boolean;
  /** Square meant by a touch, or -1, as the board is shown now. A dragged piece aims at squares, not at other pieces. */
  squareAt(x: number, y: number, isUseful: (square: number) => boolean, dragging: boolean): number;
  /** True when the event turned the view: the game ignores it. `isFree`: outside its own buttons. */
  input(event: InputEvent, isUseful: (square: number) => boolean, isFree: (x: number, y: number) => boolean): boolean;
  /** A finger there could turn the view, and means nothing else: the table, or an empty square of no use now. */
  isOpen(x: number, y: number, isUseful: (square: number) => boolean): boolean;
  show(events: readonly BoardEvent[]): void;
  /** Ends the movements at once. */
  settle(): void;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  /** Texts and badges over the scene. */
  drawOver(r: Renderer): void;
}

/** `seated`: from a chair, or from high above the board. */
export function createView3D(scene: Scene, seated = true): View3D {
  const { match } = scene;
  const back = scene.bottom === BLACK;
  const flat = { scale: SQUARE, x: BOARD / 2, y: BOARD_TOP + BOARD / 2 };
  const camera = seated
    ? createSeatedCamera(VIEW, SIZE, { fit: SEATED_AREA, back, flat, arrives: true })
    : createBoardCamera(VIEW, SIZE, { fit: SCENE_AREA, back, flat });
  const sides = firstSides(back);
  const playback = createPlayback(match.position.board, COLUMNS);
  const point: MutableVec3 = [0, 0, 0];
  /** The piece in hand; reused, so that a frame allocates nothing. */
  const inHand = { piece: 0, square: -1, column: 0, row: 0, lift: 0, scale: 1.1, fall: 0, yaw: 0, flip: 0 };
  let theme: Theme | null = null;
  let colors: Colors;
  /** Side to which the board is given. It follows the game once the last move has been shown. */
  let facing = scene.bottom;
  /** 1, then less once the player knows that the board turns. */
  let arc = 1;
  const arcColor: [number, number, number, number] = [0, 0, 0, 1];
  const knobColor: [number, number, number, number] = [0, 0, 0, 1];
  /** 1 when the pieces lie on their squares, to become their 2D drawing. */
  let lying = 0;
  /** The mark of a check waits for the end of the move that gives it. */
  let calm = true;

  const useTheme = (next: Theme) => {
    if (next === theme) return;
    theme = next;
    colors = createColors(next);
  };
  const xOf = (square: number) => columnX(SIZE, square % COLUMNS);
  const zOf = (square: number) => rowZ(SIZE, square >> 3);
  const liftOf = (square: number) => (square === scene.selected ? CHOSEN_LIFT : 0);
  /** What a touch meets: the pieces at rest, whatever still moves. */
  const standing: BoardPieces = {
    solidAt(square) {
      const piece = match.position.board[square];
      return piece ? solidOf(piece) : null;
    },
    liftAt: liftOf,
  };
  const spots = createOpenSpots(camera, SIZE, standing);
  /** Piece whose targets have their places in `spots`. */
  let spotsOf = -1;
  const openSpot = (square: number): boolean => {
    if (spotsOf !== scene.selected) spots.forget();
    spotsOf = scene.selected;
    return spots.at(square, point);
  };
  const fade = (out: [number, number, number, number], color: Color) => {
    for (let i = 0; i < 3; i++) out[i] = colors.table.top[i] + (color[i] - colors.table.top[i]) * arc;
    return out;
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
      drawCastlingMark(r3, x, z, camera.camera.pose.yaw, colors);
      if (scene.hover === rook) drawFrame(r3, xOf(rook), zOf(rook), 0.08, 0.06, accent);
    } else if (match.position.board[square] || isEnPassant(move)) {
      drawRing(r3, x, z, 0.4, 0.15, 0.03, colors.light);
      drawRing(r3, x, z, 0.4, 0.09, 0.08, accent);
    } else {
      // Beside the head of the piece in front, when that one hides the middle of the square.
      openSpot(square);
      drawDot(r3, point[0], point[2], accent, colors.light);
    }
    if (scene.hover === square) drawFrame(r3, x, z, 0.08, 0.06, accent);
  };

  const drawMarks = (r3: Renderer3D) => {
    const { last } = match;
    const { selected, targets, focus, promotion, mark } = scene;
    if (last) {
      drawCorners(r3, xOf(moveFrom(last.move)), zOf(moveFrom(last.move)), colors.corner);
      drawCorners(r3, xOf(moveTo(last.move)), zOf(moveTo(last.move)), colors.corner);
    }
    const checked = checkedSquare();
    if (checked >= 0) drawRing(r3, xOf(checked), zOf(checked), 0.42, 0.07, 0.05, r3.theme.error);
    if (selected >= 0) drawFrame(r3, xOf(selected), zOf(selected), 0.08, 0.05, r3.theme.accent);
    for (let i = 0; i < targets.length; i++) drawTarget(r3, targets[i]);
    if (mark) drawFrame(r3, xOf(mark.square), zOf(mark.square), 0.05, 0.03, colors.dark);
    if (focus && !focus.onButton && !promotion) {
      drawFrame(r3, xOf(focus.square), zOf(focus.square), 0.07, 0.1, colors.dark);
      drawFrame(r3, xOf(focus.square), zOf(focus.square), 0.05, 0.1, colors.light, 0.07);
    }
  };

  const drawPose = (r3: Renderer3D, pose: ShownPiece, raise = 0) => {
    pushPiece(r3, SIZE, pose, HEIGHTS[kindOf(pose.piece)], FOOT_RADIUS, lying, camera.home);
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

  const drawLabel = (r: Renderer, axis: 'x' | 'z', index: number, label: string) => {
    projectLabel(camera, SIZE, axis, sides, index, point);
    // Seen by its corner, the frame touches the sides of the view.
    const x = Math.min(BOARD - LABEL / 2, Math.max(LABEL / 2, point[0]));
    r.text(label, x, point[1], LABEL, seated ? colors.light : colors.border, { weight: 'bold' });
  };
  /** Coordinates, on the two sides of the board nearest to the eye. */
  const drawLabels = (r: Renderer) => {
    for (let i = 0; i < 8; i++) {
      drawLabel(r, 'z', i, LETTERS[i]);
      drawLabel(r, 'x', i, NUMBERS[i]);
    }
  };

  /** Over the pieces that hide them whatever their place: the dots of plain moves. */
  const drawHiddenTargets = (r: Renderer, opacity: number) => {
    for (let i = 0; i < scene.targets.length; i++) {
      const move = scene.targets[i];
      const square = moveTo(move);
      if (match.position.board[square] || isEnPassant(move) || castlingRookSquare(move) >= 0) continue;
      if (openSpot(square) || !project(camera, xOf(square), 0, zOf(square), point)) continue;
      r.opacity(opacity * THROUGH);
      r.circle(point[0], point[1], 7.5, colors.light);
      r.circle(point[0], point[1], 6, r.theme.accent);
      r.opacity(opacity);
    }
  };

  const drawHelp = (r: Renderer) => {
    const width = Math.min(BOARD, r.measureText(HELP, 12) + 16);
    r.rect((BOARD - width) / 2, HELP_Y - 10, width, 20, withAlpha(r.theme.raised, 0.85), { radius: 10 });
    r.text(HELP, BOARD / 2, HELP_Y, 12, r.theme.text);
  };

  /** Writes in `point` the place of a badge on a square. */
  const findBadge = (square: number) => projectBadge(camera, SIZE, square, point);

  const isOpen = (x: number, y: number, isUseful: (square: number) => boolean): boolean => {
    const square = pickSquare(camera, SIZE, x, y, { reach: CLEAR, isUseful, pieces: standing });
    return square < 0 || (!isUseful(square) && !match.position.board[square]);
  };
  const isFlat = () => camera.shown.peek() === '2d';

  return {
    camera,
    get busy() { return !isFlat() && playback.busy; },
    input: (event, isUseful, isFree) => camera.input(event, (x, y) => isFree(x, y) && isOpen(x, y, isUseful)),
    isOpen,
    squareAt: (x, y, isUseful, dragging) =>
      pickSquare(camera, SIZE, x, y, { reach: REACH, isUseful, pieces: dragging ? undefined : standing }),
    show: playback.push,
    settle: playback.settle,
    update(dt, reducedMotion) {
      playback.update(dt);
      if (!playback.busy || isFlat()) facing = scene.bottom;
      // Never under a finger: it would end on another square.
      if (!scene.held) {
        camera.face(facing === BLACK);
        camera.update(dt, reducedMotion);
        followSides(camera, sides);
      }
      spots.update(dt, reducedMotion);
      if (camera.turned) arc = reducedMotion ? ARC_LEFT : Math.max(ARC_LEFT, arc - ARC_FADE * dt);
    },
    draw(r3) {
      useTheme(r3.theme);
      // Told by the renderer only: not even the first frame shows a view on its way.
      if (r3.reducedMotion && !scene.held) {
        camera.face(scene.bottom === BLACK);
        if (!camera.still) camera.update(0, true);
        followSides(camera, sides);
      }
      lying = 1 - camera.depth;
      calm = r3.reducedMotion || !playback.busy;
      r3.begin(camera, colors.look);
      if (seated) {
        drawTable(r3, camera, SIZE, colors.table);
        drawArc(r3, camera, SIZE, fade(arcColor, colors.arc), fade(knobColor, colors.knob));
      }
      drawBoard(r3, SIZE, colors.border, colorOf, camera.rim);
      drawMarks(r3);
      const pieces = r3.reducedMotion ? playback.settled : playback.pieces;
      for (let i = 0; i < pieces.length; i++) {
        const { square } = pieces[i];
        if (scene.drag?.square !== square) drawPose(r3, pieces[i], liftOf(square));
        drawDust(r3, SIZE, pieces[i], FOOT_RADIUS, colors.dust);
      }
      if (scene.drag) drawInHand(r3, scene.drag);
    },
    drawOver(r) {
      const opacity = 1 - camera.ink;
      if (opacity <= 0) return;
      useTheme(r.theme);
      if (opacity < 1) r.opacity(opacity);
      drawLabels(r);
      drawHiddenTargets(r, opacity);
      const checked = checkedSquare();
      if (checked >= 0 && findBadge(checked)) drawExclamation(r, point[0], point[1]);
      const { mark, targets } = scene;
      for (let i = 0; i < targets.length; i++) {
        const rook = castlingRookSquare(targets[i]);
        if (rook >= 0 && findBadge(rook)) drawCastlingSign(r, point[0], point[1], SIGN_BADGE);
      }
      if (mark && findBadge(mark.square)) {
        drawQuestion(r, point[0], point[1], r.reducedMotion ? 1 : 0.6 + 0.4 * mark.progress, colors);
      }
      if (scene.showsHelp && !camera.turned) drawHelp(r);
      if (opacity < 1) r.opacity(1);
    },
  };
}
