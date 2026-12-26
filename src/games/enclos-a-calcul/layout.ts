import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 360, height: 580 };
export const WIDE = { height: 360 };
export const TOOL_IDS = ['notes', 'erase', 'undo', 'hint', 'reset'] as const;
export type ToolId = (typeof TOOL_IDS)[number];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly board: Rect;
  readonly tray: Rect | null;
  readonly digits: (size: number) => readonly Rect[];
  readonly tools: Readonly<Record<ToolId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

const cacheRects = (make: (size: number) => readonly Rect[]) => {
  const saved: (readonly Rect[])[] = [];
  return (size: number): readonly Rect[] => (saved[size] ??= make(size));
};

function rowBoxes(x: number, y: number, w: number, h: number, gap: number, count: number): Rect[] {
  const bw = (w - (count - 1) * gap) / count;
  return Array.from({ length: count }, (_, i) => ({ x: x + i * (bw + gap), y, width: bw, height: h }));
}

function weightedRow(x: number, y: number, h: number, gap: number, widths: readonly number[]): Rect[] {
  let cur = x;
  return widths.map((bw) => {
    const r = { x: cur, y, width: bw, height: h };
    cur += bw + gap;
    return r;
  });
}

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    // Board: 340 x 340 (94.4 % of 360 width), starting cleanly under status toast (y = 124).
    const side = 340;
    const bx = 10;
    const by = 124;
    const rowX = 8;
    const rowW = 344;
    // Row 1 (y = 472..520): digits 1..N (>= 50.4 x 44.8 CSS px at 360x640).
    const digits = cacheRects((size) => rowBoxes(rowX, 472, rowW, 48, 4, size));
    // Row 2 (y = 526..574): Notes, Effacer, Annuler, Indice, Vider (sum = 328 + 16 = 344).
    const [notes, erase, undo, hint, reset] = weightedRow(rowX, 526, 48, 4, [58, 66, 94, 60, 50]);
    return {
      width: shape.width,
      height: shape.height,
      wide: false,
      board: { x: bx, y: by, width: side, height: side },
      tray: null,
      digits,
      tools: { notes, erase, undo, hint, reset },
    };
  }
  const { width: W, height: H } = shape;
  if (W >= 680) {
    // Wide flat phone (740x360) and ultra-wide (1024x360, 1280x360).
    // Clear the 225 CSS px top-left message pill including the oak table frame overhang.
    const side = W >= 1024 ? 340 : W >= 720 ? 316 : 304;
    const bx = W >= 1024 ? 304 : W >= 720 ? Math.max(266, Math.min(278, shape.over.left + 28)) : 260;
    const by = (H - side) / 2;
    const lx = 10;
    const lw = 226;
    const bh = 48;
    const gap = 5;
    const y0 = H - 6 - (3 * bh + 2 * gap); // 200 >= 185 CSS px
    const digits = cacheRects((size) => {
      if (size <= 4) return rowBoxes(lx, y0 + bh + gap, lw, bh, 4, size);
      const topCount = 3;
      const botCount = size - topCount;
      return [
        ...rowBoxes(lx, y0, lw, bh, 4, topCount),
        ...rowBoxes(lx, y0 + bh + gap, lw, bh, 4, botCount),
      ];
    });
    const [notes, erase] = rowBoxes(lx, y0 + 2 * (bh + gap), lw, bh, 6, 2);
    const rx = Math.min(bx + side + 28, W - 106);
    const rw = Math.max(96, W - rx - 10);
    const [undo, hint, reset] = [0, 1, 2].map((i) => ({
      x: rx, y: y0 + i * (bh + gap), width: rw, height: bh,
    }));
    const trayH = 74;
    const trayY = Math.min(y0 - trayH - 8, Math.max(76, shape.over.right + 10));
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: side, height: side },
      tray: trayY >= 12 ? { x: rx, y: trayY, width: rw, height: trayH } : null,
      digits,
      tools: { notes, erase, undo, hint, reset },
    };
  }
  if (W >= 600) {
    // 568x320 (W=639, px=0.889) and 1280x720 (W=649.7, px=1.933): keep 44 CSS px buttons at y >= 185 CSS px.
    const side = W >= 642 ? 340 : 320;
    const bx = W - side - 8;
    const by = (H - side) / 2;
    const lx = 8;
    const lw = Math.max(220, bx - lx - 10);
    const bh = 49.6;
    const gap = 1.2;
    const y0 = H - 1 - (3 * bh + 2 * gap); // 207.8 (~184.7 -> rounded 185 CSS px)
    const digits = cacheRects((size) => {
      if (size <= 4) return rowBoxes(lx, y0, lw, bh, 4, size);
      const r1 = rowBoxes(lx, y0, lw, bh, 4, 4);
      const extra = size - 4;
      const r2 = rowBoxes(lx, y0 + bh + gap, lw, bh, 4, 4).slice(0, extra);
      return [...r1, ...r2];
    });
    const toolsRow2 = (size: number) => rowBoxes(lx, y0 + bh + gap, lw, bh, 4, size <= 4 ? 2 : 4);
    const [notes, erase] = rowBoxes(lx, y0 + bh + gap, lw, bh, 4, 4).slice(2, 4);
    void toolsRow2;
    const bw3Wide = (lw - 8) / 3;
    const extraWide = Math.min(24, Math.max(0, lw - 140) * 0.45);
    const [undo, hint, reset] = weightedRow(lx, y0 + 2 * (bh + gap), bh, 4, [
      bw3Wide + extraWide,
      bw3Wide - extraWide / 2,
      bw3Wide - extraWide / 2,
    ]);
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: side, height: side },
      tray: null,
      digits,
      tools: { notes, erase, undo, hint, reset },
    };
  }
  // 1280x800 (W=582.7), 1024x768 (W=483.9), 480x360, 432x360.
  const margin = 8;
  const side = W >= 540 ? 340 : W >= 472 ? 304 : 264;
  const bx = W - side - margin;
  const by = (H - side) / 2;
  const lx = margin;
  const lw = Math.max(142, bx - margin * 2);
  const bh = 46;
  const gap = 4;
  const y0 = H - 8 - (4 * bh + 3 * gap); // 156
  const digits = cacheRects((size) => {
    if (size <= 4) return rowBoxes(lx, y0 + bh + gap, lw, bh, 4, size);
    const r1 = rowBoxes(lx, y0, lw, bh, 4, 3);
    const r2 = rowBoxes(lx, y0 + bh + gap, lw, bh, 4, size - 3);
    return [...r1, ...r2];
  });
  const [notes, erase] = rowBoxes(lx, y0 + 2 * (bh + gap), lw, bh, 4, 2);
  const bw3 = (lw - 6) / 3;
  const extra = Math.min(24, Math.max(0, lw - 140) * 0.45);
  const [undo, hint, reset] = weightedRow(lx, y0 + 3 * (bh + gap), bh, 3, [
    bw3 + extra,
    bw3 - extra / 2,
    bw3 - extra / 2,
  ]);
  const trayH = 56;
  const trayY = y0 - trayH - 8;
  return {
    width: W,
    height: H,
    wide: true,
    board: { x: bx, y: by, width: side, height: side },
    tray: trayY >= 78 ? { x: lx, y: trayY, width: lw, height: trayH } : null,
    digits,
    tools: { notes, erase, undo, hint, reset },
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });

export function cellRect(board: Rect, size: number, cell: number): Rect {
  const u = board.width / size;
  return {
    x: board.x + (cell % size) * u,
    y: board.y + ((cell / size) | 0) * u,
    width: u,
    height: u,
  };
}

export function cellAt(board: Rect, size: number, x: number, y: number): number {
  const u = board.width / size;
  const col = Math.floor((x - board.x) / u);
  const row = Math.floor((y - board.y) / u);
  if (col < 0 || col >= size || row < 0 || row >= size) return -1;
  return row * size + col;
}
