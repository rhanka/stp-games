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
}

export function layoutFor(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>, showFinish = false): Layout {
  const { width, height, wide } = shape;
  if (wide) {
    const side = Math.min(448, height - 32, width - 176);
    const bx = (width - side) / 2;
    const by = (height - side) / 2;
    const margin = bx;
    const btnW = Math.max(76, Math.min(132, margin - 24));
    const btnH = 68;
    const btnX = bx + side + (margin - btnW) / 2;
    const goalW = btnW;
    const goalH = 88;
    return {
      width, height, wide, side: true,
      board: { x: bx, y: by, width: side, height: side },
      goal: { x: (margin - goalW) / 2, y: height - 16 - goalH, width: goalW, height: goalH },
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
    width, height, wide, side: false,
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
