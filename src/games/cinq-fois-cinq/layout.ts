/**
 * Shared geometry for Cinq fois cinq in upright (336 x 494) and wide stages.
 * Upright matches mahjong's 1:1 CSS box at 360 x 640 with cards >= 52 px and grid + plates > 94% width.
 * Wide stages let the 5 x 5 grid take the full height with pack/hand/previews left and total/buttons right.
 */
import type { GameShape, Rect } from '../../core/contract';
import { colOf, GRID, rowOf } from './rules';

export const VIEW = { width: 336, height: 494 };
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

/** Upper-right height reserved on flat phones for the page help, turn arrows and 2D/3D toggle (CSS px). */
const FLAT_RIGHT_TOP_CSS = 160;
/** Upper-left height reserved on flat phones for the page bar and status message (CSS px). */
const FLAT_LEFT_TOP_CSS = 180;

export function layoutOf(
  shape: Pick<GameShape, 'width' | 'height'> & Partial<Pick<GameShape, 'wide' | 'over'>>,
  pixels = 1,
): Layout {
  const { width, height, wide } = shape;
  const minBtnH = Math.max(44, 44 / pixels);

  if (!wide) {
    // Upright 336 x 494: cards are 52 x 60 (>= 52 CSS px at 360 x 640), grid + plates span 328 / 336 = 97.6%.
    const padX = 4;
    const btnGap = 6;
    const tallBtn = Math.max(46, minBtnH);
    const btnY = height - tallBtn - 4;
    const btnW = Math.floor((width - 2 * padX - btnGap) / 2);
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: padX, y: btnY, width: btnW, height: tallBtn },
      hint: { x: padX + btnW + btnGap, y: btnY, width: btnW, height: tallBtn },
    };

    const topY = 4;
    const handW = 64;
    const handH = 80;
    const packW = 42;
    const packH = 60;
    const prevW = 42;
    const prevH = 60;
    const prevGap = 3;
    const scoreW = 74;
    const scoreH = 56;
    const sideY = topY + Math.round((handH - packH) / 2);

    const pack: Rect = { x: padX, y: sideY, width: packW, height: packH };
    const hand: Rect = { x: pack.x + packW + 5, y: topY, width: handW, height: handH };
    const p0X = hand.x + handW + 5;
    const previews: Rect[] = [
      { x: p0X, y: sideY, width: prevW, height: prevH },
      { x: p0X + prevW + prevGap, y: sideY, width: prevW, height: prevH },
      { x: p0X + 2 * (prevW + prevGap), y: sideY, width: prevW, height: prevH },
    ];
    const scoreBox: Rect = {
      x: width - padX - scoreW,
      y: topY + Math.round((handH - scoreH) / 2),
      width: scoreW,
      height: scoreH,
    };

    const gapX = 3;
    const gapY = 2;
    const plateGap = 3;
    const plateW = 53;
    const plateH = 36;
    const cardW = Math.floor((width - 2 * padX - (GRID - 1) * gapX - plateGap - plateW) / GRID);
    const gridY = hand.y + hand.height + 6;
    const availGridH = btnY - 6 - gridY;
    const cardH = Math.min(68, Math.floor((availGridH - (GRID - 1) * gapY - plateGap - plateH) / GRID));
    const gridW = GRID * cardW + (GRID - 1) * gapX + plateGap + plateW;
    const gridH = GRID * cardH + (GRID - 1) * gapY + plateGap + plateH;
    const gridX = Math.round((width - gridW) / 2);

    return finishLayout({
      width, height, wide: false, cardW, cardH, gapX, gapY, plateW, plateH, plateGap,
      gridX, gridY, gridW, gridH, pack, hand, previews, scoreBox, buttons,
      tableBox: { x: 0, y: 0, width, height },
    });
  }

  // Wide stage: grid + plates take the full height (10 px top/bottom margin) in the centre.
  const isFlatPhone = height * pixels <= 430;
  const marginY = 10;
  const gridH = Math.max(240, height - 2 * marginY);
  const edgePad = 6;
  const colGap = isFlatPhone ? 10 : 12;

  const minSide = isFlatPhone
    ? Math.max(118, Math.round(112 / pixels))
    : Math.max(116, Math.round(112 / Math.max(1, pixels * 0.65)));
  const idealSide = Math.round(Math.min(180, Math.max(minSide, width * 0.21)));

  const gapX = isFlatPhone ? 2 : 4;
  const gapY = isFlatPhone ? 3 : 4;
  const plateGap = isFlatPhone ? 3 : 4;
  const plateH = Math.max(36, Math.round(gridH * 0.1));
  const cardH = Math.floor((gridH - (GRID - 1) * gapY - plateGap - plateH) / GRID);

  const maxGridW = Math.max(260, width - 2 * (edgePad + minSide + colGap));
  const maxGridWByHeight = Math.round(gridH * 0.96);
  const targetGridW = Math.min(
    maxGridW,
    Math.max(width - 2 * (edgePad + idealSide + colGap), maxGridWByHeight),
  );

  const plateW = Math.min(68, Math.max(48, Math.floor(targetGridW * 0.17)));
  const cardW = Math.min(66, Math.max(40, Math.floor((targetGridW - (GRID - 1) * gapX - plateGap - plateW) / GRID)));
  const actualGridW = GRID * cardW + (GRID - 1) * gapX + plateGap + plateW;
  const actualGridH = GRID * cardH + (GRID - 1) * gapY + plateGap + plateH;
  const gridX = Math.round((width - actualGridW) / 2);
  const gridY = Math.round((height - actualGridH) / 2);

  // Left column: pack and hand on top, up to 3 preview cards below, never touching the grid.
  const leftMaxW = Math.max(96, gridX - colGap - edgePad);
  const leftW = Math.min(200, leftMaxW);
  const leftX = Math.max(edgePad, gridX - colGap - leftW);
  const topCardGap = 6;
  const handW = Math.min(72, Math.max(48, Math.round((leftW - topCardGap) * 0.56)));
  const packW = Math.min(56, Math.max(38, leftW - topCardGap - handW));
  const handH = Math.min(isFlatPhone ? 84 : 102, Math.round((handW * 70) / 48));
  const packH = Math.min(handH - 6, Math.round((packW * 70) / 48));
  const prevGap = 3;
  const prevW = Math.min(48, Math.max(30, Math.floor((leftW - 2 * prevGap) / 3)));
  const prevH = Math.min(isFlatPhone ? 58 : 68, Math.round((prevW * 70) / 48));
  const prevRowGap = isFlatPhone ? 10 : 14;
  const leftBlockH = handH + prevRowGap + prevH;

  const leftSafeTop = isFlatPhone
    ? Math.max(10, Math.round(FLAT_LEFT_TOP_CSS / pixels))
    : Math.max(12, Math.round(shape.over?.left ?? 0));
  const leftStartY = isFlatPhone
    ? Math.min(height - marginY - leftBlockH, leftSafeTop)
    : Math.min(height - marginY - leftBlockH, Math.max(leftSafeTop, Math.round((height - leftBlockH) / 2)));

  const pack: Rect = {
    x: leftX,
    y: leftStartY + Math.round((handH - packH) / 2),
    width: packW,
    height: packH,
  };
  const hand: Rect = {
    x: leftX + packW + topCardGap,
    y: leftStartY,
    width: handW,
    height: handH,
  };
  const prevY = leftStartY + handH + prevRowGap;
  const previews: Rect[] = [0, 1, 2].map((i) => ({
    x: leftX + i * (prevW + prevGap),
    y: prevY,
    width: prevW,
    height: prevH,
  }));

  // Right column: ivory total plaque and two buttons below the upper-right page buttons.
  const rightX = gridX + actualGridW + colGap;
  const rightMaxW = Math.max(96, width - edgePad - rightX);
  const rightW = Math.min(200, rightMaxW);
  const rightSafeTop = isFlatPhone
    ? Math.max(shape.over?.right ?? 0, Math.round(FLAT_RIGHT_TOP_CSS / pixels))
    : Math.max(12, Math.round(shape.over?.right ?? 0));

  const btnGap = isFlatPhone ? 6 : 10;
  const btnH = Math.max(48, minBtnH);
  const scoreH = isFlatPhone ? Math.max(42, Math.round(40 / pixels)) : 56;
  const totalRightH = scoreH + btnGap + btnH + btnGap + btnH;
  const rightStartY = isFlatPhone
    ? Math.min(height - 6 - totalRightH, Math.max(rightSafeTop, height - 8 - totalRightH))
    : Math.max(rightSafeTop, Math.round((height - totalRightH) / 2));

  let scoreY = rightStartY;
  let undoY = scoreY + scoreH + btnGap;
  let hintY = undoY + btnH + btnGap;
  if (hintY + btnH > height - 4) {
    const shift = hintY + btnH - (height - 4);
    scoreY = Math.max(4, scoreY - shift);
    undoY = Math.max(scoreY + scoreH + 4, undoY - shift);
    hintY = undoY + btnH + 4;
  }

  const scoreBox: Rect = { x: rightX, y: scoreY, width: rightW, height: scoreH };
  const buttons: Record<ButtonId, Rect> = {
    undo: { x: rightX, y: undoY, width: rightW, height: btnH },
    hint: { x: rightX, y: hintY, width: rightW, height: btnH },
  };

  return finishLayout({
    width, height, wide: true, cardW, cardH, gapX, gapY, plateW, plateH, plateGap,
    gridX, gridY, gridW: actualGridW, gridH: actualGridH, pack, hand, previews, scoreBox, buttons,
    tableBox: {
      x: gridX - 6,
      y: Math.max(2, gridY - 6),
      width: actualGridW + 12,
      height: Math.min(height - 4, actualGridH + 12),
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
    if (hitRect(layout.squares[sq], x, y, 0)) return sq;
  }
  let best = -1;
  let bestDist = Infinity;
  for (let sq = 0; sq < layout.squares.length; sq++) {
    const r = layout.squares[sq];
    if (!hitRect(r, x, y, HIT_SLOP)) continue;
    const dx = Math.max(r.x - x, 0, x - (r.x + r.width));
    const dy = Math.max(r.y - y, 0, y - (r.y + r.height));
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = sq;
    }
  }
  return best;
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
