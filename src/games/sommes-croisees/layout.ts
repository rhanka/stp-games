import type { GameShape, Rect } from '../../core/contract';

/**
 * Wide coverage math (meta.wide = { height: 504 }, MARGIN = 12, column = null):
 * - 1280 x 800 -> stage 1256 x 776 -> shape 816 x 504, boardFrame 488 x 488 = 57.9% (>= 45%)
 * - 1280 x 720 -> stage 1256 x 696 -> shape 909 x 504, boardFrame 488 x 488 = 52.0% (>= 45%)
 * - 1024 x 768 -> stage 1000 x 744 -> shape 677 x 504, boardFrame 488 x 488 = 69.8% (>= 45%)
 *
 * Small & phone stage targets (>= 44 x 44 CSS px):
 * - 336 x 260 (viewport 336 x 344, VIEW = 336 x 260, scale = 1.0):
 *     5x5 cannot pack 25 + 13 = 38 disjoint 44x44 squares inside 7x5 = 35 slots, so
 *     effectiveGridSize clamps to 4x4 (cell 45x45, 3x3 digits 46x45.25, note 144x45.25, actions 108x54).
 * - 360 x 500 (tall upright): rows anchored from bottom; 5x5 cell 66.8px, digits 68x48, actions 116x48.
 * - 568 x 236 (flat phone):
 *     without overlays: 5x5 cell 44.8px, 3x3 digits 66x54, note 206x54, actions 110x73.3;
 *     with corner overlays (status 240x174, help 48x56): 5x5 cell 44.8px, d1..d5 44.4x58,
 *     d6..d9/note 50x44.4, erase/undo/hint 46x55.7.
 * - 740 x 276 (flat phone):
 *     without overlays: 5x5 cell 52.8px, 3x3 digits 101.3x64, note 312x64, actions 136x86.7;
 *     with corner overlays: 5x5 cell 52.8px, 2x2 actions 115x46.5, 3x3 digits 68x69.
 * - 568 x 320 (stage 544 x 296), 640 x 360 (616 x 336), 740 x 360 (716 x 336):
 *     5x5 cells >= 46.8px, all keys >= 44.4x47px, board clears status band and help button.
 */
export const WIDE_HEIGHT = 504;
export const VIEW = { width: 336, height: 260 } as const;
export const MIN_HIT = 44;

export type ControlId =
  | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9'
  | 'note' | 'erase' | 'undo' | 'hint';

export const CONTROL_IDS: readonly ControlId[] = [
  'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9',
  'note', 'erase', 'undo', 'hint',
];

export const DIGIT_CONTROLS: readonly ControlId[] = [
  'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9',
];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly flatPhone: boolean;
  readonly overLeft: number;
  readonly overRight: number;
  readonly size: 4 | 5;
  readonly boardFrame: Rect;
  readonly boardRect: Rect;
  readonly cellSize: number;
  readonly cellRects: readonly Rect[];
  readonly buttons: Readonly<Record<ControlId, Rect>>;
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

function buildCells(boardRect: Rect, cellSize: number, size: 4 | 5): Rect[] {
  const rects: Rect[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      rects.push({
        x: boardRect.x + c * cellSize,
        y: boardRect.y + r * cellSize,
        width: cellSize,
        height: cellSize,
      });
    }
  }
  return rects;
}

function rectField(rect: Rect): number[] {
  return [
    rect.x, rect.y,
    rect.x + rect.width, rect.y,
    rect.x + rect.width, rect.y + rect.height,
    rect.x, rect.y + rect.height,
  ];
}

function scaleRect(rect: Rect, inv: number): Rect {
  return {
    x: rect.x * inv,
    y: rect.y * inv,
    width: rect.width * inv,
    height: rect.height * inv,
  };
}

function finishLayout(
  shapeWidth: number,
  shapeHeight: number,
  wide: boolean,
  flatPhone: boolean,
  overLeft: number,
  overRight: number,
  size: 4 | 5,
  boardFrameCss: Rect,
  boardRectCss: Rect,
  cellSizeCss: number,
  buttonsCss: Record<ControlId, Rect>,
  pxScale: number,
): Layout {
  const inv = pxScale === 1 ? 1 : 1 / pxScale;
  const boardFrame = inv === 1 ? boardFrameCss : scaleRect(boardFrameCss, inv);
  const boardRect = inv === 1 ? boardRectCss : scaleRect(boardRectCss, inv);
  const cellSize = cellSizeCss * inv;
  const buttons: Record<ControlId, Rect> = inv === 1
    ? buttonsCss
    : {
        d1: scaleRect(buttonsCss.d1, inv),
        d2: scaleRect(buttonsCss.d2, inv),
        d3: scaleRect(buttonsCss.d3, inv),
        d4: scaleRect(buttonsCss.d4, inv),
        d5: scaleRect(buttonsCss.d5, inv),
        d6: scaleRect(buttonsCss.d6, inv),
        d7: scaleRect(buttonsCss.d7, inv),
        d8: scaleRect(buttonsCss.d8, inv),
        d9: scaleRect(buttonsCss.d9, inv),
        note: scaleRect(buttonsCss.note, inv),
        erase: scaleRect(buttonsCss.erase, inv),
        undo: scaleRect(buttonsCss.undo, inv),
        hint: scaleRect(buttonsCss.hint, inv),
      };

  return {
    width: shapeWidth,
    height: shapeHeight,
    wide,
    flatPhone,
    overLeft,
    overRight,
    size,
    boardFrame,
    boardRect,
    cellSize,
    cellRects: buildCells(boardRect, cellSize, size),
    buttons,
    field: rectField(boardFrame),
  };
}

function cssScaleOf(wide: boolean, height: number, overLeft: number): number {
  // placeWide always uses height = WIDE_HEIGHT (504) and over.left = 174 / scale on phones.
  return wide && height >= 490 && overLeft > 190 ? 174 / overLeft : 1;
}

/**
 * Returns the largest grid shape (4 or 5) that can fit every cell and all 13 controls
 * at >= 44 x 44 CSS px inside the given stage shape.
 */
export function effectiveGridSize(shape: GameShape | undefined, requestedSize: 4 | 5): 4 | 5 {
  if (requestedSize === 4) return 4;
  const width = shape?.width ?? VIEW.width;
  const height = shape?.height ?? VIEW.height;
  const wide = shape?.wide ?? false;
  const overLeft = shape?.over.left ?? 0;
  const pxScale = cssScaleOf(wide, height, overLeft);
  const w = width * pxScale;
  const h = height * pxScale;
  const oL = overLeft * pxScale;

  if (wide && oL > 0 && w / h >= 1.82) {
    return w >= 508 && h >= 220 ? 5 : 4;
  }
  if (w >= 352 && h >= 220) return 5;
  if (w >= 308 && h >= 264) return 5;
  if (w >= 220 && h >= 352) return 5;
  return 4;
}

export function makeLayout(
  shape?: GameShape,
  requestedSize: 4 | 5 = 5,
  allowShrink = true,
): Layout {
  const width = shape?.width ?? VIEW.width;
  const height = shape?.height ?? VIEW.height;
  const wide = shape?.wide ?? false;
  const overLeft = shape?.over.left ?? 0;
  const overRight = shape?.over.right ?? 0;
  const size = allowShrink ? effectiveGridSize(shape, requestedSize) : requestedSize;

  // Tablet & desktop wide layout (1024x768, 1280x800, 1280x720)
  const aspect = width / height;
  if (wide && aspect < 1.82 && height >= 420) {
    const boardSide = 488;
    const boardX = Math.round((width - boardSide) / 2);
    const boardY = Math.round((height - boardSide) / 2);
    const boardFrame: Rect = { x: boardX, y: boardY, width: boardSide, height: boardSide };
    const pad = 16;
    const cellSize = Math.floor((boardSide - pad * 2) / size);
    const gridPx = cellSize * size;
    const boardRect: Rect = {
      x: boardFrame.x + Math.round((boardSide - gridPx) / 2),
      y: boardFrame.y + Math.round((boardSide - gridPx) / 2),
      width: gridPx,
      height: gridPx,
    };

    const leftAvail = boardX - 16;
    const leftBtnW = Math.min(168, leftAvail);
    const leftX = Math.round((boardX - leftBtnW) / 2);
    const lbH = 54;
    const lbGap = 10;
    const lbStart = Math.min(height - (lbH * 3 + lbGap * 2) - 16, Math.max(overLeft + 16, height - 210));

    const rightStart = boardX + boardSide;
    const rightAvail = width - rightStart - 12;
    const numGap = 6;
    const numW = Math.min(78, Math.floor((rightAvail - numGap) / 2));
    const numTotalW = numW * 2 + numGap;
    const numX = rightStart + Math.round((width - rightStart - numTotalW) / 2);
    const numH = 54;
    const numRowGap = 8;
    const numY0 = Math.min(height - (numH * 5 + numRowGap * 4) - 16, Math.max(overRight + 16, 130));
    const nc1 = numX + numW + numGap;

    const buttons: Record<ControlId, Rect> = {
      d1: { x: numX, y: numY0, width: numW, height: numH },
      d2: { x: nc1, y: numY0, width: numW, height: numH },
      d3: { x: numX, y: numY0 + (numH + numRowGap), width: numW, height: numH },
      d4: { x: nc1, y: numY0 + (numH + numRowGap), width: numW, height: numH },
      d5: { x: numX, y: numY0 + (numH + numRowGap) * 2, width: numW, height: numH },
      d6: { x: nc1, y: numY0 + (numH + numRowGap) * 2, width: numW, height: numH },
      d7: { x: numX, y: numY0 + (numH + numRowGap) * 3, width: numW, height: numH },
      d8: { x: nc1, y: numY0 + (numH + numRowGap) * 3, width: numW, height: numH },
      d9: { x: numX, y: numY0 + (numH + numRowGap) * 4, width: numW, height: numH },
      note: { x: nc1, y: numY0 + (numH + numRowGap) * 4, width: numW, height: numH },
      erase: { x: leftX, y: lbStart, width: leftBtnW, height: lbH },
      undo: { x: leftX, y: lbStart + lbH + lbGap, width: leftBtnW, height: lbH },
      hint: { x: leftX, y: lbStart + (lbH + lbGap) * 2, width: leftBtnW, height: lbH },
    };

    return finishLayout(width, height, true, false, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, 1);
  }

  const pxScale = cssScaleOf(wide, height, overLeft);
  const w = width * pxScale;
  const h = height * pxScale;
  const oL = overLeft * pxScale;
  const oR = overRight * pxScale;
  const isFlatWide = wide && (aspect >= 1.82 || h < 420) && aspect >= 1.5;

  // Flat wide phone WITH shell corner overlays (568x236, 568x320, 640x360, 740x276, 740x360)
  if (isFlatWide && oL > 0) {
    const statusW = 240;
    const helpW = 48;
    const helpH = Math.max(56, oR);

    if (h - oL < 96) {
      // Very short flat phone (e.g. 568x236 with status band 240x174 and help 48x56):
      // 1x5 below toast + board + 5-key col beside board (left of help) + 3-action col below help.
      const boardPad = 1;
      const boardSide = Math.min(h - 8, w - statusW - helpW - 54);
      const cellSize = (boardSide - boardPad * 2) / size;
      const gridPx = cellSize * size;
      const boardX = statusW;
      const boardY = Math.round((h - boardSide) / 2);
      const boardFrame: Rect = { x: boardX, y: boardY, width: boardSide, height: boardSide };
      const boardRect: Rect = {
        x: boardFrame.x + (boardSide - gridPx) / 2,
        y: boardFrame.y + (boardSide - gridPx) / 2,
        width: gridPx,
        height: gridPx,
      };

      const lx = 2;
      const lg = 3;
      const lw = statusW - 6;
      const lbw = (lw - lg * 4) / 5;
      const ly = Math.ceil(oL) + 2;
      const lh = h - ly - 2;

      const c1x = boardX + boardSide + 2;
      const c1w = Math.min(50, w - helpW - 2 - c1x);
      const c1y = 3;
      const c1g = 2;
      const c1h = (h - 6 - c1g * 4) / 5;

      const c2x = c1x + c1w + 2;
      const c2w = w - c2x - 2;
      const c2y = Math.ceil(helpH) + 2;
      const c2g = 4;
      const c2h = (h - c2y - 3 - c2g * 2) / 3;

      const buttons: Record<ControlId, Rect> = {
        d1: { x: lx, y: ly, width: lbw, height: lh },
        d2: { x: lx + (lbw + lg), y: ly, width: lbw, height: lh },
        d3: { x: lx + (lbw + lg) * 2, y: ly, width: lbw, height: lh },
        d4: { x: lx + (lbw + lg) * 3, y: ly, width: lbw, height: lh },
        d5: { x: lx + (lbw + lg) * 4, y: ly, width: lbw, height: lh },
        d6: { x: c1x, y: c1y, width: c1w, height: c1h },
        d7: { x: c1x, y: c1y + (c1h + c1g), width: c1w, height: c1h },
        d8: { x: c1x, y: c1y + (c1h + c1g) * 2, width: c1w, height: c1h },
        d9: { x: c1x, y: c1y + (c1h + c1g) * 3, width: c1w, height: c1h },
        note: { x: c1x, y: c1y + (c1h + c1g) * 4, width: c1w, height: c1h },
        erase: { x: c2x, y: c2y, width: c2w, height: c2h },
        undo: { x: c2x, y: c2y + (c2h + c2g), width: c2w, height: c2h },
        hint: { x: c2x, y: c2y + (c2h + c2g) * 2, width: c2w, height: c2h },
      };

      return finishLayout(width, height, true, true, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, pxScale);
    }

    if (w >= 640) {
      // Wide flat phone (740x276, 740x360): 2x2 actions under toast + board + 3x3 digits right of board.
      const lx = 2;
      const lg = 4;
      const lw = statusW - 6;
      const lbw = (lw - lg) / 2;
      const ly = Math.ceil(oL) + 2;
      const lh = (h - ly - 3 - lg) / 2;

      const rightW = Math.min(220, Math.max(146, w - statusW - (h - 8) - 20));
      const boardPad = 2;
      const boardSide = Math.min(328, h - 8, w - statusW - 6 - rightW - 12);
      const cellSize = (boardSide - boardPad * 2) / size;
      const gridPx = cellSize * size;
      const boardX = statusW + 6;
      const boardY = Math.round((h - boardSide) / 2);
      const boardFrame: Rect = { x: boardX, y: boardY, width: boardSide, height: boardSide };
      const boardRect: Rect = {
        x: boardFrame.x + (boardSide - gridPx) / 2,
        y: boardFrame.y + (boardSide - gridPx) / 2,
        width: gridPx,
        height: gridPx,
      };

      const rx = w - rightW - 4;
      const rg = 4;
      const rw = (rightW - rg * 2) / 3;
      const ry = Math.ceil(helpH) + 2;
      const rh = (h - ry - 3 - rg * 2) / 3;

      const buttons: Record<ControlId, Rect> = {
        note: { x: lx, y: ly, width: lbw, height: lh },
        erase: { x: lx + lbw + lg, y: ly, width: lbw, height: lh },
        undo: { x: lx, y: ly + lh + lg, width: lbw, height: lh },
        hint: { x: lx + lbw + lg, y: ly + lh + lg, width: lbw, height: lh },
        d1: { x: rx, y: ry, width: rw, height: rh },
        d2: { x: rx + (rw + rg), y: ry, width: rw, height: rh },
        d3: { x: rx + (rw + rg) * 2, y: ry, width: rw, height: rh },
        d4: { x: rx, y: ry + (rh + rg), width: rw, height: rh },
        d5: { x: rx + (rw + rg), y: ry + (rh + rg), width: rw, height: rh },
        d6: { x: rx + (rw + rg) * 2, y: ry + (rh + rg), width: rw, height: rh },
        d7: { x: rx, y: ry + (rh + rg) * 2, width: rw, height: rh },
        d8: { x: rx + (rw + rg), y: ry + (rh + rg) * 2, width: rw, height: rh },
        d9: { x: rx + (rw + rg) * 2, y: ry + (rh + rg) * 2, width: rw, height: rh },
      };

      return finishLayout(width, height, true, true, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, pxScale);
    }

    // Standard flat phone (568x320, 640x360): 2x5 keypad under toast + board + 1x3 actions below board.
    const rightZoneX = statusW + 2;
    const rightZoneW = w - rightZoneX - 4;
    const boardPad = 2;
    const boardSide = Math.min(280, h - 58, w - rightZoneX - helpW - 4);
    const boardX = Math.max(
      rightZoneX,
      Math.min(w - helpW - 2 - boardSide, rightZoneX + Math.round((rightZoneW - boardSide) / 2)),
    );
    const boardY = 4;
    const boardFrame: Rect = { x: boardX, y: boardY, width: boardSide, height: boardSide };
    const cellSize = (boardSide - boardPad * 2) / size;
    const gridPx = cellSize * size;
    const boardRect: Rect = {
      x: boardFrame.x + (boardSide - gridPx) / 2,
      y: boardFrame.y + (boardSide - gridPx) / 2,
      width: gridPx,
      height: gridPx,
    };

    const lx = 2;
    const lg = 3;
    const lw = statusW - 6;
    const lbw = (lw - lg * 4) / 5;
    const ly = Math.ceil(oL) + 2;
    const lRowGap = 4;
    const lh = Math.min(58, (h - ly - 3 - lRowGap) / 2);

    const actY = boardY + boardSide + 4;
    const actH = h - actY - 3;
    const actGap = 4;
    const actW = (rightZoneW - actGap * 2) / 3;

    const buttons: Record<ControlId, Rect> = {
      d1: { x: lx, y: ly, width: lbw, height: lh },
      d2: { x: lx + (lbw + lg), y: ly, width: lbw, height: lh },
      d3: { x: lx + (lbw + lg) * 2, y: ly, width: lbw, height: lh },
      d4: { x: lx + (lbw + lg) * 3, y: ly, width: lbw, height: lh },
      d5: { x: lx + (lbw + lg) * 4, y: ly, width: lbw, height: lh },
      d6: { x: lx, y: ly + lh + lRowGap, width: lbw, height: lh },
      d7: { x: lx + (lbw + lg), y: ly + lh + lRowGap, width: lbw, height: lh },
      d8: { x: lx + (lbw + lg) * 2, y: ly + lh + lRowGap, width: lbw, height: lh },
      d9: { x: lx + (lbw + lg) * 3, y: ly + lh + lRowGap, width: lbw, height: lh },
      note: { x: lx + (lbw + lg) * 4, y: ly + lh + lRowGap, width: lbw, height: lh },
      erase: { x: rightZoneX, y: actY, width: actW, height: actH },
      undo: { x: rightZoneX + actW + actGap, y: actY, width: actW, height: actH },
      hint: { x: rightZoneX + (actW + actGap) * 2, y: actY, width: actW, height: actH },
    };

    return finishLayout(width, height, true, true, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, pxScale);
  }

  // Wide stage without corner overlays (e.g. direct 568x236 or 740x276 stage):
  // board on the left, 3-column keypad (digits + wide note row), 1x3 action column on the right.
  if (isFlatWide && w >= 480) {
    const boardPad = 2;
    const boardSide = Math.min(h - 8, w - 260);
    const cellSize = (boardSide - boardPad * 2) / size;
    const gridPx = cellSize * size;
    const boardX = 4;
    const boardY = Math.round((h - boardSide) / 2);
    const boardFrame: Rect = { x: boardX, y: boardY, width: boardSide, height: boardSide };
    const boardRect: Rect = {
      x: boardFrame.x + (boardSide - gridPx) / 2,
      y: boardFrame.y + (boardSide - gridPx) / 2,
      width: gridPx,
      height: gridPx,
    };

    const kx = boardX + boardSide + 8;
    const availW = w - kx - 4;
    const kg = 4;
    const actColW = Math.min(136, Math.max(92, Math.floor(availW * 0.34)));
    const keypadW = availW - actColW - 8;
    const nw = (keypadW - kg * 2) / 3;
    const nh = (boardSide - kg * 3) / 4;
    const ky = boardY;

    const ax = kx + keypadW + 8;
    const ah = (boardSide - kg * 2) / 3;

    const buttons: Record<ControlId, Rect> = {
      d1: { x: kx, y: ky, width: nw, height: nh },
      d2: { x: kx + (nw + kg), y: ky, width: nw, height: nh },
      d3: { x: kx + (nw + kg) * 2, y: ky, width: nw, height: nh },
      d4: { x: kx, y: ky + (nh + kg), width: nw, height: nh },
      d5: { x: kx + (nw + kg), y: ky + (nh + kg), width: nw, height: nh },
      d6: { x: kx + (nw + kg) * 2, y: ky + (nh + kg), width: nw, height: nh },
      d7: { x: kx, y: ky + (nh + kg) * 2, width: nw, height: nh },
      d8: { x: kx + (nw + kg), y: ky + (nh + kg) * 2, width: nw, height: nh },
      d9: { x: kx + (nw + kg) * 2, y: ky + (nh + kg) * 2, width: nw, height: nh },
      note: { x: kx, y: ky + (nh + kg) * 3, width: keypadW, height: nh },
      erase: { x: ax, y: ky, width: actColW, height: ah },
      undo: { x: ax, y: ky + (ah + kg), width: actColW, height: ah },
      hint: { x: ax, y: ky + (ah + kg) * 2, width: actColW, height: ah },
    };

    return finishLayout(width, height, true, true, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, pxScale);
  }

  // Compact upright stages (336x260, 336x344, 360x344)
  if (h < 420) {
    if (h < 278) {
      // Very compact upright (e.g. 336x260 with 4x4 grid): 3-col keypad beside grid + 1x3 actions below.
      const boardPad = 2;
      const actH = Math.min(54, Math.max(44, h - 196 - 10));
      const topAreaH = h - actH - 10;
      const boardSide = Math.min(topAreaH - 6, w - 152);
      const cellSize = (boardSide - boardPad * 2) / size;
      const gridPx = cellSize * size;

      const numX = 2 + boardSide + 4;
      const numAvailW = w - numX - 2;
      const numGap = 3;
      const numW = (numAvailW - numGap * 2) / 3;
      const numH = Math.min(48, (topAreaH - 6 - numGap * 3) / 4);
      const keypadH = numH * 4 + numGap * 3;
      const topY = Math.max(2, Math.round((topAreaH - keypadH) / 2));

      const boardFrame: Rect = {
        x: 2,
        y: topY + Math.round((keypadH - boardSide) / 2),
        width: boardSide,
        height: boardSide,
      };
      const boardRect: Rect = {
        x: boardFrame.x + (boardSide - gridPx) / 2,
        y: boardFrame.y + (boardSide - gridPx) / 2,
        width: gridPx,
        height: gridPx,
      };

      const actY = topY + keypadH + 6;
      const actGap = 4;
      const actW = (w - 4 - actGap * 2) / 3;

      const buttons: Record<ControlId, Rect> = {
        d1: { x: numX, y: topY, width: numW, height: numH },
        d2: { x: numX + (numW + numGap), y: topY, width: numW, height: numH },
        d3: { x: numX + (numW + numGap) * 2, y: topY, width: numW, height: numH },
        d4: { x: numX, y: topY + (numH + numGap), width: numW, height: numH },
        d5: { x: numX + (numW + numGap), y: topY + (numH + numGap), width: numW, height: numH },
        d6: { x: numX + (numW + numGap) * 2, y: topY + (numH + numGap), width: numW, height: numH },
        d7: { x: numX, y: topY + (numH + numGap) * 2, width: numW, height: numH },
        d8: { x: numX + (numW + numGap), y: topY + (numH + numGap) * 2, width: numW, height: numH },
        d9: { x: numX + (numW + numGap) * 2, y: topY + (numH + numGap) * 2, width: numW, height: numH },
        note: { x: numX, y: topY + (numH + numGap) * 3, width: numAvailW, height: numH },
        erase: { x: 2, y: actY, width: actW, height: actH },
        undo: { x: 2 + actW + actGap, y: actY, width: actW, height: actH },
        hint: { x: 2 + (actW + actGap) * 2, y: actY, width: actW, height: actH },
      };

      return finishLayout(width, height, wide, wide, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, pxScale);
    }

    // Standard compact upright (336x344, 360x344): 2x5 keypad beside the grid, 1x3 actions below.
    const boardPad = 2;
    const boardSide = Math.min(250, w - 100);
    const cellSize = (boardSide - boardPad * 2) / size;
    const gridPx = cellSize * size;
    const numColGap = 2;
    const numRowGap = 3;
    const actH = Math.min(56, Math.max(44, h - 258));
    const numH = Math.min(48, Math.floor((h - actH - 10 - numRowGap * 4) / 5));
    const keypadH = numH * 5 + numRowGap * 4;
    const totalH = keypadH + 10 + actH;
    const topY = Math.max(2, Math.round((h - totalH) / 2));
    const numX = 2 + boardSide + 4;
    const numAvailW = w - numX - 2;
    const numW = (numAvailW - numColGap) / 2;
    const nc1 = numX + numW + numColGap;
    const boardFrame: Rect = {
      x: 2,
      y: topY + Math.round((keypadH - boardSide) / 2),
      width: boardSide,
      height: boardSide,
    };
    const boardRect: Rect = {
      x: boardFrame.x + (boardSide - gridPx) / 2,
      y: boardFrame.y + (boardSide - gridPx) / 2,
      width: gridPx,
      height: gridPx,
    };
    const actY = topY + keypadH + 10;
    const actGap = 4;
    const actW = (w - 4 - actGap * 2) / 3;

    const buttons: Record<ControlId, Rect> = {
      d1: { x: numX, y: topY, width: numW, height: numH },
      d2: { x: nc1, y: topY, width: numW, height: numH },
      d3: { x: numX, y: topY + (numH + numRowGap), width: numW, height: numH },
      d4: { x: nc1, y: topY + (numH + numRowGap), width: numW, height: numH },
      d5: { x: numX, y: topY + (numH + numRowGap) * 2, width: numW, height: numH },
      d6: { x: nc1, y: topY + (numH + numRowGap) * 2, width: numW, height: numH },
      d7: { x: numX, y: topY + (numH + numRowGap) * 3, width: numW, height: numH },
      d8: { x: nc1, y: topY + (numH + numRowGap) * 3, width: numW, height: numH },
      d9: { x: numX, y: topY + (numH + numRowGap) * 4, width: numW, height: numH },
      note: { x: nc1, y: topY + (numH + numRowGap) * 4, width: numW, height: numH },
      erase: { x: 2, y: actY, width: actW, height: actH },
      undo: { x: 2 + actW + actGap, y: actY, width: actW, height: actH },
      hint: { x: 2 + (actW + actGap) * 2, y: actY, width: actW, height: actH },
    };

    return finishLayout(width, height, wide, wide, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, pxScale);
  }

  // Tall upright (e.g. 360x500): grid on top, 3 compact rows anchored from the bottom.
  const g = 4;
  const margin = 2;
  const bh = 48;
  const r2 = h - margin - bh;
  const r1 = r2 - g - bh;
  const r0 = r1 - g - bh;
  const boardPad = 2;
  const boardSide = Math.min(340, w - 20, r0 - 8);
  const cellSize = (boardSide - boardPad * 2) / size;
  const gridPx = cellSize * size;
  const boardFrame: Rect = {
    x: (w - boardSide) / 2,
    y: Math.max(2, Math.round((r0 - boardSide) / 2)),
    width: boardSide,
    height: boardSide,
  };
  const boardRect: Rect = {
    x: boardFrame.x + (boardSide - gridPx) / 2,
    y: boardFrame.y + (boardSide - gridPx) / 2,
    width: gridPx,
    height: gridPx,
  };

  const rowW = w - 4;
  const bw5 = (rowW - g * 4) / 5;
  const bw3 = (rowW - g * 2) / 3;
  const x0 = 2;

  const buttons: Record<ControlId, Rect> = {
    d1: { x: x0, y: r0, width: bw5, height: bh },
    d2: { x: x0 + (bw5 + g), y: r0, width: bw5, height: bh },
    d3: { x: x0 + (bw5 + g) * 2, y: r0, width: bw5, height: bh },
    d4: { x: x0 + (bw5 + g) * 3, y: r0, width: bw5, height: bh },
    d5: { x: x0 + (bw5 + g) * 4, y: r0, width: bw5, height: bh },
    d6: { x: x0, y: r1, width: bw5, height: bh },
    d7: { x: x0 + (bw5 + g), y: r1, width: bw5, height: bh },
    d8: { x: x0 + (bw5 + g) * 2, y: r1, width: bw5, height: bh },
    d9: { x: x0 + (bw5 + g) * 3, y: r1, width: bw5, height: bh },
    note: { x: x0 + (bw5 + g) * 4, y: r1, width: bw5, height: bh },
    erase: { x: x0, y: r2, width: bw3, height: bh },
    undo: { x: x0 + (bw3 + g), y: r2, width: bw3, height: bh },
    hint: { x: x0 + (bw3 + g) * 2, y: r2, width: bw3, height: bh },
  };

  return finishLayout(width, height, wide, false, overLeft, overRight, size, boardFrame, boardRect, cellSize, buttons, pxScale);
}

export function pickControl(layout: Layout, x: number, y: number): ControlId | null {
  for (let i = 0; i < CONTROL_IDS.length; i++) {
    const id = CONTROL_IDS[i];
    if (inside(layout.buttons[id], x, y)) return id;
  }
  return null;
}

/** Exact cell first, then nearest cell within gap reach (same concept in 2D and 3D). */
export function pickBoardCell(layout: Layout, x: number, y: number): number {
  const count = layout.size * layout.size;
  for (let i = 0; i < count; i++) {
    if (inside(layout.cellRects[i], x, y)) return i;
  }
  if (!inside(layout.boardRect, x, y)) return -1;
  let best = -1;
  let bestDist = (layout.cellSize * 0.72) ** 2;
  for (let i = 0; i < count; i++) {
    const d = centerDistSq(layout.cellRects[i], x, y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}
