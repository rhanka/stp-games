import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 360, height: 480 };
export const WIDE = { height: 480 };
export type ButtonId = 'undo' | 'hint' | 'finish';

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly board: Rect;
  readonly goal: Rect;
  readonly buttons: Record<ButtonId, Rect>;
  /** True when buttons sit in the right column (wide layout). */
  readonly side: boolean;
  readonly btnFont: number;
  readonly goalFont: number;
}

export function layoutFor(shape: Pick<GameShape, 'width' | 'height' | 'wide'> & Partial<Pick<GameShape, 'over'>>, showFinish = false): Layout {
  const { width, height, wide } = shape;
  if (wide) {
    // Wide phones (568x320 -> 852x480, 740x360 -> 987x480) need 300 logical px on the left for the status banner.
    const isFlatWide = width >= 850;
    const traySide = isFlatWide
      ? Math.min(width >= 920 ? 448 : 432, height - 32)
      : Math.min(448, height - 32, width - 176);
    const bx = isFlatWide ? Math.max(300, (width - traySide) / 2) : (width - traySide) / 2;
    const by = (height - traySide) / 2;
    const leftSpace = bx;
    const rightSpace = width - (bx + traySide);
    const btnW = Math.max(76, Math.min(148, rightSpace - 12));
    const btnH = 72;
    const btnX = bx + traySide + (rightSpace - btnW) / 2;
    const goalW = isFlatWide ? Math.max(152, Math.min(220, leftSpace - 24)) : Math.max(76, Math.min(132, leftSpace - 24));
    const goalH = 104;
    const btnFont = isFlatWide ? 18 : Math.min(18, Math.max(14, Math.floor(btnW / 5.5)));
    const goalFont = isFlatWide ? 18 : Math.max(14, Math.min(18, Math.floor(goalW / 8)));
    return {
      width, height, wide, side: true, btnFont, goalFont,
      board: { x: bx, y: by, width: traySide, height: traySide },
      goal: { x: (leftSpace - goalW) / 2, y: height - 16 - goalH, width: goalW, height: goalH },
      buttons: {
        hint: { x: btnX, y: height - 16 - btnH, width: btnW, height: btnH },
        undo: { x: btnX, y: height - 30 - btnH * 2, width: btnW, height: btnH },
        finish: { x: btnX, y: height - 44 - btnH * 3, width: btnW, height: btnH },
      },
    };
  }
  const boardSide = 336;
  const count = showFinish ? 3 : 2;
  const gap = showFinish ? 10 : 12;
  const w = Math.floor((boardSide - gap * (count - 1)) / count);
  const y = 418;
  return {
    width, height, wide, side: false, btnFont: 14, goalFont: 14,
    board: { x: 12, y: 66, width: boardSide, height: boardSide },
    goal: { x: 12, y: 12, width: boardSide, height: 44 },
    buttons: {
      undo: { x: 12, y, width: w, height: 52 },
      hint: { x: 12 + w + gap, y, width: w, height: 52 },
      finish: { x: 12 + (w + gap) * 2, y, width: boardSide - (w + gap) * 2, height: 52 },
    },
  };
}

export const UPRIGHT = layoutFor({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } }, false);

export function inside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
}

export function buttonAt(layout: Layout, x: number, y: number, showFinish: boolean): ButtonId | null {
  if (inside(layout.buttons.undo, x, y)) return 'undo';
  if (inside(layout.buttons.hint, x, y)) return 'hint';
  if (showFinish && inside(layout.buttons.finish, x, y)) return 'finish';
  return null;
}
