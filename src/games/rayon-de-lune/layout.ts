import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 360, height: 556 };
export const WIDE = { height: 360 };
export const BUTTON_IDS = ['undo', 'reset', 'hint'] as const;
export type ButtonId = (typeof BUTTON_IDS)[number];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly board: Rect;
  readonly tray: Rect;
  readonly edge: Rect;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    // 315 / 7 = 45 CSS px per square at 360 x 640, leaving room above for the status bar.
    const side = 315, bx = 22.5, by = 132, bw = 104, gap = 8;
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: 16, y: 500, width: bw, height: 48 },
      reset: { x: 16 + bw + gap, y: 500, width: bw, height: 48 },
      hint: { x: 16 + 2 * (bw + gap), y: 500, width: bw, height: 48 },
    };
    return {
      width: shape.width, height: shape.height, wide: false,
      board: { x: bx, y: by, width: side, height: side },
      tray: { x: 16, y: 454, width: 328, height: 38 },
      edge: { x: 16, y: 454, width: 328, height: 38 }, buttons,
    };
  }
  const { width: W, height: H } = shape;
  if (W < 540) {
    // 4:3 (W = 480) down to 6:5 (W = 432): buttons in a bottom row, counters stacked on the right.
    const pad = 8, gap = 8, bh = 44;
    const bw = Math.floor((W - pad * 2 - gap * 2) / 3);
    const rowW = bw * 3 + gap * 2;
    const rowX = (W - rowW) / 2;
    const rowY = H - pad - bh;
    const side = Math.min(290, W - 144, rowY - 18);
    const bx = 14, by = 10;
    const rx = bx + side + 14;
    const rw = W - rx - pad;
    const trayH = 56, edgeH = 88, midGap = 12;
    const trayY = rowY - 10 - trayH;
    const edgeY = trayY - midGap - edgeH;
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: rowX, y: rowY, width: bw, height: bh },
      reset: { x: rowX + bw + gap, y: rowY, width: bw, height: bh },
      hint: { x: rowX + 2 * (bw + gap), y: rowY, width: bw, height: bh },
    };
    return {
      width: W, height: H, wide: true,
      board: { x: bx, y: by, width: side, height: side },
      tray: { x: rx, y: trayY, width: rw, height: trayH },
      edge: { x: rx, y: edgeY, width: rw, height: edgeH },
      buttons,
    };
  }
  const side = W >= 680 ? 304 : W >= 644 ? 332 : W >= 638 ? 323 : 320;
  const bx = W >= 680 ? 232 : W >= 644 ? 186 : W >= 638 ? 225 : W >= 540 ? 136 : 104;
  const by = (H - side) / 2;
  const lx = 12, lw = Math.min(148, Math.max(92, bx - 22)), ly = 210, lh = 88;
  const margin = W >= 680 ? 12 : W >= 644 ? 16 : W >= 638 ? 5 : 8;
  const rx = bx + side + margin, rw = Math.max(W >= 638 && W < 644 ? 80 : 88, W - rx - margin);
  const trayH = 56, bh = 52, gap = 10, midGap = 12;
  // Keep right tray clear below the top-right help button while leaving room for all three buttons.
  const maxTrayY = H - 12 - (3 * bh + 2 * gap) - midGap - trayH;
  const trayY = Math.min(maxTrayY, Math.max(72, shape.over.right + 10));
  const ry = trayY + trayH + midGap;
  const buttons: Record<ButtonId, Rect> = {
    undo: { x: rx, y: ry, width: rw, height: bh },
    reset: { x: rx, y: ry + bh + gap, width: rw, height: bh },
    hint: { x: rx, y: ry + 2 * (bh + gap), width: rw, height: bh },
  };
  return {
    width: W, height: H, wide: true, board: { x: bx, y: by, width: side, height: side },
    tray: { x: rx, y: trayY, width: rw, height: trayH },
    edge: { x: lx, y: ly, width: lw, height: lh }, buttons,
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });
export const cellRect = (board: Rect, size: number, cell: number): Rect => {
  const u = board.width / size;
  return { x: board.x + (cell % size) * u, y: board.y + Math.floor(cell / size) * u, width: u, height: u };
};
export const cellAt = (board: Rect, size: number, x: number, y: number): number => {
  if (!inside(board, x, y)) return -1;
  const c = Math.min(size - 1, Math.floor(((x - board.x) / board.width) * size));
  const r = Math.min(size - 1, Math.floor(((y - board.y) / board.height) * size));
  return r * size + c;
};
