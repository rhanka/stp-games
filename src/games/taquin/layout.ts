import type { GameShape, Rect } from '../../core/contract';
import { createStageCamera, fitPose, type Pose, type StageCamera } from '../../gl3d/stage';
import type { Vec3 } from '../../gl3d/types';

export type ButtonId = 'undo' | 'hint' | 'peek' | 'reset';
export const BUTTON_IDS: readonly ButtonId[] = ['undo', 'hint', 'peek', 'reset'];
export const UPRIGHT: GameShape = { width: 360, height: 480, wide: false, over: { left: 0, right: 0 } };
export const FRAME = 8;
export const TILE_H = 0.16;
export const TRAY_PAD = 0.22;

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly head: Rect;
  readonly tray: Rect;
  readonly grid: { readonly x: number; readonly y: number; readonly size: number };
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number, pad = 0): boolean =>
  x >= r.x - pad && x <= r.x + r.width + pad && y >= r.y - pad && y <= r.y + r.height + pad;

export function layoutFor(shape: GameShape): Layout {
  const { width, height, wide, over } = shape;
  if (!wide) {
    const traySize = 344, x = (width - traySize) / 2, btnW = (traySize - 18) / 4;
    const buttons = { undo: { x, y: 408, width: btnW, height: 62 }, hint: { x: x + btnW + 6, y: 408, width: btnW, height: 62 },
      peek: { x: x + 2 * (btnW + 6), y: 408, width: btnW, height: 62 }, reset: { x: x + 3 * (btnW + 6), y: 408, width: btnW, height: 62 } };
    return { width, height, wide, head: { x, y: 6, width: traySize, height: 38 }, tray: { x, y: 50, width: traySize, height: traySize },
      grid: { x: x + FRAME, y: 50 + FRAME, size: traySize - 2 * FRAME }, buttons };
  }
  const maxTray = height - 16, traySize = (width - maxTray) / 2 >= 132 ? maxTray : Math.min(maxTray, width - 208);
  const tx = (width - traySize) / 2, ty = (height - traySize) / 2;
  const leftW = Math.min(148, tx - 16), leftTop = Math.max(12, over.left + 8);
  const rightW = Math.min(148, width - tx - traySize - 16), rx = tx + traySize + (width - tx - traySize - rightW) / 2;
  const rightTop = Math.max(12, over.right + 8), rightH = height - rightTop - 12;
  const gap = 8, bh = Math.min(76, (rightH - 3 * gap) / 4), by = rightTop + (rightH - (4 * bh + 3 * gap)) / 2;
  const buttons = { undo: { x: rx, y: by, width: rightW, height: bh }, hint: { x: rx, y: by + bh + gap, width: rightW, height: bh },
    peek: { x: rx, y: by + 2 * (bh + gap), width: rightW, height: bh }, reset: { x: rx, y: by + 3 * (bh + gap), width: rightW, height: bh } };
  return { width, height, wide, head: { x: (tx - leftW) / 2, y: leftTop, width: leftW, height: Math.min(176, height - leftTop - 12) },
    tray: { x: tx, y: ty, width: traySize, height: traySize }, grid: { x: tx + FRAME, y: ty + FRAME, size: traySize - 2 * FRAME }, buttons };
}

export function cameraFor(layout: Layout, n: number): { camera: StageCamera; pose: Pose } {
  const half = n / 2 + TRAY_PAD;
  const pts: Vec3[] = [[-half, 0, -half], [half, 0, -half], [half, 0, half], [-half, 0, half],
    [-half, TILE_H + 0.08, -half], [half, TILE_H + 0.08, -half], [half, TILE_H + 0.08, half], [-half, TILE_H + 0.08, half]];
  const pose: Pose = { yaw: 0, pitch: 1.12, lens: 0.04, scale: 1, x: 0, y: 0 };
  fitPose(pose, pts, layout.tray, 0.5);
  return { camera: createStageCamera({ width: layout.width, height: layout.height }, pose), pose };
}

export function projectPoint(pose: Pose, wx: number, wy: number, wz: number, out: [number, number]): [number, number] {
  const cosP = Math.cos(pose.pitch), sinP = Math.sin(pose.pitch), w = 1 - pose.lens * (wz * cosP + wy * sinP);
  out[0] = pose.x + (pose.scale * wx) / w; out[1] = pose.y - (pose.scale * (wy * cosP - wz * sinP)) / w;
  return out;
}

export function pickTile(layout: Layout, pose: Pose, solid: boolean, n: number, sx: number, sy: number): number {
  if (!solid) {
    const { x, y, size } = layout.grid;
    if (sx < x || sx >= x + size || sy < y || sy >= y + size) return -1;
    return Math.floor(((sy - y) / size) * n) * n + Math.floor(((sx - x) / size) * n);
  }
  const cosP = Math.cos(pose.pitch), sinP = Math.sin(pose.pitch);
  const u = (sx - pose.x) / pose.scale, v = (pose.y - sy) / pose.scale;
  const wz = (TILE_H * cosP - v * (1 - pose.lens * TILE_H * sinP)) / (sinP - v * pose.lens * cosP);
  const wx = u * (1 - pose.lens * (TILE_H * sinP + wz * cosP));
  const c = Math.floor(wx + n / 2), r = Math.floor(wz + n / 2);
  return r < 0 || r >= n || c < 0 || c >= n ? -1 : r * n + c;
}

export function tileRect2d(layout: Layout, n: number, index: number): Rect {
  const cell = layout.grid.size / n;
  return { x: layout.grid.x + (index % n) * cell, y: layout.grid.y + Math.floor(index / n) * cell, width: cell, height: cell };
}
