import type { GameShape, Rect } from '../../core/contract';
import { OPS, type Op } from './rules';

export const VIEW = { width: 360, height: 520 };
export const WIDE = { height: 360 };
export const ACTION_IDS = ['undo', 'hint', 'validate'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly slate: Rect;
  readonly expr: Rect;
  readonly counter: Rect;
  readonly stones: readonly Rect[];
  readonly ops: Readonly<Record<Op, Rect>>;
  readonly actions: Readonly<Record<ActionId, Rect>>;
  readonly card: Rect;
  readonly nextBtn: Rect;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

const grid = (c: Rect, cols: number, rows: number, gx: number, gy: number): Rect[] => {
  const sw = (c.width - gx * (cols - 1)) / cols;
  const sh = (c.height - gy * (rows - 1)) / rows;
  return Array.from({ length: cols * rows }, (_, i) => ({
    x: c.x + (i % cols) * (sw + gx),
    y: c.y + Math.floor(i / cols) * (sh + gy),
    width: sw,
    height: sh,
  }));
};

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    const slate: Rect = { x: 12, y: 8, width: 336, height: 84 };
    const expr: Rect = { x: 12, y: 98, width: 336, height: 84 };
    const counter: Rect = { x: 12, y: 192, width: 336, height: 162 };
    const stones = grid(counter, 3, 2, 12, 14);
    const opsRow = grid({ x: 12, y: 366, width: 336, height: 64 }, 4, 1, 8, 0);
    const actRow = grid({ x: 12, y: 442, width: 336, height: 64 }, 3, 1, 9, 0);
    const ops = { add: opsRow[0], sub: opsRow[1], mul: opsRow[2], div: opsRow[3] };
    const actions = { undo: actRow[0], hint: actRow[1], validate: actRow[2] };
    const card: Rect = { x: 16, y: 88, width: 328, height: 342 };
    const nextBtn: Rect = { x: 12, y: 442, width: 336, height: 64 };
    return { width: shape.width, height: shape.height, wide: false, slate, expr, counter, stones, ops, actions, card, nextBtn };
  }
  // Keep the counter and history panel clear of the page status on flat phones (225 CSS px on 740, 200 on 568, below y = 185).
  const phoneWide = shape.width >= 630;
  const cx = phoneWide
    ? (shape.width >= 720 ? 242 : shape.width >= 655 ? 244 : 226)
    : Math.max(92, (shape.width - Math.min(375, Math.max(296, shape.width - 208))) / 2);
  const cw = phoneWide
    ? (shape.width >= 720 ? Math.min(404, shape.width - cx - 128) : shape.width - cx - 103)
    : Math.min(375, Math.max(296, shape.width - 208));
  const slate: Rect = { x: cx, y: 8, width: cw, height: 72 };
  const counter: Rect = { x: cx, y: 88, width: cw, height: 184 };
  const stones = grid(counter, 3, 2, cw < 330 ? 8 : 10, 12);
  const opsRow = grid({ x: cx, y: 280, width: cw, height: 64 }, 4, 1, 8, 0);
  const ops = { add: opsRow[0], sub: opsRow[1], mul: opsRow[2], div: opsRow[3] };
  const lx = 8;
  const lw = Math.max(76, cx - 16);
  const ly = phoneWide
    ? Math.max(shape.over.left + 8, shape.width >= 720 ? 199 : 226)
    : Math.max(10, Math.min(shape.over.left + 8, 96));
  const expr: Rect = { x: lx, y: ly, width: lw, height: Math.max(116, shape.height - ly - 10) };
  const rx = cx + cw + 6;
  const rw = Math.max(76, shape.width - rx - 6);
  const gap = 10;
  const ry = Math.min(Math.max(10, shape.over.right + 8), 140);
  const ah = Math.min(72, Math.max(54, (shape.height - ry - 16 - gap * 2) / 3));
  const actions: Record<ActionId, Rect> = {
    undo: { x: rx, y: ry, width: rw, height: ah },
    hint: { x: rx, y: ry + ah + gap, width: rw, height: ah },
    validate: { x: rx, y: ry + 2 * (ah + gap), width: rw, height: ah },
  };
  const card: Rect = { x: cx, y: 18, width: cw, height: 248 };
  const nextBtn: Rect = { x: cx + 16, y: 280, width: cw - 32, height: 64 };
  return { width: shape.width, height: shape.height, wide: true, slate, expr, counter, stones, ops, actions, card, nextBtn };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });
export const opAt = (l: Layout, x: number, y: number): Op | null => OPS.find((k) => inside(l.ops[k], x, y)) ?? null;
export const actionAt = (l: Layout, x: number, y: number): ActionId | null => ACTION_IDS.find((k) => inside(l.actions[k], x, y)) ?? null;
export const stoneAt = (l: Layout, count: number, x: number, y: number): number => {
  for (let i = 0; i < count; i++) if (inside(l.stones[i], x, y)) return i;
  return -1;
};
