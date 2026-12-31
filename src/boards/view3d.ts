/** The same round on the wooden table, on the shared board layer. Pieces come from the same playback as in the 2D view, marks from the same scene. */
import { signal } from '@preact/signals';
import type { InputEvent, Rect, ShownView } from '../core/contract';
import type { Renderer, Theme } from '../gl/types';
import {
  type BoardCamera, type BoardSize, MARK_GLOW, TABLE_TOP, columnX, createSeatedCamera, drawAlarm, drawDot, drawDust, drawFrame, drawRing, drawTable, pushPiece, rowZ,
} from '../gl3d/board/board';
import { type BoardStep, seenStep } from '../gl3d/board/keys';
import { type SeatColors, createArc, createHelp, seatColors } from '../gl3d/board/seat';
import { HIGHEST, LOWEST, type Orbit } from '../gl3d/orbit';
import { pickGround, project } from '../gl3d/picking';
import { SIGNAL, WOODS } from '../gl3d/places/table';
import type { Material } from '../gl3d/materials';
import type { Color } from '../gl/types';
import type { MutableVec3, Renderer3D } from '../gl3d/types';
import { texts } from './texts';
import type { BoardGame, Layout, PieceLook } from './types';
import type { Place, Scene } from './view';

/** Pieces are low, and every cell can be a place to touch: the eye is high, so that the far ones stay tall. */
const PITCH = (58 * Math.PI) / 180;
const CONVERGE = 0.82;
/** On a tall upright box the board is limited by the width, so its height comes from the angle: steeper, with parallel lines (0.99 keeps the arc, which divides by the lens). */
const UPRIGHT_PITCH = (72 * Math.PI) / 180;
const UPRIGHT_CONVERGE = 0.99;
/** Taller than this, the steep eye is needed: 1.80 at 412 x 892 and 1.63 at 360 x 740, against 1.26 at 320 x 568 and 1.12 at 768 x 1024, where the seated eye already gives the board its height. */
const STEEP_OVER = 1.4;
/** One logical unit of a finger turns the eye by this much in the shared orbit: used to carry a turn onto a new camera. */
const YAW_UNIT = (0.5 * Math.PI) / 180;
const PITCH_UNIT = (0.25 * Math.PI) / 180;
const clampPitch = (pitch: number): number => Math.min(HIGHEST, Math.max(LOWEST, pitch));
/** How high the chosen piece and the piece in hand are, in cells. */
const CHOSEN = 0.14;
const IN_HAND = 0.4;

/** One slab with a frame of dark wood and a line of brass, its top at the height of the board: the ground of a board without squares. */
export function drawSlab(r3: Renderer3D, { columns, rows }: BoardSize, rim: number, color: Color, material: Material, planks = 1): void {
  const [wide, deep] = [columns + 2 * rim, rows + 2 * rim];
  r3.push();
  r3.material('varnish', 5);
  r3.box(0, (TABLE_TOP - 0.04) / 2, 0, wide, -TABLE_TOP - 0.04, deep, WOODS.frame, 0.05);
  r3.material('brass');
  const line = 0.34 * rim;
  for (let end = -1; end <= 1; end += 2) {
    r3.box(0, -0.036, (end * (rows + line)) / 2, columns + line, 0.012, 0.04, WOODS.brass);
    r3.box((end * (columns + line)) / 2, -0.036, 0, 0.04, 0.012, rows + line, WOODS.brass);
  }
  for (let i = 0; i < planks; i++) {
    r3.material(material, 3 + 7 * i);
    r3.box(0, -0.05, ((i + 0.5) / planks - 0.5) * rows, columns, 0.1, rows / planks - (planks > 1 ? 0.012 : 0), color, 0.02);
  }
  r3.pop();
}

export interface View3D {
  readonly camera: Orbit;
  /** The outline of the board with its frame, as it is seen in the base view. */
  outline(): number[];
  /** The view has another shape, from now on. `over`: the round is over, and no frame will carry a movement to its end. */
  fit(place: Place, over: boolean): void;
  /** Where a touch would be in the 2D view. False above the horizon. */
  flatten(x: number, y: number, out: { x: number; y: number }): boolean;
  step(across: number, down: number): BoardStep;
  /** Where the middle of a cell is seen now, and where a part of the 2D board is. */
  centre(cell: number): { x: number; y: number };
  seen(target: Rect): Rect;
  /** True when the event turned the view. `isFree`: a touch there would play nothing. */
  input(event: InputEvent, isFree: (x: number, y: number) => boolean): boolean;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  drawOver(r: Renderer, fresh: boolean): void;
}

export function createView3D({ size, drawSolid, guides, ground, tiles }: BoardGame, look: PieceLook, first: Place, sceneNow: () => Scene): View3D {
  let place = first;
  let { layout } = place;
  /** Where the 2D view has the middle of the board: the camera reads it. */
  const flatOf = ({ x, y, cell }: Layout) => ({ scale: cell, x: x + ((size.columns - 1) * cell) / 2, y: y + ((size.rows - 1) * cell) / 2 });
  const flat = flatOf(layout);
  // The steep eye is owned here, not by the shared orbit: a tall upright box gets its own seated camera, and the
  // player's turn is carried across when the shape crosses between the seated and the steep eye.
  const steepOf = (next: Place): boolean => next.upright && next.height > STEEP_OVER * next.width;
  /** The first camera arrives from high above; a replacement only when no frame of the arrival has been shown yet. */
  const makeCamera = (next: Place, steep: boolean, arrives: boolean, back = false): BoardCamera =>
    createSeatedCamera(next, size, {
      fit: next.seated, pitch: steep ? UPRIGHT_PITCH : PITCH, converge: steep ? UPRIGHT_CONVERGE : CONVERGE, tallest: 2 * look.height, arrives, flat, back,
    });
  let steep = steepOf(place);
  let camera = makeCamera(place, steep, true);
  /** Time has moved on this camera, or a frame of it has been shown. */
  let seen = false;
  let arc = createArc(camera, size);
  // One stable handle on whichever camera is showing now, so a round that kept it never sees a stale view.
  const shownNow = signal<ShownView>('3d');
  const movedNow = signal(false);
  const syncView = (): void => {
    shownNow.value = camera.shown.peek();
    movedNow.value = camera.moved.peek();
  };
  const orbitView: Orbit & { readonly base: BoardCamera['base'] } = {
    get camera() { return camera.camera; },
    get base() { return camera.base; },
    shown: shownNow,
    moved: movedNow,
    get turned() { return camera.turned; },
    get still() { return camera.still; },
    get depth() { return camera.depth; },
    get ink() { return camera.ink; },
    get home() { return camera.home; },
    input(event, isFree) { const took = camera.input(event, isFree); syncView(); return took; },
    turn(event) { camera.turn(event); syncView(); },
    face(back) { camera.face(back); syncView(); },
    show(view, atOnce) { camera.show(view, atOnce); syncView(); },
    endChange() { camera.endChange(); syncView(); },
    reset() { camera.reset(); syncView(); },
    update(dt, reducedMotion) { if (dt > 0) seen = true; camera.update(dt, reducedMotion); syncView(); },
  };
  /** A new seated or steep camera for `next`, with the player's turn carried across, inside the orbit's limits. */
  const replaceCamera = (next: Place, nextSteep: boolean, over: boolean): void => {
    const old = camera;
    const oldBase = steep ? UPRIGHT_PITCH : PITCH;
    old.endChange();
    const flat2d = old.shown.peek() === '2d';
    if (flat2d) old.show('3d', true);
    const home = old.home;
    const dyaw = Math.atan2(Math.sin(old.camera.pose.yaw - home), Math.cos(old.camera.pose.yaw - home));
    // A return to the base view under way: the view is not `moved`, and the turn has not settled yet.
    const returning = !old.moved.peek() && !old.still;
    const turned = old.turned;
    const newBase = nextSteep ? UPRIGHT_PITCH : PITCH;
    const carried = clampPitch(newBase + (clampPitch(old.camera.pose.pitch) - oldBase)) - newBase;
    // A replacement arrives only before any frame of the arrival has been shown, and never from a flat camera.
    const fresh = makeCamera(next, nextSteep, !seen && !flat2d, home > Math.PI / 2);
    camera = fresh;
    seen ||= flat2d;
    arc = createArc(fresh, size);
    steep = nextSteep;
    // Before any turn of the player, the arrival of the new camera is its own carry: it starts high again.
    if ((turned || !returning) && (dyaw !== 0 || carried !== 0 || turned)) {
      fresh.update(1, true);
      const y0 = fresh.camera.pose.y + 100;
      const x1 = -dyaw / YAW_UNIT;
      const y1 = y0 + carried / PITCH_UNIT;
      fresh.turn({ phase: 'down', x: 0, y: y0 });
      fresh.turn({ phase: 'move', x: x1, y: y1 });
      fresh.turn({ phase: 'up', x: x1, y: y1 });
      if (!returning && dyaw === 0 && carried === 0) arc.update(1, false);
      if (returning) fresh.reset();
    }
    if (flat2d) fresh.show('2d', true);
    // A finished round gives no more frames: no movement may be left under way.
    if (over) fresh.update(1, true);
    syncView();
  };
  let help = createHelp(texts.help, place.helpY, place.letter);
  const point: MutableVec3 = [0, 0, 0];
  let theme: Theme | null = null;
  let colors: SeatColors;
  const xOf = (cell: number) => columnX(size, cell % size.columns);
  const zOf = (cell: number) => rowZ(size, Math.floor(cell / size.columns));
  const eye = () => camera.camera.pose.yaw;
  const inHand = { piece: 0, square: -1, column: 0, row: 0, lift: IN_HAND, scale: 1, fall: 0, yaw: 0, flip: 0 };

  const drawMarks = (r3: Renderer3D, { last, decided, targets, victims, chosen, aimed, held, hinted }: Scene) => {
    const around = look.radius + 0.07;
    for (const cell of last) drawRing(r3, xOf(cell), zOf(cell), around, 0.05, 0.02, WOODS.brass);
    for (const cell of targets) drawDot(r3, xOf(cell), zOf(cell), SIGNAL, WOODS.ebony);
    for (const cell of victims) drawAlarm(r3, xOf(cell), zOf(cell), around);
    for (const cell of [...decided, ...hinted, ...(chosen === null ? [] : [chosen])]) {
      drawRing(r3, xOf(cell), zOf(cell), around, 0.13, 0.03, WOODS.ebony);
      drawRing(r3, xOf(cell), zOf(cell), around, 0.075, 0.06, SIGNAL);
    }
    if (aimed === null) return;
    if (guides && held) {
      r3.box(0, 0.012, zOf(aimed), size.columns, 0.02, 0.09, SIGNAL);
      r3.box(xOf(aimed), 0.012, 0, 0.09, 0.02, size.rows, SIGNAL);
    }
    drawFrame(r3, xOf(aimed), zOf(aimed), 0.1, 0.03, WOODS.ebony);
    drawFrame(r3, xOf(aimed), zOf(aimed), 0.06, 0.06, SIGNAL, 0.02);
  };

  return {
    camera: orbitView,
    outline() {
      const [x, z] = [size.columns / 2 + camera.rim, size.rows / 2 + camera.rim];
      return [[-x, -z], [x, -z], [x, z], [-x, z]].flatMap(([across, away]) => {
        project(camera.base, across, 0, away, point);
        return [point[0], point[1]];
      });
    },
    fit(next, over) {
      place = next;
      ({ layout } = place);
      Object.assign(flat, flatOf(layout));
      const nextSteep = steepOf(place);
      if (nextSteep !== steep) replaceCamera(place, nextSteep, over);
      else camera.fitTo(place.seated, place);
      help = createHelp(texts.help, place.helpY, place.letter);
      theme = null;
      syncView();
    },
    flatten(x, y, out) {
      if (!pickGround(camera, x, y, point, look.height / 2)) return false;
      out.x = layout.x + (point[0] + (size.columns - 1) / 2) * layout.cell;
      out.y = layout.y + (point[2] + (size.rows - 1) / 2) * layout.cell;
      return true;
    },
    step: (across, down) => seenStep(size, eye(), across, down),
    centre(cell) {
      project(camera, xOf(cell), look.height / 2, zOf(cell), point);
      return { x: point[0], y: point[1] };
    },
    seen({ x, y, width, height }) {
      const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([left, top]) => {
        project(camera, (left - layout.x) / layout.cell - (size.columns - 1) / 2, 0, (top - layout.y) / layout.cell - (size.rows - 1) / 2, point);
        return [point[0], point[1]];
      });
      const [left, top] = [0, 1].map((axis) => Math.min(...corners.map((corner) => corner[axis])));
      const [right, bottom] = [0, 1].map((axis) => Math.max(...corners.map((corner) => corner[axis])));
      return { x: left, y: top, width: right - left, height: bottom - top };
    },
    input(event, isFree) { return orbitView.input(event, isFree); },
    update(dt, reducedMotion) {
      orbitView.update(dt, reducedMotion);
      arc.update(dt, reducedMotion);
      if (camera.shown.peek() !== '2d') help.update(dt);
    },
    draw(r3) {
      seen = true;
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = seatColors(theme, camera, size, place.width);
        if (ground) colors.look = ground.look(theme);
      }
      // Told by the renderer only: not even the first frame shows a view on its way.
      if (r3.reducedMotion) camera.update(0, true);
      const scene = sceneNow();
      r3.begin(camera, colors.look);
      if (ground) ground.drawSolid(r3, camera, scene.glad);
      else drawTable(r3, camera, size);
      arc.draw(r3, colors);
      drawSolid(r3, camera.rim);
      for (const [cell, gone] of scene.gone.entries()) {
        r3.push();
        r3.translate(xOf(cell), 0, zOf(cell));
        tiles!.drawSolid(r3, cell, gone);
        r3.pop();
      }
      r3.push();
      r3.glow(MARK_GLOW);
      drawMarks(r3, scene);
      r3.pop();
      for (const pose of scene.pieces) {
        pushPiece(r3, size, pose, look.height, look.radius, 0, 0, eye());
        if (pose.square === scene.chosen) r3.translate(0, CHOSEN, 0);
        look.drawSolid(r3, pose.piece);
        r3.pop();
        drawDust(r3, size, pose, look.radius, colors.dust);
      }
      if (scene.aimed === null || !scene.held) return;
      inHand.piece = scene.held;
      inHand.column = scene.aimed % size.columns;
      inHand.row = Math.floor(scene.aimed / size.columns);
      pushPiece(r3, size, inHand, look.height, look.radius, 0, 0, eye());
      look.drawSolid(r3, inHand.piece);
      r3.pop();
    },
    drawOver(r, fresh) {
      const opacity = 1 - camera.ink;
      if (opacity <= 0 || !fresh || camera.turned) return;
      if (opacity < 1) r.opacity(opacity);
      help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}
