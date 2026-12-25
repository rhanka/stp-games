/** The scene of a grid: its camera, where a finger is on the sheet, and where a place of the sheet is seen. The things in it come from the game. */
import type { Rect } from '../core/contract';
import type { Renderer, Theme } from '../gl/types';
import { type BoardStep, seenStep } from '../gl3d/board/keys';
import { createOrbit, type Orbit } from '../gl3d/orbit';
import { pickGround, project } from '../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook, Vec3 } from '../gl3d/types';
import type { Sheet } from './game';
import { type Board, type Layout, UPRIGHT } from './layout';
import type { Puzzle } from './logic';

/** Where a point of the scene is on the screen, and how many logical units a metre has there. */
export interface Seen { x: number; y: number; unit: number }
export type See = (x: number, height: number, z: number) => Seen;

export interface Solid<P extends Puzzle> {
  /** Metres: the tallest thing on a cell stays in view. */
  readonly tallest: number;
  /** Height of the eye in radians, and the far edge / the near one. */
  readonly pitch?: number;
  readonly converge?: number;
  /** Metres up for each metre to the back: a grid in terraces, on a hillside. The middle of each row is on this slope. */
  readonly rise?: number;
  look(theme: Theme, board: Board): SceneLook;
  draw(r3: Renderer3D, sheet: Sheet<P>): void;
  /** Numbers over the scene. `least`: the size of the smallest letter that can be read on this screen, 12 px. */
  over?(r: Renderer, sheet: Sheet<P>, see: See, least: number): void;
}

export interface SolidView<P extends Puzzle> {
  readonly camera: Orbit;
  /** Another box, or the same one. */
  fit(layout: Layout): void;
  /** Outline of the tray, as it is seen now. */
  outline(): number[];
  flatten(x: number, y: number, out: { x: number; y: number }): boolean;
  step(across: number, down: number): BoardStep;
  /** The box around a part of the sheet, as it is seen now. */
  seenRect(rect: Rect): Rect;
  draw(r3: Renderer3D, sheet: Sheet<P>): void;
  drawOver(r: Renderer, sheet: Sheet<P>): void;
}

const PITCH = (62 * Math.PI) / 180;
const CONVERGE = 0.86;
/** 12 px on a phone 320 px wide, the narrowest one: its box is 296 px wide. */
const LEAST = 14.6;

export function createSolidView<P extends Puzzle>(solid: Solid<P>, board: Board): SolidView<P> {
  const { halfWidth, halfDepth, pitch: unit, tray } = board;
  const [middleX, middleY] = [tray.x + tray.width / 2, tray.y + tray.height / 2];
  const rise = solid.rise ?? 0;
  const groundAt = (z: number) => rise * (halfDepth - z);
  const points: Vec3[] = [0, solid.tallest].flatMap((y) => [-1, 1].flatMap((x) => [-1, 1].map((z): Vec3 => (y ? [x * (halfWidth - 0.6), y + rise * (halfDepth - z * (halfDepth - 0.6)), z * (halfDepth - 0.6)] : [x * halfWidth, rise * (halfDepth - z * halfDepth), z * halfDepth]))));
  const [view, free, flat] = [{ width: UPRIGHT.width, height: UPRIGHT.height }, { ...UPRIGHT.scene }, { scale: unit, x: middleX, y: middleY }];
  let layout = UPRIGHT;
  const camera = createOrbit({
    view, free, points: () => points, pitch: solid.pitch ?? PITCH, converge: solid.converge ?? CONVERGE, depth: 2 * halfDepth,
    flat, arrives: true,
  });
  const point: MutableVec3 = [0, 0, 0];
  const seen: Seen = { x: 0, y: 0, unit: 1 };
  const see: See = (x, height, z) => {
    project(camera.camera, x - 0.5, height, z, point);
    const [left, top] = point;
    project(camera.camera, x + 0.5, height, z, point);
    seen.unit = Math.hypot(point[0] - left, point[1] - top);
    project(camera.camera, x, height, z, point);
    [seen.x, seen.y] = point;
    return seen;
  };
  let theme: Theme | null = null;
  let look: SceneLook;
  const cornersOf = (left: number, top: number, right: number, bottom: number) => [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => {
    if (camera.shown.peek() === '2d') return [layout.sheet.left + x * layout.sheet.zoom, layout.sheet.top + y * layout.sheet.zoom];
    project(camera.camera, (x - middleX) / unit, groundAt((y - middleY) / unit), (y - middleY) / unit, point);
    return [point[0], point[1]];
  });
  return {
    camera,
    fit(next) {
      layout = next;
      const { sheet: { left, top, zoom } } = next;
      Object.assign(view, { width: next.width, height: next.height });
      Object.assign(camera.camera.views[0].area, view);
      Object.assign(free, next.scene);
      Object.assign(flat, { scale: unit * zoom, x: left + middleX * zoom, y: top + middleY * zoom });
      camera.update(0, false);
    },
    outline: () => cornersOf(tray.x, tray.y, tray.x + tray.width, tray.y + tray.height).flat(),
    flatten(x, y, out) {
      if (!pickGround(camera.camera, x, y, point)) return false;
      // Nearer to the slope each time: a few steps are enough for one that a garden can have.
      for (let i = 0; rise && i < 8; i++) if (!pickGround(camera.camera, x, y, point, groundAt(point[2]))) return false;
      out.x = middleX + point[0] * unit;
      out.y = middleY + point[2] * unit;
      return true;
    },
    step: (across, down) => seenStep(board, camera.camera.pose.yaw, across, down),
    seenRect({ x, y, width, height }) {
      const corners = cornersOf(x, y, x + width, y + height);
      const [xs, ys] = [corners.map((corner) => corner[0]), corners.map((corner) => corner[1])];
      const [left, top] = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys))];
      return { x: left, y: top, width: Math.min(view.width, Math.max(...xs)) - left, height: Math.min(view.height, Math.max(...ys)) - top };
    },
    draw(r3, sheet) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        look = solid.look(theme, board);
      }
      // Told by the renderer only: not even the first frame shows a view on its way.
      if (r3.reducedMotion) camera.update(0, true);
      r3.begin(camera.camera, look);
      solid.draw(r3, sheet);
    },
    drawOver: (r, sheet) => solid.over?.(r, sheet, see, layout.letter || LEAST),
  };
}
