import type { GameShape, Rect } from '../../core/contract';
import { createOrbit } from '../../gl3d/orbit';
import { pickGround, project } from '../../gl3d/picking';
import type { MutableVec3, Vec3 } from '../../gl3d/types';
import { boardOf, clearOf, holds, layoutFor, UPRIGHT, VIEW } from '../../grids/layout';
import type { Point } from '../../lines/trace';
import type { Grid } from './rules';

export const boardFor = (n: number) => boardOf(n, n, 0.15, 0.15);
export const centre = (n: number, at: number) => ({ x: at % n + 0.5, y: Math.floor(at / n) + 0.5 });
export const indexOf = (n: number, p: Point) => p.x >= 0 && p.y >= 0 && p.x < n && p.y < n ? Math.floor(p.y) * n + Math.floor(p.x) : -1;

export function plan(n: number) {
  const board = boardFor(n);
  const { pitch, tray, halfWidth: w } = board;
  const free = { ...UPRIGHT.scene }, view = { ...VIEW };
  const flat = { scale: pitch, x: tray.x + tray.width / 2, y: tray.y + tray.height / 2 };
  const points: Vec3[] = [-w, w].flatMap(x => [-w, w].map((z): Vec3 => [x, 0, z]));
  const orbit = createOrbit({ view, free, flat, points: () => points, pitch: 1.22, converge: 0.93, depth: w * 2 });
  const { camera } = orbit;
  const pos: MutableVec3 = [0, 0, 0];
  let layout = UPRIGHT;
  function corners({ x, y, width, height }: Rect) {
    return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]].map(([a, b]) => {
      if (orbit.shown.peek() === '2d') return [layout.sheet.left + a * layout.sheet.zoom, layout.sheet.top + b * layout.sheet.zoom];
      project(camera, (a - board.left) / pitch - n / 2, 0, (b - board.top) / pitch - n / 2, pos);
      return [pos[0], pos[1]];
    });
  }
  return {
    board, orbit,
    get layout() { return layout; },
    fit(shape: GameShape) {
      layout = clearOf(layoutFor(shape), shape, board);
      Object.assign(view, { width: shape.width, height: shape.height });
      Object.assign(camera.views[0].area, view);
      Object.assign(free, layout.scene);
      const { left, top, zoom } = layout.sheet;
      flat.scale = pitch * zoom;
      flat.x = left + (tray.x + tray.width / 2) * zoom;
      flat.y = top + (tray.y + tray.height / 2) * zoom;
      orbit.update(0, false);
    },
    field: () => corners(tray).flat(),
    target(rect: Rect) {
      const button = UPRIGHT.buttons.findIndex(b => holds(b, rect.x + rect.width / 2, rect.y + rect.height / 2));
      if (button >= 0) return layout.buttons[button];
      const pts = corners(rect);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    },
    pick(x: number, y: number, grid: Grid): Point {
      if (orbit.shown.peek() === '2d') {
        const { left, top, zoom } = layout.sheet;
        return { x: ((x - left) / zoom - board.left) / pitch, y: ((y - top) / zoom - board.top) / pitch };
      }
      // The cap stands above its square. Take it before looking at the wood.
      if (pickGround(camera, x, y, pos, 0.32)) {
        const p = { x: pos[0] + n / 2, y: pos[2] + n / 2 };
        const at = indexOf(n, p);
        const c = centre(n, at);
        if (Math.hypot(p.x - c.x, p.y - c.y) <= 0.4 && grid.pairs.some(pair => pair.includes(at))) return p;
      }
      return pickGround(camera, x, y, pos, 0.035) ? { x: pos[0] + n / 2, y: pos[2] + n / 2 } : { x: -1, y: -1 };
    },
  };
}
