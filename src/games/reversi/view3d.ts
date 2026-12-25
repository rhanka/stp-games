/**
 * The same round on the wooden table, on the shared board layer: a board of green cloth in its frame. A disc comes down on its square, then
 * those that it takes turn over one after the other. The marks come from the same `Scene` as those of the 2D view.
 */
import type { InputEvent } from '../../core/contract';
import type { Color, Renderer, Theme } from '../../gl/types';
import {
  MARK_GLOW, columnX, createSeatedCamera, drawBoard, drawDot, drawDust, drawFrame, drawRing, drawTable, pushPiece, rowZ,
} from '../../gl3d/board/board';
import type { BoardEvent } from '../../gl3d/board/events';
import { type BoardStep, seenStep } from '../../gl3d/board/keys';
import { createPlayback, type ShownPiece } from '../../gl3d/board/playback';
import { type SeatColors, createArc, createHelp, seatColors } from '../../gl3d/board/seat';
import type { Material } from '../../gl3d/materials';
import type { Orbit } from '../../gl3d/orbit';
import { pickGround, project } from '../../gl3d/picking';
import { SIGNAL, WOODS } from '../../gl3d/places/table';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { COLORS, type DiscColors, HEIGHT, RADIUS, drawDisc3D } from './pieces3d';
import { type Player, SIZE as SIDE, columnOf, rowOf } from './rules';
import { texts } from './texts';
import { BOARD_LEFT, BOARD_SIZE, BOARD_TOP, CELL_SIZE, type Scene, VIEW_HEIGHT, VIEW_WIDTH, drawCards } from './view';

const VIEW = { width: VIEW_WIDTH, height: VIEW_HEIGHT };
const SIZE = { columns: SIDE, rows: SIDE };
/** Discs are flat, and every square can be a place to touch: the eye is high, so that the far ones stay tall. */
const PITCH = (60 * Math.PI) / 180;
const CONVERGE = 0.84;
/** Under the board: the arc, the line of help, then the plates. */
const FIT = { x: 0, y: 6, width: VIEW_WIDTH, height: 326 };
const HELP_Y = 377;
const CARDS_Y = 394;
/** How high a disc comes from. */
const DROP = 1.1;
/** The felt, in two greens. */
export const CLOTH: readonly [Color, Color] = [[0.235, 0.44, 0.315, 1], [0.182, 0.38, 0.264, 1]];

/** Pieces of the events: 0 is an empty square. */
export const pieceOf = (player: Player): number => player + 1;

/** Another table: a file of `parts/`. The rules, the marks and the shape of the discs are those of the game. */
export interface Skin {
  readonly discs: DiscColors;
  clothOf(square: number): Color;
  readonly border: Color;
  /** Of the frame. */
  readonly material: Material;
  /** On the board, under its squares: what is seen between them. */
  under(r3: Renderer3D): void;
  /** On the table, `back` behind the middle of the board. `disc` draws one, lying on the origin. */
  things(r3: Renderer3D, back: number, disc: (piece: number) => void): void;
  lookOf(look: SceneLook): SceneLook;
}

export interface View3D {
  /** What the player turns. The shell and the game read which view is shown from it. */
  readonly camera: Orbit;
  /** True while discs still move in the scene, if it was shown since the first of them did: a change to 2D does not hurry them. */
  readonly busy: boolean;
  /** Writes where a touch would be on the 2D board, as the board is shown now. Returns false above the horizon. */
  flatten(x: number, y: number, out: { x: number; y: number }): boolean;
  /** The step between squares for an arrow of the screen, to the right and towards the player, as the board is shown now. */
  step(across: number, down: number): BoardStep;
  /** Where the middle of a square is seen now. */
  centre(index: number): { x: number; y: number };
  /** True when the event turned the view: the game ignores it. `isFree`: a touch there would play nothing. */
  input(event: InputEvent, isFree: (x: number, y: number) => boolean): boolean;
  show(events: readonly BoardEvent[]): void;
  /** Ends the movements at once. */
  settle(): void;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  /** The plates and the help, over the scene. */
  drawOver(r: Renderer): void;
}

export function createView3D(sceneNow: () => Scene, skin?: Skin): View3D {
  const discs = skin?.discs ?? COLORS;
  /** Of the disc that would be played, for each side. */
  const ghosts = [clear(discs.ebony, 0.5), clear(discs.ivory, 0.55)] as const;
  const things = skin && ((r3: Renderer3D, back: number) => skin.things(r3, back, (piece) => drawDisc3D(r3, piece, discs, true)));
  const camera = createSeatedCamera(VIEW, SIZE, {
    fit: FIT,
    pitch: PITCH,
    converge: CONVERGE,
    tallest: HEIGHT,
    flat: { scale: CELL_SIZE, x: BOARD_LEFT + BOARD_SIZE / 2, y: BOARD_TOP + BOARD_SIZE / 2 },
    arrives: true,
  });
  const playback = createPlayback(sceneNow().board.map((cell) => (cell === null ? 0 : pieceOf(cell))), SIDE);
  const arc = createArc(camera, SIZE);
  const help = createHelp(texts.help, HELP_Y);
  const point: MutableVec3 = [0, 0, 0];
  let theme: Theme | null = null;
  let colors: SeatColors;
  /** The scene was shown since the last move. */
  let watched = false;

  const useTheme = (next: Theme) => {
    if (next === theme) return;
    theme = next;
    colors = seatColors(next, camera, SIZE, VIEW_WIDTH);
    if (skin) colors.look = skin.lookOf(colors.look);
  };
  const xOf = (index: number) => columnX(SIZE, columnOf(index));
  const zOf = (index: number) => rowZ(SIZE, rowOf(index));
  const isFlat = () => camera.shown.peek() === '2d';
  const clothOf = (index: number): Color => CLOTH[(columnOf(index) + rowOf(index)) % 2];

  const drawMarks = (r3: Renderer3D) => {
    const { legal, cursor, turn } = sceneNow();
    for (let i = 0; i < legal.length; i++) {
      const { index } = legal[i];
      const aimed = index === cursor;
      if (aimed) r3.cylinder(xOf(index), HEIGHT / 2, zOf(index), RADIUS, HEIGHT, ghosts[turn]);
      r3.push();
      r3.translate(0, aimed ? HEIGHT : 0, 0);
      drawDot(r3, xOf(index), zOf(index), SIGNAL, WOODS.ebony);
      r3.pop();
    }
    if (cursor !== null) {
      drawFrame(r3, xOf(cursor), zOf(cursor), 0.1, 0.03, WOODS.ebony);
      drawFrame(r3, xOf(cursor), zOf(cursor), 0.06, 0.06, SIGNAL, 0.02);
    }
  };

  /** A disc that comes in is whole: it falls on its square, and grows for no one. */
  const falling = { piece: 0, square: 0, column: 0, row: 0, lift: 0, scale: 1, fall: 0, yaw: 0, flip: 0 };
  const poseOf = (pose: ShownPiece): ShownPiece | null => {
    if (pose.scale === 1) return pose;
    if (pose.scale === 0) return null;
    falling.piece = pose.piece;
    falling.square = pose.square;
    falling.column = pose.column;
    falling.row = pose.row;
    falling.lift = DROP * (1 - pose.scale);
    return falling;
  };

  return {
    camera,
    get busy() { return watched && playback.busy; },
    flatten(x, y, out) {
      if (!pickGround(camera, x, y, point)) return false;
      out.x = BOARD_LEFT + (point[0] + SIDE / 2) * CELL_SIZE;
      out.y = BOARD_TOP + (point[2] + SIDE / 2) * CELL_SIZE;
      return true;
    },
    step: (across, down) => seenStep(SIZE, camera.camera.pose.yaw, across, down),
    centre(index) {
      project(camera, xOf(index), 0, zOf(index), point);
      return { x: point[0], y: point[1] };
    },
    input: camera.input,
    show(events) {
      watched = !isFlat();
      playback.push(events);
    },
    settle: playback.settle,
    update(dt, reducedMotion) {
      if (reducedMotion) playback.settle();
      else playback.update(dt);
      camera.update(dt, reducedMotion);
      arc.update(dt, reducedMotion);
      if (isFlat()) return;
      watched = true;
      help.update(dt);
    },
    draw(r3) {
      useTheme(r3.theme);
      // Told by the renderer only: not even the first frame shows a view on its way.
      if (r3.reducedMotion) camera.update(0, true);
      r3.begin(camera, colors.look);
      drawTable(r3, camera, SIZE, things);
      arc.draw(r3, colors);
      drawBoard(r3, SIZE, skin?.border ?? WOODS.frame, skin?.clothOf ?? clothOf, camera.rim, 'felt', skin?.material);
      skin?.under(r3);
      const { lastMove } = sceneNow();
      r3.push();
      r3.glow(MARK_GLOW);
      // Nothing is marked while discs still turn: it is what they show that counts.
      if (r3.reducedMotion || !playback.busy) drawMarks(r3);
      if (lastMove !== null) drawRing(r3, xOf(lastMove), zOf(lastMove), 0.45, 0.05, 0.05, SIGNAL);
      r3.pop();
      const pieces = r3.reducedMotion ? playback.settled : playback.pieces;
      for (let i = 0; i < pieces.length; i++) {
        const pose = poseOf(pieces[i]);
        if (!pose) continue;
        pushPiece(r3, SIZE, pose, HEIGHT, RADIUS, 0, 0, camera.camera.pose.yaw);
        drawDisc3D(r3, pose.piece, discs, pose.flip === 0);
        r3.pop();
        drawDust(r3, SIZE, pose, RADIUS, colors.dust);
      }
    },
    drawOver(r) {
      const opacity = 1 - camera.ink;
      if (opacity <= 0) return;
      const scene = sceneNow();
      if (opacity < 1) r.opacity(opacity);
      drawCards(r, scene, CARDS_Y);
      if (scene.lastMove === null && !camera.turned) help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}

const clear = ([r, g, b]: Color, opacity: number): Color => [r, g, b, opacity];
