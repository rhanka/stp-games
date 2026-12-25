/**
 * The same game with real volumes. The marks come from the same `Scene` as those of the 2D view, the movements only from
 * the events of the game. Texts and badges are drawn in 2D over the scene. The player turns around it, and flattens it into
 * the 2D view.
 */
import type { InputEvent, PlayerToken } from '../../core/contract';
import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import {
  type BoardCamera, MARK_GLOW, columnX, createBoardCamera, createSeatedCamera, drawBoard, drawCorners, drawAlarm, drawDot, drawDust, drawFrame, drawRing,
  drawTable, firstSides, followSides, projectBadge, projectLabel, pushPiece, rowZ,
} from '../../gl3d/board/board';
import { type BoardPieces, createOpenSpots, pickSquare } from '../../gl3d/board/touch';
import type { BoardEvent } from '../../gl3d/board/events';
import { type BoardStep, seenStep } from '../../gl3d/board/keys';
import { createPlayback, type ShownPiece } from '../../gl3d/board/playback';
import { type SeatColors, createArc, createHelp, seatColors } from '../../gl3d/board/seat';
import type { Orbit } from '../../gl3d/orbit';
import type { Material } from '../../gl3d/materials';
import { pickGround, project } from '../../gl3d/picking';
import { ALARM, SIGNAL, WOODS } from '../../gl3d/places/table';
import type { Solid } from '../../gl3d/solid';
import type { Area, MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { COLUMNS } from './events';
import { BOARD, BOARD_TOP, CLEAR, HELP_Y, REACH, SCENE_AREA, SEATED_AREA, SQUARE, VIEW } from './layout';
import { FOOT_RADIUS, HEIGHTS, type PieceColors, drawPiece3D, solidOf } from './pieces3d';
import { BLACK, type Kind, PROMOTIONS, castlingRookSquare, isEnPassant, kindOf, moveFrom, movePromotion, moveTo, type Move } from './rules';
import { texts } from './texts';
import { type Palette, type Scene, drawCastlingSign, drawExclamation, drawQuestion } from './view';

const SIZE = { columns: COLUMNS, rows: 8 };
const VIEW_AREA: Area = { x: 0, y: 0, ...VIEW };
/** The piece in hand is above the finger, in logical units and in squares. */
const DRAG_ABOVE = 16;
const DRAG_LIFT = 0.45;
/** The chosen piece stands a little above the others. */
export const CHOSEN_LIFT = 0.1;

/** Of a mark that a piece hides whatever its place, over that piece. */
const THROUGH = 0.45;

/** A colour for a light square, then for a dark one. */
type Pair = readonly [light: Color, dark: Color];

/** Every colour of a frame, mixed once for each theme. */
interface Colors extends Palette, SeatColors {
  plain: Pair;
  last: Pair;
  check: Pair;
  chosen: Pair;
  corner: Pair;
  /** Of what can be done. */
  signal: Color;
  /** Around the chosen square, in a look that asks for it. */
  edge?: Color;
  white: PieceColors;
  black: PieceColors;
}

function createColors(theme: Theme, camera: BoardCamera, free: Area, skin?: Skin): Colors {
  const { boxwood: light, ebony: dark, maple, walnut } = WOODS;
  const [lightSquare, darkSquare] = skin?.squares ?? [maple, walnut];
  const seat = seatColors(theme, camera, SIZE, VIEW.width);
  const { last, signal, edge }: { last: Color; signal: Color; edge?: Color } = skin?.marks ?? { last: LAST, signal: SIGNAL };
  const corner = mix(last, dark, 0.3);
  const pair = (tint: Color, amount: number): Pair => [mix(lightSquare, tint, amount), mix(darkSquare, tint, amount)];
  return {
    light,
    dark,
    lightSquare,
    darkSquare,
    ...seat,
    look: skin?.lookOf(seat.look, free) ?? seat.look,
    plain: [lightSquare, darkSquare],
    last: pair(last, 0.42),
    check: pair(ALARM, 0.45),
    chosen: pair(signal, 0.4),
    corner: edge ? [edge, last] : [corner, corner],
    signal,
    edge,
    white: { body: light, trim: mix(dark, light, 0.12), shade: mix(light, dark, 0.4) },
    black: { body: dark, trim: mix(light, dark, 0.12), shade: mix(dark, [0, 0, 0, 1], 0.4) },
  };
}
/** Of the last move: yellower than any of the woods. */
const LAST: Color = [0.95, 0.76, 0.16, 1];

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

/** Another set on another board: a file of `parts/`. The squares, the marks and the rules are those of the game. */
export interface Skin {
  /** The two players in the bar of the page. Without them, those of the site. */
  tokens?: readonly [PlayerToken, PlayerToken];
  heights: Readonly<Record<Kind, number>>;
  /** Radius of the widest foot. */
  foot: number;
  drawPiece(r3: Renderer3D, piece: number): void;
  solidOf(piece: number): Solid;
  squares: Pair;
  /** The last move, what can be done, and a line around them. Without them, the marks of the woods. */
  marks?: { readonly last: Color; readonly signal: Color; readonly edge: Color };
  border: Color;
  /** Of the squares and of the frame. */
  material: Material;
  /** Where the seated board goes in what the page leaves free, and what stands on the table around it. */
  areaOf(free: Area): Area;
  things(r3: Renderer3D, back: number): void;
  /** Under the board, from the chair and from above. `moving`: some of the pieces are on their way; `pose`: another number when they stand in another way. */
  under?(r3: Renderer3D, look: SceneLook, pieces: readonly ShownPiece[], moving: boolean, pose: number): void;
  /** The tone of one square of this colour: no two pieces of wood are alike. */
  toneOf(color: Color, square: number): Color;
  lookOf(look: SceneLook, free: Area): SceneLook;
}

export interface View3D {
  /** What the player turns. The shell and the game read which view is shown from it. */
  readonly camera: Orbit;
  /** True while something is still seen moving in the scene. */
  readonly busy: boolean;
  /** The step on the board for an arrow, `across` to the right of the screen and `down` towards the player, as the board is shown now. */
  step(across: number, down: number): BoardStep;
  /** Square meant by a touch, or -1, as the board is shown now. A dragged piece aims at squares, not at other pieces. */
  squareAt(x: number, y: number, isUseful: (square: number) => boolean, dragging: boolean): number;
  /** True when the event turned the view: the game ignores it. `isFree`: outside its own buttons. */
  input(event: InputEvent, isUseful: (square: number) => boolean, isFree: (x: number, y: number) => boolean): boolean;
  /** A finger there could turn the view, and means nothing else: the table, or an empty square of no use now. */
  isOpen(x: number, y: number, isUseful: (square: number) => boolean): boolean;
  show(events: readonly BoardEvent[]): void;
  /** Another position, all at once: nothing is seen moving. */
  restart(): void;
  /** Ends the movements at once. */
  settle(): void;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  /** Texts and badges over the scene. */
  drawOver(r: Renderer): void;
}

/** `seated`: from a chair, or from high above the board. */
export function createView3D(scene: Scene, seated = true, skin?: Skin): View3D {
  const { match } = scene;
  const foot = skin?.foot ?? FOOT_RADIUS;
  const back = scene.bottom === BLACK;
  const flat = { scale: SQUARE, x: BOARD / 2, y: BOARD_TOP + BOARD / 2 };
  const camera = seated
    ? createSeatedCamera(VIEW, SIZE, { fit: SEATED_AREA, back, flat, arrives: true })
    : createBoardCamera(VIEW, SIZE, { fit: SCENE_AREA, back, flat });
  const sides = firstSides(back);
  let playback = createPlayback(match.position.board, COLUMNS);
  const point: MutableVec3 = [0, 0, 0];
  /** The piece in hand; reused, so that a frame allocates nothing. */
  const inHand = { piece: 0, square: -1, column: 0, row: 0, lift: 0, scale: 1.1, fall: 0, yaw: 0, flip: 0 };
  let theme: Theme | null = null;
  let colors: Colors;
  /** Side to which the board is given. It follows the game once the last move has been shown. */
  let facing = scene.bottom;
  const arc = createArc(camera, SIZE);
  const help = createHelp(texts.help, HELP_Y);
  /** 1 when the pieces lie on their squares, to become their 2D drawing. */
  let lying = 0;
  /** The mark of a check waits for the end of the move that gives it. */
  let calm = true;

  /** The 64 tones of a pair of colours, made once: a frame allocates nothing. */
  const toned = new Map<Pair, readonly Color[]>();
  const tonesOf = (pair: Pair, { toneOf }: Skin) => {
    if (!toned.has(pair)) toned.set(pair, Array.from({ length: 64 }, (_, square) => toneOf(pair[((square >> 3) + square) & 1], square)));
    return toned.get(pair)!;
  };
  /** Of the canvas around the game, as the last frame told it: only a look asks for more than the view. */
  let free: Area = VIEW_AREA;
  let area: Area = SCENE_AREA;
  const useTheme = (next: Theme) => {
    if (next === theme) return;
    theme = next;
    colors = createColors(next, camera, free, skin);
    toned.clear();
  };
  const xOf = (square: number) => columnX(SIZE, square % COLUMNS);
  const zOf = (square: number) => rowZ(SIZE, square >> 3);
  const liftOf = (square: number) => (square === scene.selected ? CHOSEN_LIFT : 0);
  /** What a touch meets: the pieces at rest, whatever still moves. */
  const standing: BoardPieces = {
    solidAt(square) {
      const piece = match.position.board[square];
      return piece ? (skin?.solidOf ?? solidOf)(piece) : null;
    },
    liftAt: liftOf,
  };
  const spots = createOpenSpots(camera, SIZE, standing);
  const checkedSquare = () => (match.check && calm ? match.position.kingSquare(match.turn) : -1);

  const colorOf = (square: number): Color => {
    const { last } = match;
    let pair = colors.plain;
    if (last && (square === moveFrom(last.move) || square === moveTo(last.move))) pair = colors.last;
    if (square === checkedSquare()) pair = colors.check;
    if (square === scene.selected) pair = colors.chosen;
    return skin ? tonesOf(pair, skin)[square] : pair[((square >> 3) + square) & 1];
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
    const rook = castlingRookSquare(move);
    if (rook >= 0) {
      drawCastlingMark(r3, x, z, camera.camera.pose.yaw, colors);
      if (scene.hover === rook) drawFrame(r3, xOf(rook), zOf(rook), 0.08, 0.06, colors.signal);
    } else if (match.position.board[square] || isEnPassant(move)) {
      drawRing(r3, x, z, 0.4, 0.15, 0.03, colors.dark);
      drawRing(r3, x, z, 0.4, 0.09, 0.08, colors.signal);
    } else {
      // Beside the head of the piece in front, when that one hides the middle of the square.
      spots.at(square, point);
      drawDot(r3, point[0], point[2], colors.signal, colors.dark);
    }
    if (scene.hover === square) drawFrame(r3, x, z, 0.08, 0.06, colors.signal);
  };

  const drawMarks = (r3: Renderer3D) => {
    const { last } = match;
    const { selected, targets, focus, promotion, mark } = scene;
    if (last) {
      for (const square of [moveFrom(last.move), moveTo(last.move)]) drawCorners(r3, xOf(square), zOf(square), colors.corner[((square >> 3) + square) & 1]);
    }
    if (scene.school) for (const square of scene.school.lit) {
      drawFrame(r3, xOf(square), zOf(square), 0.15, 0.03, colors.dark);
      drawFrame(r3, xOf(square), zOf(square), 0.09, 0.07, LAST, 0.03);
    }
    const checked = checkedSquare();
    if (checked >= 0) drawAlarm(r3, xOf(checked), zOf(checked), 0.42);
    if (selected >= 0) {
      if (colors.edge) drawFrame(r3, xOf(selected), zOf(selected), 0.13, 0.04, colors.edge);
      drawFrame(r3, xOf(selected), zOf(selected), 0.08, 0.05, colors.signal);
    }
    if (targets.length) spots.refresh();
    for (let i = 0; i < targets.length; i++) drawTarget(r3, targets[i]);
    if (mark) drawFrame(r3, xOf(mark.square), zOf(mark.square), 0.05, 0.03, colors.dark);
    if (focus && !focus.onButton && !promotion) {
      drawFrame(r3, xOf(focus.square), zOf(focus.square), 0.07, 0.1, colors.dark);
      drawFrame(r3, xOf(focus.square), zOf(focus.square), 0.05, 0.1, colors.light, 0.07);
    }
  };

  const drawPose = (r3: Renderer3D, pose: ShownPiece, raise = 0) => {
    pushPiece(r3, SIZE, pose, (skin?.heights ?? HEIGHTS)[kindOf(pose.piece)], foot, lying, camera.home, camera.camera.pose.yaw);
    r3.translate(0, raise, 0);
    if (skin) skin.drawPiece(r3, pose.piece);
    else drawPiece3D(r3, pose.piece, pose.piece > 0 ? colors.white : colors.black);
    r3.pop();
  };

  const drawInHand = (r3: Renderer3D, { square, x, y }: { square: number; x: number; y: number }) => {
    const { x: left, y: top, width, height } = area;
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
    const x = Math.min(area.x + area.width - LABEL / 2, Math.max(area.x + LABEL / 2, point[0]));
    // From above, it is on a square: light on the dark ones, dark on the light ones.
    const other = (axis === 'x' ? sides.x : sides.z) > 0 ? 7 : 0;
    r.text(label, x, point[1], LABEL, seated || (index + other) & 1 ? colors.light : colors.dark, { weight: 'bold' });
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
      if (spots.at(square, point) || !project(camera, xOf(square), 0, zOf(square), point)) continue;
      r.opacity(opacity * THROUGH);
      r.circle(point[0], point[1], 7.5, colors.dark);
      r.circle(point[0], point[1], 6, colors.signal);
      r.opacity(opacity);
    }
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
    step: (across, down) => seenStep(SIZE, camera.camera.pose.yaw, across, down),
    input: (event, isUseful, isFree) => camera.input(event, (x, y) => isFree(x, y) && isOpen(x, y, isUseful)),
    isOpen,
    squareAt: (x, y, isUseful, dragging) =>
      pickSquare(camera, SIZE, x, y, { reach: REACH, isUseful, pieces: dragging ? undefined : standing }),
    show: (events) => playback.push(events),
    restart: () => { playback = createPlayback(match.position.board, COLUMNS); },
    settle: () => playback.settle(),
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
      arc.update(dt, reducedMotion);
      if (!isFlat()) help.update(dt);
    },
    draw(r3) {
      if (skin && seated && r3.free !== free) {
        free = r3.free;
        const next = skin.areaOf(free);
        camera.fitTo(next);
        area = { ...SCENE_AREA, x: next.x, width: next.width };
        theme = null;
      }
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
      drawTable(r3, camera, SIZE, skin?.things);
      const pieces = r3.reducedMotion ? playback.settled : playback.pieces;
      skin?.under?.(r3, colors.look, pieces, !calm || !!scene.drag || (lying > 0 && lying < 1), scene.selected + lying);
      if (seated) arc.draw(r3, colors);
      drawBoard(r3, SIZE, skin?.border ?? WOODS.frame, colorOf, camera.rim, skin?.material, skin?.material);
      r3.push();
      r3.glow(MARK_GLOW);
      drawMarks(r3);
      r3.pop();
      for (let i = 0; i < pieces.length; i++) {
        const { square } = pieces[i];
        if (scene.drag?.square !== square) drawPose(r3, pieces[i], liftOf(square));
        drawDust(r3, SIZE, pieces[i], foot, colors.dust);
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
      const arrow = scene.school?.arrow;
      if (arrow && project(camera, xOf(arrow.from), 0.1, zOf(arrow.from), point)) {
        const [x, y] = point;
        if (project(camera, xOf(arrow.to), 0.1, zOf(arrow.to), point)) scene.school!.drawArrow(r, x, y, point[0], point[1]);
      }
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
      if (scene.showsHelp && !camera.turned) help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}
