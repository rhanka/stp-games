import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 360, height: 500 };
export const WIDE = { height: 360 };
export const BUTTON_IDS = ['undo', 'erase', 'check', 'hint'] as const;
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
  const side = 340;
  if (!shape.wide) {
    const bx = (shape.width - side) / 2;
    const bw = 79;
    const gap = 8;
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: bx, y: 424, width: bw, height: 64 },
      erase: { x: bx + bw + gap, y: 424, width: bw, height: 64 },
      check: { x: bx + 2 * (bw + gap), y: 424, width: bw, height: 64 },
      hint: { x: bx + 3 * (bw + gap), y: 424, width: bw, height: 64 },
    };
    return { width: shape.width, height: shape.height, wide: false, board: { x: bx, y: 72, width: side, height: side },
      edge: { x: bx, y: 8, width: side, height: 54 }, buttons };
  }
  const bx = (shape.width - side) / 2;
  const by = (shape.height - side) / 2;
  const lx = 8;
  const lw = Math.min(180, Math.max(88, bx - 16));
  const ly = Math.max(10, Math.min(shape.over.left + 8, 120));
  const rx = bx + side + 8;
  const rw = Math.min(180, Math.max(88, shape.width - rx - 8));
  const ry = Math.max(10, Math.min(shape.over.right + 8, 96));
  const bh = Math.min(56, (shape.height - ry - 28) / 4);
  const gap = 6;
  const buttons: Record<ButtonId, Rect> = {
    undo: { x: rx, y: ry, width: rw, height: bh },
    erase: { x: rx, y: ry + bh + gap, width: rw, height: bh },
    check: { x: rx, y: ry + 2 * (bh + gap), width: rw, height: bh },
    hint: { x: rx, y: ry + 3 * (bh + gap), width: rw, height: bh },
  };
  return { width: shape.width, height: shape.height, wide: true, board: { x: bx, y: by, width: side, height: side },
    edge: { x: lx, y: ly, width: lw, height: Math.min(190, shape.height - ly - 10) }, buttons };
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
