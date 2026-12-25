/**
 * Shared geometry for Cinq fois cinq in upright (360 x 486) and wide stages.
 * Upright guarantees cards >= 52 CSS px wide and grid + brass plates >= 94% width.
 * Wide stages let the 5 x 5 grid take the full height with pack, hand and preview at the side.
 */
import type { GameShape, Rect } from '../../core/contract';
import { colOf, GRID, rowOf } from './rules';

export const VIEW = { width: 360, height: 486 };
export const WIDE = { height: 436, paper: 162 };

export type ButtonId = 'undo' | 'hint';

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly cardW: number;
  readonly cardH: number;
  readonly gapX: number;
  readonly gapY: number;
  readonly plateW: number;
  readonly plateH: number;
  readonly plateGap: number;
  readonly gridX: number;
  readonly gridY: number;
  readonly gridW: number;
  readonly gridH: number;
  readonly pack: Rect;
  readonly hand: Rect;
  readonly previews: readonly Rect[];
  readonly scoreBox: Rect;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
  readonly squares: readonly Rect[];
  readonly rowPlates: readonly Rect[];
  readonly colPlates: readonly Rect[];
  readonly tableBox: Rect;
}

/** Hit slop around squares on touch/mouse. */
const HIT_SLOP = 4;

/** CSS pixel safe zones on flat phones so the page status and view button never overlap the board. */
const FLAT_LEFT_CSS = 225;
const FLAT_LEFT_SMALL_CSS = 200;

export function layoutOf(
  shape: Pick<GameShape, 'width' | 'height' | 'wide'> & Partial<Pick<GameShape, 'over'>>,
  pixels = 1,
): Layout {
  const { width, height, wide } = shape;
  const tallBtn = Math.max(48, 44 / pixels);

  if (!wide) {
    // Upright 360 x 486: cards are 56 x 59 (>= 52 CSS px even at 336/360), grid + plates span 352 / 360 = 97.8%.
    const cardW = 56;
    const cardH = 59;
    const gapX = 2;
    const gapY = 3;
    const plateGap = 2;
    const plateW = 62;
    const plateH = 34;
    const gridW = GRID * cardW + (GRID - 1) * gapX + plateGap + plateW;
    const gridH = GRID * cardH + (GRID - 1) * gapY + plateGap + plateH;
    const gridX = Math.round((width - gridW) / 2);
    const gridY = 86;

    const btnY = Math.min(435, height - tallBtn);
    const btnW = Math.floor((width - 14) / 2);
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: 4, y: btnY, width: btnW, height: tallBtn },
      hint: { x: 4 + btnW + 6, y: btnY, width: btnW, height: tallBtn },
    };

    const pack: Rect = { x: 8, y: 12, width: 46, height: 64 };
    const hand: Rect = { x: 64, y: 5, width: 54, height: 74 };
    const previews: Rect[] = [
      { x: 132, y: 13, width: 44, height: 62 },
      { x: 180, y: 13, width: 44, height: 62 },
      { x: 228, y: 13, width: 44, height: 62 },
    ];
    const scoreBox: Rect = { x: 278, y: 18, width: 76, height: 52 };

    return finishLayout({
      width, height, wide: false, cardW, cardH, gapX, gapY, plateW, plateH, plateGap,
      gridX, gridY, gridW, gridH, pack, hand, previews, scoreBox, buttons,
      tableBox: { x: 2, y: 2, width: width - 4, height: btnY - 4 },
    });
  }

  // Wide stage: grid takes the full height; pack, hand and preview live at the right side.
  const isFlatPhone = pixels < 1.1;
  const safeLeftCss = width * pixels < 640 ? FLAT_LEFT_SMALL_CSS : FLAT_LEFT_CSS;
  const safeLeft = isFlatPhone ? safeLeftCss / pixels : 104;
  const sideMin = isFlatPhone ? 156 : 148;
  const availW = Math.max(260, width - safeLeft - sideMin - 24);
  const availH = Math.max(320, height - 18);

  const gapX = isFlatPhone ? 3 : 5;
  const gapY = isFlatPhone ? 4 : 5;
  const plateGap = 4;
  const plateH = 40;
  const cardH = Math.min(72, Math.floor((availH - (GRID - 1) * gapY - plateGap - plateH) / GRID));
  const plateW = Math.min(72, Math.max(54, Math.floor(availW * 0.19)));
  const cardW = Math.min(60, Math.max(46, Math.floor((availW - (GRID - 1) * gapX - plateGap - plateW) / GRID)));

  const gridW = GRID * cardW + (GRID - 1) * gapX + plateGap + plateW;
  const gridH = GRID * cardH + (GRID - 1) * gapY + plateGap + plateH;
  const gridX = Math.round(safeLeft + Math.max(4, (width - safeLeft - sideMin - 18 - gridW) / 2));
  const gridY = Math.round((height - gridH) / 2);

  const sideX = gridX + gridW + 14;
  const sideW = Math.max(120, width - sideX - 8);
  const topOffset = isFlatPhone && shape.over?.right
    ? Math.max(12, Math.min(110, shape.over.right + 8 / pixels))
    : 18;

  const handW = Math.min(72, Math.max(54, Math.round(sideW * 0.52)));
  const handH = Math.round((handW * 70) / 48);
  const packW = Math.min(54, Math.max(42, Math.round(sideW * 0.36)));
  const packH = Math.round((packW * 70) / 48);

  const scoreBox: Rect = {
    x: sideX,
    y: topOffset,
    width: Math.min(sideW, 180),
    height: Math.max(48, Math.round(40 / Math.min(1, pixels))),
  };
  const handY = scoreBox.y + scoreBox.height + 12;
  const pack: Rect = { x: sideX, y: handY + Math.round((handH - packH) / 2), width: packW, height: packH };
  const hand: Rect = { x: sideX + packW + 10, y: handY, width: handW, height: handH };

  const prevW = Math.min(46, Math.max(36, Math.floor((Math.min(sideW, 176) - 8) / 3)));
  const prevH = Math.round((prevW * 70) / 48);
  const prevY = hand.y + hand.height + 14;
  const previews: Rect[] = [0, 1, 2].map((i) => ({
    x: sideX + i * (prevW + 4),
    y: prevY,
    width: prevW,
    height: prevH,
  }));

  // On flat phones keep buttons at the left under the status message (y >= 185 CSS px).
  let buttons: Record<ButtonId, Rect>;
  if (isFlatPhone) {
    const leftW = Math.min(156, Math.max(108, Math.floor(safeLeft - 14)));
    const b1Y = height - tallBtn - 8;
    const b2Y = b1Y - tallBtn - 8;
    buttons = {
      hint: { x: 8, y: b2Y, width: leftW, height: tallBtn },
      undo: { x: 8, y: b1Y, width: leftW, height: tallBtn },
    };
  } else {
    const btnW = Math.min(sideW, 168);
    const bY = Math.min(height - tallBtn - 10, Math.max(prevY + prevH + 14, height - 2 * tallBtn - 18));
    buttons = {
      undo: { x: sideX, y: bY, width: btnW, height: tallBtn },
      hint: { x: sideX, y: Math.min(height - tallBtn - 8, bY + tallBtn + 8), width: btnW, height: tallBtn },
    };
  }

  return finishLayout({
    width, height, wide: true, cardW, cardH, gapX, gapY, plateW, plateH, plateGap,
    gridX, gridY, gridW, gridH, pack, hand, previews, scoreBox, buttons,
    tableBox: {
      x: gridX - 10,
      y: Math.max(4, gridY - 10),
      width: width - gridX + 2,
      height: Math.min(height - 8, gridH + 20),
    },
  });
}

function finishLayout(base: Omit<Layout, 'squares' | 'rowPlates' | 'colPlates'>): Layout {
  const { cardW, cardH, gapX, gapY, plateW, plateH, plateGap, gridX, gridY } = base;
  const squares: Rect[] = [];
  for (let sq = 0; sq < GRID * GRID; sq++) {
    const r = rowOf(sq);
    const c = colOf(sq);
    squares.push({
      x: gridX + c * (cardW + gapX),
      y: gridY + r * (cardH + gapY),
      width: cardW,
      height: cardH,
    });
  }
  const plateX = gridX + GRID * cardW + (GRID - 1) * gapX + plateGap;
  const rowPlates: Rect[] = [];
  for (let r = 0; r < GRID; r++) {
    rowPlates.push({ x: plateX, y: gridY + r * (cardH + gapY), width: plateW, height: cardH });
  }
  const plateY = gridY + GRID * cardH + (GRID - 1) * gapY + plateGap;
  const colPlates: Rect[] = [];
  for (let c = 0; c < GRID; c++) {
    colPlates.push({ x: gridX + c * (cardW + gapX), y: plateY, width: cardW, height: plateH });
  }
  return { ...base, squares, rowPlates, colPlates };
}

export function hitRect(rect: Rect, x: number, y: number, slop = 0): boolean {
  return x >= rect.x - slop && x <= rect.x + rect.width + slop && y >= rect.y - slop && y <= rect.y + rect.height + slop;
}

export function squareAt(layout: Layout, x: number, y: number): number {
  for (let sq = 0; sq < layout.squares.length; sq++) {
    if (hitRect(layout.squares[sq], x, y, HIT_SLOP)) return sq;
  }
  return -1;
}

export function buttonAt(layout: Layout, x: number, y: number): ButtonId | null {
  if (hitRect(layout.buttons.undo, x, y, 2)) return 'undo';
  if (hitRect(layout.buttons.hint, x, y, 2)) return 'hint';
  return null;
}

/** Convex outline of the playable area (grid + brass plates) for `meta.wide`. */
export function fieldOf(layout: Layout): number[] {
  const { gridX, gridY, gridW, gridH } = layout;
  return [gridX, gridY, gridX + gridW, gridY, gridX + gridW, gridY + gridH, gridX, gridY + gridH];
}
