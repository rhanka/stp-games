import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 336, height: 494 };
export const WIDE = { height: 360 };
export const BUTTON_IDS = ['hint'] as const;
export type ButtonId = (typeof BUTTON_IDS)[number];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly tray: Rect;
  readonly velvet: Rect;
  readonly nests: readonly [Rect, Rect, Rect];
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

const GRID_9 = { cols: 3, rows: 3 } as const;
const GRID_12_WIDE = { cols: 4, rows: 3 } as const;
const GRID_12_TALL = { cols: 3, rows: 4 } as const;

export const gridDims = (wide: boolean, traySize: 9 | 12): { readonly cols: number; readonly rows: number } =>
  traySize === 9 ? GRID_9 : wide ? GRID_12_WIDE : GRID_12_TALL;

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    // 316 / 336 = 94.05% of the upright width, frame 10 px each side -> 296 x 360 velvet.
    const tray: Rect = { x: 10, y: 8, width: 316, height: 380 };
    const velvet: Rect = { x: 20, y: 18, width: 296, height: 360 };
    const nestSize = 64, nestGap = 6, nestY = 408;
    const nests: [Rect, Rect, Rect] = [
      { x: 10, y: nestY, width: nestSize, height: nestSize },
      { x: 10 + nestSize + nestGap, y: nestY, width: nestSize, height: nestSize },
      { x: 10 + 2 * (nestSize + nestGap), y: nestY, width: nestSize, height: nestSize },
    ];
    return {
      width: shape.width, height: shape.height, wide: false, tray, velvet, nests,
      buttons: { hint: { x: 224, y: 414, width: 102, height: 52 } },
    };
  }
  const { width: W, height: H, over } = shape;
  const pad = 8, frame = 8;
  const rw = W >= 680 ? 104 : W >= 620 ? 88 : W >= 540 ? 88 : 84;
  const bx = W >= 680 ? 232 : W >= 620 ? 225 : W >= 540 ? Math.max(185, Math.ceil(W * 0.31)) : 78;
  const rx = W - rw - 6;
  const tw = Math.max(240, rx - bx - 8);
  const th = H - 24;
  const ty = 12;
  const tray: Rect = { x: bx, y: ty, width: tw, height: th };
  const velvet: Rect = { x: bx + frame, y: ty + frame, width: tw - frame * 2, height: th - frame * 2 };
  const ly = Math.min(Math.max(over.left + 8, 190), H - 166);
  const nestGap = 5;
  const nestSize = Math.min(52, Math.max(48, Math.floor((H - ly - pad - nestGap * 2) / 3)));
  const nx = Math.max(8, bx - nestSize - 12);
  const nests: [Rect, Rect, Rect] = [
    { x: nx, y: ly, width: nestSize, height: nestSize },
    { x: nx, y: ly + nestSize + nestGap, width: nestSize, height: nestSize },
    { x: nx, y: ly + 2 * (nestSize + nestGap), width: nestSize, height: nestSize },
  ];
  const bh = 52;
  const ry = Math.min(Math.max(over.right + 12, 128), H - bh - 12);
  return {
    width: W, height: H, wide: true, tray, velvet, nests,
    buttons: { hint: { x: rx, y: ry, width: rw, height: bh } },
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });

export interface MutableRect { x: number; y: number; width: number; height: number }

export function slotRectInto(layout: Layout, traySize: 9 | 12, slot: number, out: MutableRect): MutableRect {
  const { cols, rows } = gridDims(layout.wide, traySize);
  const w = layout.velvet.width / cols;
  const h = layout.velvet.height / rows;
  out.x = layout.velvet.x + (slot % cols) * w;
  out.y = layout.velvet.y + Math.floor(slot / cols) * h;
  out.width = w;
  out.height = h;
  return out;
}

export function slotRect(layout: Layout, traySize: 9 | 12, slot: number): Rect {
  return slotRectInto(layout, traySize, slot, { x: 0, y: 0, width: 0, height: 0 });
}

export function slotAt(layout: Layout, traySize: 9 | 12, x: number, y: number): number {
  if (!inside(layout.velvet, x, y)) return -1;
  const { cols, rows } = gridDims(layout.wide, traySize);
  const c = Math.min(cols - 1, Math.floor(((x - layout.velvet.x) / layout.velvet.width) * cols));
  const r = Math.min(rows - 1, Math.floor(((y - layout.velvet.y) / layout.velvet.height) * rows));
  return r * cols + c;
}

export function nestAt(layout: Layout, x: number, y: number): number {
  for (let i = 0; i < 3; i++) if (inside(layout.nests[i], x, y)) return i;
  return -1;
}
