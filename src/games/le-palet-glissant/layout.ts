import type { GameShape, Rect } from '../../core/contract';
import type { Camera } from '../../gl3d/types';
import { HL, HW, TABLE_L, TABLE_W } from './rules';

export const VIEW = { width: 360, height: 640 };
export const WIDE = { height: 360 };
// Upright 54 deg pitch keeps the full 344 px width inside the free height at 360 x 640; wide 66 deg pitch fills phone landscape height.
export const PITCH = 0.94;
export const SIN_P = Math.sin(PITCH);
export const COS_P = Math.cos(PITCH);
export const PITCH_WIDE = 1.16;
export const SIN_PW = Math.sin(PITCH_WIDE);
export const COS_PW = Math.cos(PITCH_WIDE);

// Shared outer table dimensions (metres) so camera framing, brackets and 2D/3D rails match exactly.
export const RAIL_W = 0.068;
export const PLINTH_PAD = 0.008;
export const OUTER_PAD = 0.009;
export const RAIL_TOP_Y = 0.074;
export const BRACKET_TOP_Y = 0.077;
export const PLINTH_BOT_Y = 0.096;

const OUTER_BOX_W = TABLE_W + 2 * (RAIL_W + OUTER_PAD);
const OUTER_BOX_L = TABLE_L + 2 * (RAIL_W + OUTER_PAD);

// Vertical visual extents from y = 0 along screen Y (back corner bracket top up, front plinth bottom down).
const TOP_EXT_U = (HL + RAIL_W + OUTER_PAD) * SIN_P + BRACKET_TOP_Y * COS_P;
const BOT_EXT_U = (HL + RAIL_W + OUTER_PAD) * SIN_P + PLINTH_BOT_Y * COS_P;
const PROJ_L_U = TOP_EXT_U + BOT_EXT_U;

const TOP_EXT_W = (HW + RAIL_W + OUTER_PAD) * SIN_PW + BRACKET_TOP_Y * COS_PW;
const BOT_EXT_W = (HW + RAIL_W + OUTER_PAD) * SIN_PW + PLINTH_BOT_Y * COS_PW;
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
    // Shift cy slightly so the visual top bracket and bottom plinth share equal top/bottom margins.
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
    // Message under the title ends around y = 126 on upright phones; keep 8 px on the sides and 10 px at the bottom.
    return fitInBox(W, H, false, Math.max(8, overL + 8), 126, W - Math.max(8, overR + 8), H - 10);
  }
  if (W >= 620) {
    // Flat phones (740 x 360 and 568 x 320 scaled to height 360 -> W = 639):
    // fill the height between the left column (about 135 px at 740 x 360) and the right ? button.
    const left = Math.max(135, overL + 8);
    const right = W - Math.max(10, overR + 8);
    return fitInBox(W, H, true, left, 10, right, H - 10);
  }
  // Tablet landscape (1280 x 800 scaled to height 360 -> W = 576):
  // sit below the transient message pill so the table stays centred and over 1,000 px wide.
  const left = Math.max(12, overL + 8);
  const right = W - Math.max(12, overR + 8);
  return fitInBox(W, H, true, left, 84, right, H - 10);
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });

export function tableToScreen(l: Layout, wx: number, wz: number, is3D: boolean): [number, number] {
  const s = is3D ? l.scale3d : l.scale2d;
  const py = is3D ? (l.wide ? SIN_PW : SIN_P) : 1;
  return l.wide ? [l.cx - s * wz, l.cy + s * wx * py] : [l.cx + s * wx, l.cy + s * wz * py];
}

export function screenToTable(l: Layout, sx: number, sy: number, is3D: boolean): [number, number] {
  const s = is3D ? l.scale3d : l.scale2d;
  const py = is3D ? (l.wide ? SIN_PW : SIN_P) : 1;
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

export function outerBounds(l: Layout, is3D: boolean): Rect {
  if (!is3D) {
    const s = l.scale2d;
    const w = (l.wide ? OUTER_BOX_L : OUTER_BOX_W) * s;
    const h = (l.wide ? OUTER_BOX_W : OUTER_BOX_L) * s;
    return { x: l.cx - w / 2, y: l.cy - h / 2, width: w, height: h };
  }
  const s = l.scale3d;
  if (!l.wide) {
    const w = OUTER_BOX_W * s;
    const top = l.cy - TOP_EXT_U * s;
    return { x: l.cx - w / 2, y: top, width: w, height: PROJ_L_U * s };
  }
  const w = OUTER_BOX_L * s;
  const top = l.cy - TOP_EXT_W * s;
  return { x: l.cx - w / 2, y: top, width: w, height: PROJ_W_W * s };
}

export function tableCamera(l: Layout): Camera {
  const { width: W, height: H, cx, cy, scale3d: scale } = l;
  const sinP = l.wide ? SIN_PW : SIN_P;
  const cosP = l.wide ? COS_PW : COS_P;
  const near = 0.5;
  const far = 30;
  const dist = 10;
  const view = l.wide
    ? new Float32Array([0, -sinP, cosP, 0, 0, cosP, sinP, 0, -1, 0, 0, 0, 0, 0, -dist, 1])
    : new Float32Array([1, 0, 0, 0, 0, cosP, sinP, 0, 0, -sinP, cosP, 0, 0, 0, -dist, 1]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0,
    0, (2 * scale) / H, 0, 0,
    0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] };
}
