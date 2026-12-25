import type { GameShape, Rect } from '../../core/contract';

export const MAP_W = 9;
export const MAP_H = 14;
export const VIEW = { width: 360, height: 556 };
export const WIDE = { height: 360 };
export const BUTTON_IDS = ['hint', 'reset'] as const;
export type ButtonId = (typeof BUTTON_IDS)[number];

export interface Pt {
  x: number;
  y: number;
}

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly board: Rect;
  readonly info: Rect;
  readonly leftTag: Rect;
  readonly rightTag: Rect;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** Rotates upright (9 x 14) coordinates 90 degrees clockwise into wide (14 x 9) space. */
export const uprightToWide = (ux: number, uy: number, out: Pt = { x: 0, y: 0 }): Pt => {
  out.x = MAP_H - uy;
  out.y = ux;
  return out;
};

/** Inverse of uprightToWide: maps wide (14 x 9) coordinates back to upright (9 x 14). */
export const wideToUpright = (wx: number, wy: number, out: Pt = { x: 0, y: 0 }): Pt => {
  out.x = wy;
  out.y = MAP_H - wx;
  return out;
};

export const mapScale = (layout: Layout): number =>
  layout.board.width / (layout.wide ? MAP_H : MAP_W);

/** Converts an upright map point (9 x 14) to logical canvas coordinates. */
export function mapToScreen(layout: Layout, ux: number, uy: number, out: Pt = { x: 0, y: 0 }): Pt {
  const s = mapScale(layout);
  if (!layout.wide) {
    out.x = layout.board.x + ux * s;
    out.y = layout.board.y + uy * s;
  } else {
    out.x = layout.board.x + (MAP_H - uy) * s;
    out.y = layout.board.y + ux * s;
  }
  return out;
}

/** Converts logical canvas coordinates to upright map coordinates (9 x 14). */
export function screenToMap(layout: Layout, sx: number, sy: number, out: Pt = { x: 0, y: 0 }): Pt {
  const s = mapScale(layout);
  const lx = (sx - layout.board.x) / s;
  const ly = (sy - layout.board.y) / s;
  if (!layout.wide) {
    out.x = lx;
    out.y = ly;
  } else {
    out.x = ly;
    out.y = MAP_H - lx;
  }
  return out;
}

/** Converts an upright vector (dx, dy) to screen direction units. */
export function vecToScreen(layout: Layout, dx: number, dy: number, out: Pt = { x: 0, y: 0 }): Pt {
  if (!layout.wide) {
    out.x = dx;
    out.y = dy;
  } else {
    out.x = -dy;
    out.y = dx;
  }
  return out;
}

/** Converts a screen drag vector (dx, dy) into upright map direction units. */
export function screenVecToMap(layout: Layout, dx: number, dy: number, out: Pt = { x: 0, y: 0 }): Pt {
  if (!layout.wide) {
    out.x = dx;
    out.y = dy;
  } else {
    out.x = dy;
    out.y = -dx;
  }
  return out;
}

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    // 234 x 364 keeps exact 9:14 proportions and uses the full height between status and buttons.
    const bw = 234;
    const bh = 364;
    const bx = (shape.width - bw) / 2;
    const by = 128;
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: 16, y: 500, width: 160, height: 48 },
      reset: { x: 184, y: 500, width: 160, height: 48 },
    };
    return {
      width: shape.width,
      height: shape.height,
      wide: false,
      board: { x: bx, y: by, width: bw, height: bh },
      info: { x: 6, y: by, width: 51, height: bh },
      leftTag: { x: 6, y: by, width: 51, height: bh },
      rightTag: { x: bx + bw + 6, y: by, width: 51, height: bh },
      buttons,
    };
  }
  const W = shape.width;
  const H = shape.height;
  if (W >= 680) {
    // Flat phone (740 x 360): keep board right of x = 225 and left info panel below y = 185.
    const rx = W - 108;
    const rw = 96;
    const availW = rx - 12 - 226;
    const availH = H - 24;
    const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
    const bw = (bh * MAP_H) / MAP_W;
    const bx = 226 + (availW - bw) / 2;
    const by = (H - bh) / 2;
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: rx, y: 224, width: rw, height: 54 },
      reset: { x: rx, y: 290, width: rw, height: 54 },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: bw, height: bh },
      info: { x: 12, y: 200, width: 198, height: 148 },
      leftTag: { x: 12, y: 200, width: 198, height: 148 },
      rightTag: { x: rx, y: Math.max(72, shape.over.right + 10), width: rw, height: 120 },
      buttons,
    };
  }
  if (W >= 540) {
    // Wide desktop/tablet (1280 x 720 -> ~650, 1280 x 800 -> ~583) and narrow flat phone.
    const top = Math.max(12, Math.min(48, shape.over.left + 4));
    const availH = H - top - 16;
    const rx = W - 106;
    const rw = 94;
    const availW = rx - 24;
    const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
    const bw = (bh * MAP_H) / MAP_W;
    const bx = 12 + (availW - bw) / 2;
    const by = top + (availH - bh) / 2;
    const infoY = Math.max(72, shape.over.right + 10);
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: rx, y: 228, width: rw, height: 54 },
      reset: { x: rx, y: 292, width: rw, height: 54 },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: bw, height: bh },
      info: { x: rx, y: infoY, width: rw, height: Math.max(90, 218 - infoY) },
      leftTag: { x: rx, y: infoY, width: rw, height: Math.max(90, 218 - infoY) },
      rightTag: { x: rx, y: infoY, width: rw, height: Math.max(90, 218 - infoY) },
      buttons,
    };
  }
  // 4:3 tablet (1024 x 768 -> ~484): place controls along the bottom so the board stays large.
  const top = Math.max(12, Math.min(54, shape.over.left + 4));
  const availH = H - 68 - top;
  const availW = W - 24;
  const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
  const bw = (bh * MAP_H) / MAP_W;
  const bx = (W - bw) / 2;
  const by = top + (availH - bh) / 2;
  const byRow = H - 60;
  const buttons: Record<ButtonId, Rect> = {
    hint: { x: 12, y: byRow, width: 136, height: 48 },
    reset: { x: 158, y: byRow, width: 136, height: 48 },
  };
  return {
    width: W,
    height: H,
    wide: true,
    board: { x: bx, y: by, width: bw, height: bh },
    info: { x: 304, y: byRow, width: W - 316, height: 48 },
    leftTag: { x: 304, y: byRow, width: W - 316, height: 48 },
    rightTag: { x: 304, y: byRow, width: W - 316, height: 48 },
    buttons,
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });
