import type { GameShape, Rect } from '../../core/contract';
import type { Camera } from '../../gl3d/types';
import { HL, HW, TABLE_L, TABLE_W } from './rules';

export const VIEW = { width: 360, height: 640 };
export const WIDE = { height: 360 };
export const PITCH = 1.28;
export const SIN_P = Math.sin(PITCH);
export const COS_P = Math.cos(PITCH);

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly board: Rect;
  readonly cx: number;
  readonly cy: number;
  readonly scale2d: number;
  readonly scale3d: number;
}

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  const { width: W, height: H, wide } = shape;
  if (!wide) {
    const bh = Math.round((H - 122) * 0.919);
    const bw = Math.round(bh * (TABLE_W / TABLE_L));
    const bx = Math.round((W - bw) / 2);
    const by = 132;
    return {
      width: W, height: H, wide: false,
      board: { x: bx, y: by, width: bw, height: bh },
      cx: bx + bw / 2, cy: by + bh / 2,
      scale2d: bw / TABLE_W,
      scale3d: Math.min(bw / TABLE_W, bh / (TABLE_L * SIN_P)),
    };
  }
  const leftMin = W >= 620 ? 225 : W >= 540 ? 102 : 20;
  const maxLen = W - leftMin - 16;
  const len = Math.min(maxLen, (H - 44) * (TABLE_L / TABLE_W));
  const wid = len * (TABLE_W / TABLE_L);
  const bx = leftMin + Math.max(0, (maxLen - len) / 2);
  const by = W < 540 ? Math.max(12, H - wid - 14) : (H - wid) / 2;
  return {
    width: W, height: H, wide: true,
    board: { x: bx, y: by, width: len, height: wid },
    cx: bx + len / 2, cy: by + wid / 2,
    scale2d: len / TABLE_L,
    scale3d: Math.min(len / TABLE_L, wid / (TABLE_W * SIN_P)),
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });

export function tableToScreen(l: Layout, wx: number, wz: number, is3D: boolean): [number, number] {
  const s = is3D ? l.scale3d : l.scale2d;
  const py = is3D ? SIN_P : 1;
  return l.wide ? [l.cx - s * wz, l.cy + s * wx * py] : [l.cx + s * wx, l.cy + s * wz * py];
}

export function screenToTable(l: Layout, sx: number, sy: number, is3D: boolean): [number, number] {
  const s = is3D ? l.scale3d : l.scale2d;
  const py = is3D ? SIN_P : 1;
  return l.wide ? [(sy - l.cy) / (s * py), -(sx - l.cx) / s] : [(sx - l.cx) / s, (sy - l.cy) / (s * py)];
}

export function rectAtWorld(l: Layout, wx: number, wz: number, r: number, is3D: boolean): Rect {
  const [sx, sy] = tableToScreen(l, wx, wz, is3D);
  const px = r * (is3D ? l.scale3d : l.scale2d);
  return { x: sx - px, y: sy - px, width: px * 2, height: px * 2 };
}

export function boardOutline(l: Layout, is3D: boolean): readonly number[] {
  const a = tableToScreen(l, -HW, -HL, is3D);
  const b = tableToScreen(l, HW, -HL, is3D);
  const c = tableToScreen(l, HW, HL, is3D);
  const d = tableToScreen(l, -HW, HL, is3D);
  return l.wide ? [c[0], c[1], b[0], b[1], a[0], a[1], d[0], d[1]] : [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]];
}

export function tableCamera(l: Layout): Camera {
  const { width: W, height: H, cx, cy, scale3d: scale } = l;
  const near = 0.5, far = 30, dist = 10;
  const view = l.wide
    ? new Float32Array([0, -SIN_P, COS_P, 0, 0, COS_P, SIN_P, 0, -1, 0, 0, 0, 0, 0, -dist, 1])
    : new Float32Array([1, 0, 0, 0, 0, COS_P, SIN_P, 0, 0, -SIN_P, COS_P, 0, 0, 0, -dist, 1]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0,
    0, (2 * scale) / H, 0, 0,
    0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] };
}
