/**
 * The same round with real volumes, on the shared board layer. The marks come from the same `Scene` as those of the 2D view, the
 * movements from the events of the game. Numbers and signs are drawn in 2D over the scene.
 */
import type { InputEvent } from '../../core/contract';
import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import {
  type BoardCamera, MARK_GLOW, columnX, createSeatedCamera, drawBoard, drawAlarm, drawCorners, drawDot, drawDust, drawFrame, drawRing, drawTable,
  projectBadge, pushPiece, rowZ,
} from '../../gl3d/board/board';
import { type BoardPieces, createOpenSpots, pickSquare } from '../../gl3d/board/touch';
import type { BoardEvent } from '../../gl3d/board/events';
import { type BoardStep, seenStep } from '../../gl3d/board/keys';
import { createPlayback, type ShownPiece } from '../../gl3d/board/playback';
import { type SeatColors, createArc, createHelp, seatColors } from '../../gl3d/board/seat';
import type { Orbit } from '../../gl3d/orbit';
import { pickGround, project } from '../../gl3d/picking';
import { SIGNAL, WOODS } from '../../gl3d/places/table';
import type { Material } from '../../gl3d/materials';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { DISC_RADIUS, type DiscColors, KING_HEIGHT, drawPiece3D, heightOf, solidOf } from './pieces3d';
import { columnOf, rowOf, squareAtCell } from './rules';
import { texts } from './texts';
import { type Palette, type Scene, BOARD, CELL, HELP_Y, SEATED_AREA, VIEW, drawCross, drawQuestion } from './view';

const COLUMNS = 10;
const SIZE = { columns: COLUMNS, rows: 10 };
/** Discs are low: the eye can be low too, and sees their thickness. */
const PITCH = (44 * Math.PI) / 180;
const CONVERGE = 0.74;
/** Over a king. */
const JUMP = 1;
/** The piece in hand is above the finger, in logical units and in squares. */
const DRAG_ABOVE = 14;
const DRAG_LIFT = 0.35;
/** The chosen piece stands a little above the others. */
export const CHOSEN_LIFT = 0.12;
/** Half of the smallest comfortable touch target, and how far from a piece or a mark a drag turns the board. */
const REACH = 22;
const CLEAR = 26;
const NUMBER = 10;
/** Lighter than the paper of the pieces: it is small, on wood in full light. */
const NUMBER_INK: Color = [1, 0.99, 0.95, 1];
/** Around a number, as if burnt in the wood; on a square that a mark has made light, the other way round. */
const NUMBER_BURNT: Color = [0.1, 0.05, 0.03, 0.4];
const NUMBER_LIT: Color = [1, 0.95, 0.8, 0.4];
/** Of a mark that a piece hides whatever its place, over that piece. */
const THROUGH = 0.45;

/** Number of a dark square in the events and on the board of the scene, which counts the light ones too. */
export const cellOf = (square: number): number => rowOf(square) * COLUMNS + columnOf(square);
const squareOf = (cell: number): number | null => squareAtCell(Math.floor(cell / COLUMNS), cell % COLUMNS);

const BESIDE = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

interface Colors extends Palette, SeatColors {
  /** A square whose piece must capture. */
  light: Color;
  dark: Color;
  due: Color;
  last: Color;
  white: DiscColors;
  black: DiscColors;
  /** Of the pieces jumped, until they leave. */
  takenWhite: DiscColors;
  takenBlack: DiscColors;
}

function createColors(theme: Theme, camera: BoardCamera, skin?: Skin): Colors {
  const { boxwood: paper, ebony: ink } = WOODS;
  const { light, dark } = skin ?? { light: WOODS.maple, dark: WOODS.walnut };
  const faded = (colors: DiscColors): DiscColors => ({ body: mix(colors.body, dark, 0.55), trim: mix(colors.trim, dark, 0.55) });
  const white = skin?.white ?? { body: paper, trim: ink };
  const black = skin?.black ?? { body: ink, trim: mix(paper, ink, 0.12) };
  const seat = seatColors(theme, camera, SIZE, VIEW.width);
  if (skin) seat.look = skin.lookOf(seat.look);
  return {
    paper,
    ink,
    light,
    dark,
    ...seat,
    due: mix(dark, DUE, 0.7),
    last: mix(dark, paper, 0.75),
    white,
    black,
    takenWhite: faded(white),
    takenBlack: faded(black),
  };
}

/** Yellower than any of the woods. */
const DUE: Color = [0.95, 0.74, 0.14, 1];

/** What the view reads of the round. */
export interface Table {
  /** The scene as it is now: the same as for the 2D view. */
  scene(): Scene;
  /** A finger is down: a board that turned now would put another square under it. */
  readonly held: boolean;
  /** Before the first move of the player: the view says that it turns. */
  readonly showsHelp: boolean;
}

export interface View3D {
  /** What the player turns. The shell and the game read which view is shown from it. */
  readonly camera: Orbit;
  /** True while something is still seen moving in the scene. */
  readonly busy: boolean;
  /** The step on the board for an arrow, `across` to the right of the screen and `down` towards the player, as the board is shown now. */
  step(across: number, down: number): BoardStep;
  /**
   * Dark square meant by a touch, or null, as the board is shown now: a useful one first, or else the nearest. A dragged piece aims
   * at squares, not at other pieces.
   */
  squareAt(x: number, y: number, isUseful: (square: number) => boolean, dragging: boolean): number | null;
  /** Where a square is seen now: the head of its piece, or its middle. */
  centre(square: number): { x: number; y: number };
  /** True when the event turned the view: the game ignores it. `isFree`: outside its own buttons. */
  input(event: InputEvent, isUseful: (square: number) => boolean, isFree: (x: number, y: number) => boolean): boolean;
  /** A finger there could turn the view, and means nothing else: the table, or an empty square of no use now. */
  isOpen(x: number, y: number, isUseful: (square: number) => boolean): boolean;
  show(events: readonly BoardEvent[]): void;
  /** Ends the movements at once. */
  settle(): void;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  /** Numbers and signs over the scene. */
  drawOver(r: Renderer): void;
}

/** Another table: a file of `parts/`. The rules, the marks and the shape of the pieces are those of the game. */
export interface Skin {
  readonly white: DiscColors;
  readonly black: DiscColors;
  readonly light: Color;
  readonly dark: Color;
  /** A little more or less of a colour, from one square to the next. */
  toneOf(cell: number, isDark: boolean): Color;
  readonly border: Color;
  /** Of the board. */
  readonly material: Material;
  /** On the table, `back` behind the middle of the board. */
  things(r3: Renderer3D, back: number, draw: (cell: number) => void): void;
  lookOf(look: SceneLook): SceneLook;
}

export function createView3D(table: Table, skin?: Skin): View3D {
  /** Read again at each call from the game. */
  let scene = table.scene();
  const { size } = BOARD;
  const camera = createSeatedCamera(VIEW, SIZE, {
    fit: SEATED_AREA,
    pitch: PITCH,
    converge: CONVERGE,
    tallest: KING_HEIGHT,
    back: scene.flipped,
    flat: { scale: CELL, x: BOARD.x + size / 2, y: BOARD.y + size / 2 },
    arrives: true,
  });
  const cells = new Array<number>(COLUMNS * COLUMNS).fill(0);
  scene.board.forEach((piece, square) => { cells[cellOf(square)] = piece; });
  const playback = createPlayback(cells, COLUMNS, { jump: JUMP });
  const arc = createArc(camera, SIZE);
  const help = createHelp(texts.help, HELP_Y);
  const point: MutableVec3 = [0, 0, 0];
  /** The piece in hand; reused. */
  const inHand = { piece: 0, square: -1, column: 0, row: 0, lift: DRAG_LIFT, scale: 1.08, fall: 0, yaw: 0, flip: 0 };
  let theme: Theme | null = null;
  let colors: Colors;
  /** Whether the board is given to Black. It follows the game once the last move has been shown. */
  let facing = scene.flipped;

  const things = skin && ((r3: Renderer3D, back: number) => skin.things(r3, back, (cell) => drawPiece3D(r3, cell, cell > 0 ? skin.white : skin.black)));

  const useTheme = (next: Theme) => {
    if (next === theme) return;
    theme = next;
    colors = createColors(next, camera, skin);
  };
  const xOf = (square: number) => columnX(SIZE, columnOf(square));
  const zOf = (square: number) => rowZ(SIZE, rowOf(square));
  /** What a touch meets: the pieces at rest, whatever still moves. */
  const standing: BoardPieces = {
    solidAt(cell) {
      const square = squareOf(cell);
      const piece = square === null ? 0 : scene.board[square];
      return piece ? solidOf(piece) : null;
    },
    liftAt: (cell) => (scene.selected !== null && cell === cellOf(scene.selected) ? CHOSEN_LIFT : 0),
  };
  const spots = createOpenSpots(camera, SIZE, standing);

  const pick = (x: number, y: number, isUseful: (square: number) => boolean, reach: number, pieces?: BoardPieces) =>
    pickSquare(camera, SIZE, x, y, {
      reach,
      pieces,
      isUseful(cell) {
        const square = squareOf(cell);
        return square !== null && isUseful(square);
      },
    });
  /** The rule of the 2D board: a light square means the dark one beside it whose middle is the nearest, on the board itself. */
  const besideLight = (cell: number, x: number, y: number): number | null => {
    if (!pickGround(camera, x, y, point)) return null;
    const row = Math.floor(cell / COLUMNS);
    const column = cell % COLUMNS;
    let nearest: number | null = null;
    let shortest = Infinity;
    for (const [down, right] of BESIDE) {
      const square = squareAtCell(row + down, column + right);
      if (square === null) continue;
      const distance = Math.hypot(xOf(square) - point[0], zOf(square) - point[2]);
      if (distance < shortest) {
        shortest = distance;
        nearest = square;
      }
    }
    return nearest;
  };
  const isOpen = (x: number, y: number, isUseful: (square: number) => boolean): boolean => {
    scene = table.scene();
    const cell = pick(x, y, isUseful, CLEAR, standing);
    const square = cell < 0 ? null : squareOf(cell);
    return square === null || (!isUseful(square) && scene.board[square] === 0);
  };

  const colorOf = (cell: number): Color => {
    const square = squareOf(cell);
    if (square === null) return skin?.toneOf(cell, false) ?? colors.light;
    if (square === scene.selected) return SIGNAL;
    return scene.mustCapture.includes(square) ? colors.due : skin?.toneOf(cell, true) ?? colors.dark;
  };

  const drawMarks = (r3: Renderer3D) => {
    const { lastMove, mustCapture, selected, targets, trail, cursor, mark } = scene;
    if (lastMove) for (const square of [lastMove.from, lastMove.to]) drawFrame(r3, xOf(square), zOf(square), 0.045, 0.02, colors.last);
    for (const square of mustCapture) drawCorners(r3, xOf(square), zOf(square), colors.paper);
    // The way already made by a capture in several jumps.
    for (const square of trail) if (square !== selected) drawFrame(r3, xOf(square), zOf(square), 0.07, 0.03, SIGNAL);
    if (selected !== null) drawFrame(r3, xOf(selected), zOf(selected), 0.06, 0.04, colors.paper);
    if (targets.length) spots.refresh();
    for (const { square, victim } of targets) {
      if (victim !== null) {
        drawAlarm(r3, xOf(victim), zOf(victim), 0.455);
      }
      spots.at(cellOf(square), point);
      if (victim !== null) drawRing(r3, point[0], point[2], 0.27, 0.05, 0.03, colors.paper);
      drawDot(r3, point[0], point[2], SIGNAL, victim === null ? colors.ink : colors.paper);
    }
    if (mark) drawFrame(r3, xOf(mark.square), zOf(mark.square), 0.05, 0.03, colors.ink);
    if (cursor !== null) {
      drawFrame(r3, xOf(cursor), zOf(cursor), 0.08, 0.1, colors.ink);
      drawFrame(r3, xOf(cursor), zOf(cursor), 0.06, 0.1, colors.paper, 0.08);
    }
  };

  const drawPose = (r3: Renderer3D, pose: ShownPiece, taken: boolean, raise = 0) => {
    pushPiece(r3, SIZE, pose, heightOf(pose.piece), DISC_RADIUS, 0, 0, camera.camera.pose.yaw);
    r3.translate(0, raise, 0);
    if (pose.piece > 0) drawPiece3D(r3, pose.piece, taken ? colors.takenWhite : colors.white);
    else drawPiece3D(r3, pose.piece, taken ? colors.takenBlack : colors.black);
    r3.pop();
  };

  const drawInHand = (r3: Renderer3D, { square, x, y }: { square: number; x: number; y: number }) => {
    const shownX = Math.min(VIEW.width, Math.max(0, x));
    const shownY = Math.min(SEATED_AREA.y + SEATED_AREA.height, Math.max(SEATED_AREA.y, y - DRAG_ABOVE));
    inHand.piece = scene.board[square];
    if (!inHand.piece || !pickGround(camera, shownX, shownY, point, DRAG_LIFT)) return;
    inHand.column = point[0] + (SIZE.columns - 1) / 2;
    inHand.row = point[2] + (SIZE.rows - 1) / 2;
    drawPose(r3, inHand, false);
  };

  /** Usual numbers, on empty squares, in the corner that is far and on the left as seen now: clear of the discs in front. */
  const drawNumbers = (r: Renderer) => {
    const { view } = camera.views[0];
    const [right, away] = [-0.23, 0.24];
    for (let square = 0; square < 50; square++) {
      if (scene.board[square] !== 0) continue;
      project(camera, xOf(square) + view[0] * right + view[8] * away, 0, zOf(square) + view[8] * right - view[0] * away, point);
      r.circle(point[0], point[1], 7.5, square === scene.selected || scene.mustCapture.includes(square) ? NUMBER_LIT : NUMBER_BURNT);
      r.text(String(square + 1), point[0], point[1], NUMBER, square === scene.selected || scene.mustCapture.includes(square) ? colors.ink : NUMBER_INK);
    }
  };

  const isFlat = () => camera.shown.peek() === '2d';
  const sit = (dt: number, reducedMotion: boolean) => {
    if (reducedMotion || !playback.busy || isFlat()) facing = scene.flipped;
    // Never under a finger: it would end on another square.
    if (table.held) return;
    camera.face(facing);
    if (dt > 0 || !camera.still) camera.update(dt, reducedMotion);
  };

  return {
    camera,
    get busy() { return !isFlat() && playback.busy; },
    step: (across, down) => seenStep(SIZE, camera.camera.pose.yaw, across, down),
    squareAt(x, y, isUseful, dragging) {
      scene = table.scene();
      const pieces = dragging ? undefined : standing;
      const cell = pick(x, y, isUseful, REACH, pieces);
      if (cell >= 0) return squareOf(cell) ?? besideLight(cell, x, y);
      // Beside the board: the nearest dark square within reach.
      const near = pick(x, y, () => true, REACH, pieces);
      return near < 0 ? null : squareOf(near);
    },
    centre(square) {
      scene = table.scene();
      const piece = scene.board[square];
      project(camera, xOf(square), piece ? 0.9 * heightOf(piece) : 0, zOf(square), point);
      return { x: point[0], y: point[1] };
    },
    input: (event, isUseful, isFree) => camera.input(event, (x, y) => isFree(x, y) && isOpen(x, y, isUseful)),
    isOpen,
    show: playback.push,
    settle: playback.settle,
    update(dt, reducedMotion) {
      scene = table.scene();
      playback.update(dt);
      sit(dt, reducedMotion);
      spots.update(dt, reducedMotion);
      arc.update(dt, reducedMotion);
      if (!isFlat()) help.update(dt);
    },
    draw(r3) {
      scene = table.scene();
      useTheme(r3.theme);
      // Told by the renderer only: not even the first frame shows a view on its way.
      if (r3.reducedMotion) sit(0, true);
      r3.begin(camera, colors.look);
      drawTable(r3, camera, SIZE, things);
      arc.draw(r3, colors);
      drawBoard(r3, SIZE, skin?.border ?? WOODS.frame, colorOf, camera.rim, skin?.material, skin?.material);
      r3.push();
      r3.glow(MARK_GLOW);
      drawMarks(r3);
      r3.pop();
      const pieces = r3.reducedMotion ? playback.settled : playback.pieces;
      const { dragged, selected, taken } = scene;
      const isTaken = ({ square, tip = 0 }: ShownPiece) => tip > 0 || taken.some((other) => cellOf(other) === square);
      for (const pose of pieces) {
        if (dragged && pose.square === cellOf(dragged.square)) continue;
        drawPose(r3, pose, isTaken(pose), selected !== null && pose.square === cellOf(selected) ? CHOSEN_LIFT : 0);
        drawDust(r3, SIZE, pose, DISC_RADIUS, colors.dust);
      }
      if (dragged) drawInHand(r3, dragged);
    },
    drawOver(r) {
      const opacity = 1 - camera.ink;
      if (opacity <= 0) return;
      scene = table.scene();
      useTheme(r.theme);
      if (opacity < 1) r.opacity(opacity);
      drawNumbers(r);
      for (const square of scene.taken) {
        project(camera, xOf(square), heightOf(scene.board[square]), zOf(square), point);
        drawCross(r, colors, point[0], point[1]);
      }
      for (const { square } of scene.targets) {
        if (spots.at(cellOf(square), point)) continue;
        project(camera, xOf(square), 0, zOf(square), point);
        r.opacity(opacity * THROUGH);
        r.circle(point[0], point[1], 7.5, colors.ink);
        r.circle(point[0], point[1], 5.8, SIGNAL);
        r.opacity(opacity);
      }
      const { mark } = scene;
      if (mark && projectBadge(camera, SIZE, cellOf(mark.square), point)) drawQuestion(r, colors, point[0], point[1], mark.progress);
      if (table.showsHelp && !camera.turned) help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}
