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
  readonly edge: Rect;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    const side = 344, bx = 8, by = 124;
    const bw = 108, gap = 10;
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: bx, y: 502, width: bw, height: 48 },
      reset: { x: bx + bw + gap, y: 502, width: bw, height: 48 },
      hint: { x: bx + 2 * (bw + gap), y: 502, width: bw, height: 48 },
    };
    return { width: shape.width, height: shape.height, wide: false,
      board: { x: bx, y: by, width: side, height: side },
      edge: { x: bx, y: 472, width: side, height: 26 }, buttons };
  }
  const { width: W, height: H } = shape;
  const side = W >= 680 ? 340 : W >= 620 ? 324 : W >= 540 ? 340 : 316;
  const bx = W >= 680 ? 228 : W >= 620 ? 226 : W >= 540 ? 118 : 82;
  const by = (H - side) / 2;
  const lx = 8, lw = Math.max(66, bx - 16), ly = 212;
  const rx = bx + side + 6, rw = Math.max(68, W - rx - 8);
  const bh = 52, gap = 10, ry = 102;
  const buttons: Record<ButtonId, Rect> = {
    undo: { x: rx, y: ry, width: rw, height: bh },
    reset: { x: rx, y: ry + bh + gap, width: rw, height: bh },
    hint: { x: rx, y: ry + 2 * (bh + gap), width: rw, height: bh },
  };
  return { width: W, height: H, wide: true, board: { x: bx, y: by, width: side, height: side },
    edge: { x: lx, y: ly, width: lw, height: H - ly - 14 }, buttons };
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
