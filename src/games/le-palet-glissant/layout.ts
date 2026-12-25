import type { GameShape, Rect } from '../../core/contract';
import type { Camera } from '../../gl3d/types';
import { HL, HW, TABLE_L, TABLE_W } from './rules';

export const VIEW = { width: 360, height: 640 };
export const WIDE = { height: 360 };
// 56 deg pitch matches the tactile tabletop feel while letting the upright table fill 94 % of width inside free height.
export const PITCH = 0.98;
export const SIN_P = Math.sin(PITCH);
export const COS_P = Math.cos(PITCH);

// Shared outer table dimensions (metres) so camera framing and 2D/3D rails match exactly.
export const RAIL_W = 0.068;
export const PLINTH_PAD = 0.008;
export const RAIL_TOP_Y = 0.074;
export const PLINTH_BOT_Y = 0.096;

const OUTER_BOX_W = TABLE_W + 2 * (RAIL_W + PLINTH_PAD);
const OUTER_BOX_L = TABLE_L + 2 * (RAIL_W + PLINTH_PAD);

// Vertical visual extents from y = 0 along screen Y (back rail top up, front plinth bottom down).
const TOP_EXT_U = (HL + RAIL_W) * SIN_P + RAIL_TOP_Y * COS_P;
const BOT_EXT_U = (HL + RAIL_W + PLINTH_PAD) * SIN_P + PLINTH_BOT_Y * COS_P;
const PROJ_L_U = TOP_EXT_U + BOT_EXT_U;

const TOP_EXT_W = (HW + RAIL_W) * SIN_P + RAIL_TOP_Y * COS_P;
const BOT_EXT_W = (HW + RAIL_W + PLINTH_PAD) * SIN_P + PLINTH_BOT_Y * COS_P;
const PROJ_W_W = TOP_EXT_W + BOT_EXT_W;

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

function fitInBox(
  W: number, H: number, wide: boolean,
  left: number, top: number, right: number, bottom: number,
): Layout {
  const availW = Math.max(120, right - left);
  const availH = Math.max(120, bottom - top);
  const cx = (left + right) / 2;
  const midY = (top + bottom) / 2;
  if (!wide) {
    const scale2d = Math.min(availW / OUTER_BOX_W, availH / OUTER_BOX_L);
    const scale3d = Math.min(availW / OUTER_BOX_W, availH / PROJ_L_U);
    const bw = TABLE_W * scale2d;
    const bh = TABLE_L * scale2d;
    // Shift cy slightly so the visual top rail and bottom plinth share equal top/bottom margins.
    const cy = midY + ((TOP_EXT_U - BOT_EXT_U) * scale3d) / 2;
    return {
      width: W, height: H, wide: false,
      board: { x: cx - bw / 2, y: midY - bh / 2, width: bw, height: bh },
      cx, cy, scale2d, scale3d,
    };
  }
  const scale2d = Math.min(availW / OUTER_BOX_L, availH / OUTER_BOX_W);
  const scale3d = Math.min(availW / OUTER_BOX_L, availH / PROJ_W_W);
  const bw = TABLE_L * scale2d;
  const bh = TABLE_W * scale2d;
  const cy = midY + ((TOP_EXT_W - BOT_EXT_W) * scale3d) / 2;
  return {
    width: W, height: H, wide: true,
    board: { x: cx - bw / 2, y: midY - bh / 2, width: bw, height: bh },
    cx, cy, scale2d, scale3d,
  };
}

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  const { width: W, height: H, wide } = shape;
  const overL = shape.over?.left ?? 0;
  const overR = shape.over?.right ?? 0;
  if (!wide) {
    // Status banner occupies y = 72..122 on upright phone; keep 8 px clean margin on left, right and bottom.
    return fitInBox(W, H, false, Math.max(8, overL + 8), 122, W - Math.max(8, overR + 8), H - 8);
  }
  if (W >= 620) {
    // Phone landscape (740 x 360 and 568 x 320): stay right of the left status block and below the top-right ? button.
    const left = Math.max(225, overL + 8);
    const right = W - Math.max(10, overR + 8);
    const top = W >= 660 ? 60 : 68;
    return fitInBox(W, H, true, left, top, right, H - 10);
  }
  // Tablet landscape (1280 x 800 scaled to height 360 -> W = 576): pick the free box yielding the largest whole table.
  const aLeft = Math.max(12, overL + 8);
  const aRight = W - Math.max(12, overR + 8);
  const boxA = fitInBox(W, H, true, aLeft, 88, aRight, H - 10);
  const bLeft = Math.max(108, overL + 8);
  const bRight = W - Math.max(10, overR + 8);
  const boxB = fitInBox(W, H, true, bLeft, 36, bRight, H - 10);
  return boxA.scale3d >= boxB.scale3d ? boxA : boxB;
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
  const near = 0.5;
  const far = 30;
  const dist = 10;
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
