import type { GameShape, Rect } from '../../core/contract';
import { CELL_COUNT, GRID } from './rules';

export const VIEW = { width: 336, height: 286 } as const;
export const WIDE_HEIGHT = 480;
export const MIN_HIT = 44;

export type ControlId = 'flint' | 'chalk' | 'hint' | 'undo';
export const CONTROL_IDS: readonly ControlId[] = ['flint', 'chalk', 'hint', 'undo'];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly flatPhone: boolean;
  readonly compactWide: boolean;
  readonly cssScale: number;
  readonly boardRect: Rect;
  readonly gridRect: Rect;
  readonly daisPad: number;
  readonly cellSize: number;
  readonly cellRects: readonly Rect[];
  readonly buttons: Readonly<Record<ControlId, Rect>>;
  readonly badgeRect: Rect | null;
  readonly field: readonly number[];
}

function inside(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

function centerDistSq(rect: Rect, x: number, y: number): number {
  const dx = x - (rect.x + rect.width / 2);
  const dy = y - (rect.y + rect.height / 2);
  return dx * dx + dy * dy;
}

function makeCells(gridRect: Rect, cellSize: number): Rect[] {
  const cells: Rect[] = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      cells.push({
        x: gridRect.x + x * cellSize,
        y: gridRect.y + y * cellSize,
        width: cellSize,
        height: cellSize,
      });
    }
  }
  return cells;
}

function makeField(r: Rect): readonly number[] {
  return [r.x, r.y, r.x + r.width, r.y, r.x + r.width, r.y + r.height, r.x, r.y + r.height];
}

function scaleRect(r: Rect, inv: number): Rect {
  return {
    x: r.x * inv,
    y: r.y * inv,
    width: r.width * inv,
    height: r.height * inv,
  };
}

interface SolvedLayout {
  readonly flatPhone: boolean;
  readonly compactWide: boolean;
  readonly boardRect: Rect;
  readonly daisPad: number;
  readonly cellSize: number;
  readonly buttons: Record<ControlId, Rect>;
  readonly badgeRect: Rect | null;
}

function cssScaleOf(wide: boolean, height: number, overLeft: number): number {
  if (wide && overLeft > 0 && Math.abs(height - WIDE_HEIGHT) < 1) {
    return 174 / overLeft;
  }
  return 1;
}

function fitsHit(c: SolvedLayout): boolean {
  if (c.cellSize < MIN_HIT) return false;
  for (let i = 0; i < CONTROL_IDS.length; i++) {
    const b = c.buttons[CONTROL_IDS[i]];
    if (b.width < MIN_HIT || b.height < MIN_HIT) return false;
  }
  return true;
}

function wideRight1x4(w: number, h: number, toastW: number, toastH: number, helpH: number): SolvedLayout | null {
  const roomy = h >= 420;
  const daisPad = roomy ? 3 : 2;
  const leftGap = 8;
  const gap = roomy ? 12 : 8;
  const marginY = roomy ? 12 : 6;
  const marginR = roomy ? 10 : 4;
  const btnGap = roomy ? 12 : 6;
  const startY = roomy ? Math.max(helpH + 10, 86) : helpH + 4;
  const btnH = Math.min(roomy ? 86 : 64, Math.floor((h - startY - (roomy ? 12 : 4) - btnGap * 3) / 4));
  if (btnH < MIN_HIT) return null;

  const minRightW = roomy ? 128 : 110;
  const boardX = Math.ceil(toastW + leftGap);
  const boardSide = Math.min(h - marginY * 2, Math.floor(w - boardX - gap - minRightW - marginR));
  if (boardSide <= daisPad * 2) return null;

  const boardY = Math.round((h - boardSide) / 2);
  const rightStartX = boardX + boardSide + gap;
  const rightAvailW = w - rightStartX - marginR;
  if (rightAvailW < MIN_HIT) return null;

  const btnW = Math.min(roomy ? 184 : 220, rightAvailW);
  const btnX = rightStartX + Math.round((rightAvailW - btnW) / 2);
  const badgeTop = toastH + (roomy ? 12 : 6);
  const badgeH = Math.min(roomy ? 148 : 82, h - badgeTop - (roomy ? 12 : 4));
  const badgeRect: Rect | null =
    badgeH >= 72
      ? {
          x: roomy ? 12 : 4,
          y: badgeTop,
          width: Math.floor(toastW) - (roomy ? 24 : 8),
          height: badgeH,
        }
      : null;

  return {
    flatPhone: !roomy,
    compactWide: false,
    boardRect: { x: boardX, y: boardY, width: boardSide, height: boardSide },
    daisPad,
    cellSize: (boardSide - daisPad * 2) / GRID,
    buttons: {
      flint: { x: btnX, y: startY, width: btnW, height: btnH },
      chalk: { x: btnX, y: startY + btnH + btnGap, width: btnW, height: btnH },
      hint: { x: btnX, y: startY + (btnH + btnGap) * 2, width: btnW, height: btnH },
      undo: { x: btnX, y: startY + (btnH + btnGap) * 3, width: btnW, height: btnH },
    },
    badgeRect,
  };
}

function wideBelowToast2x2(w: number, h: number, toastW: number, toastH: number, helpW: number, helpH: number): SolvedLayout | null {
  const lx = 4;
  const lg = 4;
  const lbw = (toastW - 8 - lg) / 2;
  const ly = toastH + 4;
  const lh = Math.min(64, (h - ly - 4 - lg) / 2);
  if (lbw < MIN_HIT || lh < MIN_HIT) return null;

  const daisPad = 2;
  const boardX = Math.ceil(toastW + 6);
  const sideLeftOfHelp = Math.min(h - 12, w - boardX - helpW - 4);
  const sideBelowHelp = Math.min(h - helpH - 8, w - boardX - 4);
  const useBelowHelp = sideBelowHelp > sideLeftOfHelp;
  const boardSide = Math.floor(useBelowHelp ? sideBelowHelp : sideLeftOfHelp);
  if (boardSide <= daisPad * 2) return null;

  const boardY = useBelowHelp
    ? helpH + 4 + Math.round((h - helpH - 8 - boardSide) / 2)
    : Math.round((h - boardSide) / 2);

  return {
    flatPhone: true,
    compactWide: false,
    boardRect: { x: boardX, y: boardY, width: boardSide, height: boardSide },
    daisPad,
    cellSize: (boardSide - daisPad * 2) / GRID,
    buttons: {
      flint: { x: lx, y: ly, width: lbw, height: lh },
      chalk: { x: lx + lbw + lg, y: ly, width: lbw, height: lh },
      hint: { x: lx, y: ly + lh + lg, width: lbw, height: lh },
      undo: { x: lx + lbw + lg, y: ly + lh + lg, width: lbw, height: lh },
    },
    badgeRect: null,
  };
}

function wideSplit(w: number, h: number, toastW: number, toastH: number, helpH: number, minRightW: number): SolvedLayout | null {
  const lx = 2;
  const lg = 4;
  const lbw = (toastW - 4 - lg) / 2;
  const vPad = h - toastH >= 52 ? 4 : 1;
  const ly = toastH + vPad;
  const lh = h - ly - vPad;
  if (lbw < MIN_HIT || lh < MIN_HIT) return null;

  const ry = helpH + 4;
  const rg = 4;
  const rh = (h - ry - 4 - rg) / 2;
  if (rh < MIN_HIT) return null;

  const daisPad = 2;
  const boardX = Math.ceil(toastW + 3);
  const boardSide = Math.min(h - 8, Math.floor(w - boardX - 4 - minRightW - 2));
  if (boardSide <= daisPad * 2) return null;

  const rx = boardX + boardSide + 4;
  const rw = w - rx - 2;
  if (rw < MIN_HIT) return null;

  const boardY = Math.round((h - boardSide) / 2);

  return {
    flatPhone: true,
    compactWide: false,
    boardRect: { x: boardX, y: boardY, width: boardSide, height: boardSide },
    daisPad,
    cellSize: (boardSide - daisPad * 2) / GRID,
    buttons: {
      flint: { x: lx, y: ly, width: lbw, height: lh },
      chalk: { x: lx + lbw + lg, y: ly, width: lbw, height: lh },
      hint: { x: rx, y: ry, width: rw, height: rh },
      undo: { x: rx, y: ry + rh + rg, width: rw, height: rh },
    },
    badgeRect: null,
  };
}

function wideBelowToast1x4(w: number, h: number, toastW: number, toastH: number, helpW: number, helpH: number): SolvedLayout | null {
  const lx = 4;
  const lg = 4;
  const lbw = (toastW - 8 - lg * 3) / 4;
  const vPad = h - toastH >= 52 ? 4 : 1;
  const ly = toastH + vPad;
  const lh = Math.min(56, h - ly - vPad);
  if (lbw < MIN_HIT || lh < MIN_HIT) return null;

  const daisPad = 2;
  const boardX = Math.ceil(toastW + 4);
  const sideLeftOfHelp = Math.min(h - 8, w - boardX - helpW - 4);
  const sideBelowHelp = Math.min(h - helpH - 8, w - boardX - 4);
  const useBelowHelp = sideBelowHelp > sideLeftOfHelp;
  const boardSide = Math.floor(useBelowHelp ? sideBelowHelp : sideLeftOfHelp);
  if (boardSide <= daisPad * 2) return null;

  const boardY = useBelowHelp
    ? helpH + 4 + Math.round((h - helpH - 8 - boardSide) / 2)
    : Math.round((h - boardSide) / 2);

  return {
    flatPhone: true,
    compactWide: false,
    boardRect: { x: boardX, y: boardY, width: boardSide, height: boardSide },
    daisPad,
    cellSize: (boardSide - daisPad * 2) / GRID,
    buttons: {
      flint: { x: lx, y: ly, width: lbw, height: lh },
      chalk: { x: lx + (lbw + lg), y: ly, width: lbw, height: lh },
      hint: { x: lx + (lbw + lg) * 2, y: ly, width: lbw, height: lh },
      undo: { x: lx + (lbw + lg) * 3, y: ly, width: lbw, height: lh },
    },
    badgeRect: null,
  };
}

function uprightBottom1x4(w: number, h: number, topBand: number): SolvedLayout | null {
  const btnH = 48;
  const btnY = h - btnH - 8;
  const availH = btnY - 8 - topBand;
  const daisPad = 5;
  const boardSide = Math.floor(Math.min(w - 20, availH));
  if (boardSide <= daisPad * 2) return null;

  const marginX = 8;
  const btnGap = 6;
  const btnW = (w - marginX * 2 - btnGap * 3) / 4;
  if (btnW < MIN_HIT) return null;

  return {
    flatPhone: false,
    compactWide: false,
    boardRect: {
      x: Math.round((w - boardSide) / 2),
      y: topBand + Math.round((availH - boardSide) / 2),
      width: boardSide,
      height: boardSide,
    },
    daisPad,
    cellSize: (boardSide - daisPad * 2) / GRID,
    buttons: {
      flint: { x: marginX, y: btnY, width: btnW, height: btnH },
      chalk: { x: marginX + (btnW + btnGap), y: btnY, width: btnW, height: btnH },
      hint: { x: marginX + (btnW + btnGap) * 2, y: btnY, width: btnW, height: btnH },
      undo: { x: marginX + (btnW + btnGap) * 3, y: btnY, width: btnW, height: btnH },
    },
    badgeRect: null,
  };
}

function uprightRight1x4(w: number, h: number, topBand: number, allowCramped: boolean): SolvedLayout {
  const daisPad = 2;
  const availH = h - topBand - 4;
  const minBtnW = allowCramped ? MIN_HIT : 96;
  const boardSide = Math.max(daisPad * 2 + 1, Math.min(availH, w - 4 - 6 - 4 - minBtnW));
  const boardRect: Rect = {
    x: 4,
    y: topBand + Math.round((h - topBand - boardSide) / 2),
    width: boardSide,
    height: boardSide,
  };
  const rightX = boardRect.x + boardSide + 6;
  const btnW = w - rightX - 4;
  const btnGap = 4;
  const btnH = Math.min(49, Math.floor((h - topBand - 4 - btnGap * 3) / 4));
  const startY = topBand + Math.round((h - topBand - (btnH * 4 + btnGap * 3)) / 2);
  return {
    flatPhone: false,
    compactWide: true,
    boardRect,
    daisPad,
    cellSize: (boardSide - daisPad * 2) / GRID,
    buttons: {
      flint: { x: rightX, y: startY, width: btnW, height: btnH },
      chalk: { x: rightX, y: startY + (btnH + btnGap), width: btnW, height: btnH },
      hint: { x: rightX, y: startY + (btnH + btnGap) * 2, width: btnW, height: btnH },
      undo: { x: rightX, y: startY + (btnH + btnGap) * 3, width: btnW, height: btnH },
    },
    badgeRect: null,
  };
}

function solveTier1(w: number, h: number, wide: boolean, oL: number, oR: number): SolvedLayout | null {
  if (wide) {
    const toastW = Math.min(296, Math.max(240, w * 0.24));
    const toastH = oL > 0 ? Math.ceil(oL) : 174;
    const helpW = 48;
    const helpH = oR > 0 ? Math.max(56, Math.ceil(oR)) : 56;
    const candidates: (SolvedLayout | null)[] = [
      wideRight1x4(w, h, toastW, toastH, helpH),
      wideBelowToast2x2(w, h, toastW, toastH, helpW, helpH),
      wideSplit(w, h, toastW, toastH, helpH, 94),
    ];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c && fitsHit(c)) return c;
    }
    return null;
  }
  const topBand = h < 420 ? 58 : 62;
  const bottom = uprightBottom1x4(w, h, topBand);
  if (bottom && fitsHit(bottom)) return bottom;
  const right = uprightRight1x4(w, h, topBand, false);
  if (fitsHit(right)) return right;
  return null;
}

function solveLayout(w: number, h: number, wide: boolean, oL: number, oR: number): SolvedLayout {
  const tier1 = solveTier1(w, h, wide, oL, oR);
  if (tier1) return tier1;

  if (wide) {
    const toastW = Math.min(296, Math.max(240, w * 0.24));
    const toastH = oL > 0 ? Math.ceil(oL) : 174;
    const helpW = 48;
    const helpH = oR > 0 ? Math.max(56, Math.ceil(oR)) : 56;
    const tier2: (SolvedLayout | null)[] = [
      wideBelowToast1x4(w, h, toastW, toastH, helpW, helpH),
      wideSplit(w, h, toastW, toastH, helpH, MIN_HIT),
      wideRight1x4(w, h, toastW, toastH, helpH),
      wideBelowToast2x2(w, h, toastW, toastH, helpW, helpH),
      wideSplit(w, h, toastW, toastH, helpH, 94),
    ];
    for (let i = 0; i < tier2.length; i++) {
      const c = tier2[i];
      if (c && fitsHit(c)) return c;
    }
    let best: SolvedLayout | null = null;
    for (let i = 0; i < tier2.length; i++) {
      const c = tier2[i];
      if (c && (!best || c.cellSize > best.cellSize)) best = c;
    }
    return best ?? uprightRight1x4(w, h, 58, true);
  }

  const topBand = h < 420 ? 58 : 62;
  const bottom = uprightBottom1x4(w, h, topBand);
  const right = uprightRight1x4(w, h, topBand, true);
  return bottom && bottom.cellSize > right.cellSize ? bottom : right;
}

function finishLayout(
  shapeWidth: number,
  shapeHeight: number,
  wide: boolean,
  flatPhone: boolean,
  compactWide: boolean,
  boardRectCss: Rect,
  daisPadCss: number,
  cellSizeCss: number,
  buttonsCss: Record<ControlId, Rect>,
  badgeRectCss: Rect | null,
  pxScale: number,
): Layout {
  const inv = pxScale === 1 ? 1 : 1 / pxScale;
  const boardRect = inv === 1 ? boardRectCss : scaleRect(boardRectCss, inv);
  const daisPad = daisPadCss * inv;
  const cellSize = cellSizeCss * inv;
  const gridPx = cellSize * GRID;
  const gridRect: Rect = {
    x: boardRect.x + daisPad,
    y: boardRect.y + daisPad,
    width: gridPx,
    height: gridPx,
  };
  const buttons: Record<ControlId, Rect> =
    inv === 1
      ? buttonsCss
      : {
          flint: scaleRect(buttonsCss.flint, inv),
          chalk: scaleRect(buttonsCss.chalk, inv),
          hint: scaleRect(buttonsCss.hint, inv),
          undo: scaleRect(buttonsCss.undo, inv),
        };
  const badgeRect = badgeRectCss ? (inv === 1 ? badgeRectCss : scaleRect(badgeRectCss, inv)) : null;

  return {
    width: shapeWidth,
    height: shapeHeight,
    wide,
    flatPhone,
    compactWide,
    cssScale: pxScale,
    boardRect,
    gridRect,
    daisPad,
    cellSize,
    cellRects: makeCells(gridRect, cellSize),
    buttons,
    badgeRect,
    field: makeField(boardRect),
  };
}

/**
 * Unified pure geometry calculation for every screen size (all sizing runs in CSS px before logical scaling).
 * Reserves the status message area, top-right help corner (on wide stages) and button slots before sizing the board.
 */
export function makeLayout(shape?: GameShape): Layout {
  const width = shape?.width ?? VIEW.width;
  const height = shape?.height ?? VIEW.height;
  const wide = shape?.wide ?? false;
  const overLeft = shape?.over.left ?? 0;
  const overRight = shape?.over.right ?? 0;
  const pxScale = cssScaleOf(wide, height, overLeft);
  const w = width * pxScale;
  const h = height * pxScale;
  const oL = overLeft * pxScale;
  const oR = overRight * pxScale;
  const solved = solveLayout(w, h, wide, oL, oR);
  return finishLayout(
    width,
    height,
    wide,
    solved.flatPhone,
    solved.compactWide,
    solved.boardRect,
    solved.daisPad,
    solved.cellSize,
    solved.buttons,
    solved.badgeRect,
    pxScale,
  );
}

export function pickControl(layout: Layout, x: number, y: number): ControlId | null {
  for (let i = 0; i < CONTROL_IDS.length; i++) {
    const id = CONTROL_IDS[i];
    if (inside(layout.buttons[id], x, y)) return id;
  }
  return null;
}

/** Exact cell first, then nearest within small gap reach (shared by 2D and 3D fallback). */
export function pickCell(layout: Layout, x: number, y: number): number {
  for (let i = 0; i < CELL_COUNT; i++) {
    if (inside(layout.cellRects[i], x, y)) return i;
  }
  if (!inside(layout.boardRect, x, y)) return -1;
  let best = -1;
  let bestDist = (layout.cellSize * 0.72) ** 2;
  for (let i = 0; i < CELL_COUNT; i++) {
    const d = centerDistSq(layout.cellRects[i], x, y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}
