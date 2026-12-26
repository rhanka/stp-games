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
    // Upright phone: one thin counter bar at y = 6..32, full 9:14 board in y = 38..490, buttons at y = 500.
    const bw = 288;
    const bh = 448;
    const bx = (shape.width - bw) / 2;
    const by = 41;
    const info: Rect = { x: 8, y: 6, width: shape.width - 16, height: 26 };
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: 16, y: 500, width: 160, height: 48 },
      reset: { x: 184, y: 500, width: 160, height: 48 },
    };
    return {
      width: shape.width,
      height: shape.height,
      wide: false,
      board: { x: bx, y: by, width: bw, height: bh },
      info,
      leftTag: info,
      rightTag: info,
      buttons,
    };
  }
  const W = shape.width;
  const H = shape.height;
  if (W >= 680) {
    // Flat phone (740 x 360): board (frame included) right of x = 244, counters under the left band (y >= 185), buttons at right.
    const rw = 104;
    const rx = W - rw - 10;
    const left = 256;
    const availW = rx - 10 - left;
    const availH = H - 24;
    const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
    const bw = (bh * MAP_H) / MAP_W;
    const bx = left + (availW - bw) / 2;
    const by = (H - bh) / 2;
    const info: Rect = { x: 12, y: 192, width: 200, height: 152 };
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: rx, y: 224, width: rw, height: 54 },
      reset: { x: rx, y: 290, width: rw, height: 54 },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: bw, height: bh },
      info,
      leftTag: info,
      rightTag: info,
      buttons,
    };
  }
  if (W >= 640) {
    // 16:9 desktop (1280 x 720 -> W = 640, pixels = 2): board right of the 296 CSS px message band (x = 148)
    // and >= 45% of the stage, counters under the left band, buttons at the right.
    const rw = 58;
    const rx = W - rw - 6;
    const left = 156;
    const availW = rx - 10 - left;
    const availH = H - 20;
    const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
    const bw = (bh * MAP_H) / MAP_W;
    const bx = left + (availW - bw) / 2;
    const by = (H - bh) / 2;
    const info: Rect = { x: 8, y: 186, width: 134, height: 158 };
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: rx, y: 238, width: rw, height: 52 },
      reset: { x: rx, y: 300, width: rw, height: 52 },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: bw, height: bh },
      info,
      leftTag: info,
      rightTag: info,
      buttons,
    };
  }
  if (W >= 600) {
    // Narrow flat phone (568 x 320 -> W = 639, pixels = 320/360): clear of x = 225 and y = 185, buttons >= 44 CSS px.
    const rw = 104;
    const rx = W - rw - 8;
    const left = 234;
    const availW = rx - 10 - left;
    const availH = H - 24;
    const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
    const bw = (bh * MAP_H) / MAP_W;
    const bx = left + (availW - bw) / 2;
    const by = (H - bh) / 2;
    const info: Rect = { x: 10, y: 192, width: 204, height: 152 };
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: rx, y: 222, width: rw, height: 56 },
      reset: { x: rx, y: 290, width: rw, height: 56 },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: bw, height: bh },
      info,
      leftTag: info,
      rightTag: info,
      buttons,
    };
  }
  if (W >= 472) {
    // 16:10 tablet/desktop (1280 x 800 -> W = 582.7) and 4:3 tablet (1024 x 768 -> W = 483.9):
    // board below the message pill, counters and buttons stacked cleanly on the right.
    const spacious = W >= 520;
    const top = Math.max(spacious ? 88 : 80, shape.over.left + 8);
    const rw = spacious ? 122 : 98;
    const right = spacious ? 12 : 6;
    const left = spacious ? 16 : 10;
    const gap = spacious ? 12 : 10;
    const rx = W - rw - right;
    const availW = rx - gap - left;
    const availH = H - top - 10;
    const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
    const bw = (bh * MAP_H) / MAP_W;
    const bx = left + (availW - bw) / 2;
    const by = top + (availH - bh) / 2;
    const infoTop = spacious ? top : Math.max(78, shape.over.right + 8);
    const info: Rect = { x: rx, y: infoTop, width: rw, height: Math.min(128, 218 - infoTop) };
    const buttons: Record<ButtonId, Rect> = {
      hint: { x: rx, y: 228, width: rw, height: 54 },
      reset: { x: rx, y: 294, width: rw, height: 54 },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: bw, height: bh },
      info,
      leftTag: info,
      rightTag: info,
      buttons,
    };
  }
  // 4:3 tablet (1024 x 768 -> W = 480): sit below the message pill with controls along the bottom.
  const top = Math.max(78, shape.over.left + 8);
  const availH = H - 68 - top;
  const availW = W - 24;
  const bh = Math.min(availH, (availW * MAP_W) / MAP_H);
  const bw = (bh * MAP_H) / MAP_W;
  const bx = (W - bw) / 2;
  const by = top + (availH - bh) / 2;
  const byRow = H - 60;
  const info: Rect = { x: 272, y: byRow, width: W - 284, height: 48 };
  const buttons: Record<ButtonId, Rect> = {
    hint: { x: 12, y: byRow, width: 120, height: 48 },
    reset: { x: 142, y: byRow, width: 120, height: 48 },
  };
  return {
    width: W,
    height: H,
    wide: true,
    board: { x: bx, y: by, width: bw, height: bh },
    info,
    leftTag: info,
    rightTag: info,
    buttons,
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });
