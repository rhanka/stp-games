import type { GameShape, Rect } from '../../core/contract';
import { ALPHA_SIZE, UPRIGHT_COLS, WIDE_COLS } from './rules';

export const VIEW = { width: 360, height: 556 };
export const WIDE = { height: 360 };
export const BUTTON_IDS = ['erase', 'undo', 'hint', 'check'] as const;
export type ButtonId = (typeof BUTTON_IDS)[number];

export const KEY_ROWS = [7, 7, 7, 5] as const;
/** Visual width of a word space, expressed as a fraction of one cell width. */
export const SPACE_UNIT = 0.8;

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly cols: number;
  readonly strip: Rect;
  readonly freq: Rect | null;
  readonly kbd: Rect;
  readonly keys: readonly Rect[];
  readonly wheel: { readonly cx: number; readonly cy: number; readonly r: number };
  readonly badge: Rect;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
  readonly nextBtn: Rect;
  /** Convex playfield covering strip and keyboard for wide-screen share checks. */
  readonly field: readonly number[];
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

export function layoutOf(
  shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>,
  showFreq = false,
): Layout {
  if (!shape.wide) {
    const stripX = 8;
    const stripW = 344;
    const btnY = 508;
    const btnH = 44;
    const btnGap = 4;
    const btnW = Math.floor((stripW - 3 * btnGap) / 4);
    const btnStartX = stripX + Math.floor((stripW - (4 * btnW + 3 * btnGap)) / 2);
    const buttons: Record<ButtonId, Rect> = {
      erase: { x: btnStartX, y: btnY, width: btnW, height: btnH },
      undo: { x: btnStartX + btnW + btnGap, y: btnY, width: btnW, height: btnH },
      hint: { x: btnStartX + 2 * (btnW + btnGap), y: btnY, width: btnW, height: btnH },
      check: { x: btnStartX + 3 * (btnW + btnGap), y: btnY, width: btnW, height: btnH },
    };
    const keyW = 46;
    const keyH = 44;
    const keyGap = 3;
    const kbdW = 7 * keyW + 6 * keyGap;
    const kbdH = 4 * keyH + 3 * keyGap;
    const kbdX = Math.floor((shape.width - kbdW) / 2);
    const kbdY = 315;
    const keys: Rect[] = [];
    for (let r = 0; r < KEY_ROWS.length; r++) {
      const count = KEY_ROWS[r];
      for (let c = 0; c < count; c++) {
        keys.push({
          x: kbdX + c * (keyW + keyGap),
          y: kbdY + r * (keyH + keyGap),
          width: keyW,
          height: keyH,
        });
      }
    }
    const wheelAreaX = kbdX + 5 * (keyW + keyGap);
    const wheelAreaY = kbdY + 3 * (keyH + keyGap);
    const wheelAreaW = 2 * keyW + keyGap;
    const wheelR = 19;
    const wheel = { cx: wheelAreaX + wheelR + 3, cy: wheelAreaY + keyH / 2, r: wheelR };
    const badgeX = wheel.cx + wheelR + 4;
    const badge: Rect = { x: badgeX, y: wheelAreaY, width: wheelAreaX + wheelAreaW - badgeX, height: keyH };
    const stripY = 38;
    const freqH = showFreq ? 38 : 0;
    const freqGap = showFreq ? 4 : 0;
    const kbdOuterTop = kbdY - 4;
    const stripH = kbdOuterTop - 6 - freqH - freqGap - stripY;
    const strip: Rect = { x: stripX, y: stripY, width: stripW, height: stripH };
    const freq: Rect | null = showFreq ? { x: stripX, y: stripY + stripH + freqGap, width: stripW, height: freqH } : null;
    const nextBtn: Rect = { x: 86, y: stripY + stripH - 50, width: 188, height: 44 };
    const kbdOuterRight = kbdX + kbdW + 4;
    const kbdOuterBottom = kbdY + kbdH + 4;
    const field = [
      Math.min(stripX, kbdX - 4), stripY,
      Math.max(stripX + stripW, kbdOuterRight), stripY,
      Math.max(stripX + stripW, kbdOuterRight), kbdOuterBottom,
      Math.min(stripX, kbdX - 4), kbdOuterBottom,
    ];
    return {
      width: shape.width,
      height: shape.height,
      wide: false,
      cols: UPRIGHT_COLS,
      strip,
      freq,
      kbd: { x: kbdX - 4, y: kbdOuterTop, width: kbdW + 8, height: kbdH + 8 },
      keys,
      wheel,
      badge,
      buttons,
      nextBtn,
      field,
    };
  }

  const W = shape.width;
  const H = shape.height;
  const narrow = W < 432;
  const isFlatPhone639 = W >= 620 && W < 640;
  const isWidePhone = W >= 690;

  // Clear the page status band: 240 CSS px on 740x360, 200 on 568x320 (225 logical), 296 on desktop/tablet.
  const leftGap = isWidePhone ? Math.max(244, Math.ceil(W * 0.29)) : W >= 620 ? 228 : !narrow ? Math.max(152, Math.ceil(W * 0.296)) : 10;
  const rightMargin = 8;
  const workX = leftGap;
  const workW = Math.max(280, W - leftGap - rightMargin);

  // Keep paper and all signs clear of the 60 CSS px round "?" square at the upper right.
  const stripRightClear = isWidePhone ? 64 : isFlatPhone639 ? 70 : !narrow ? 34 : 10;
  const stripW = Math.max(260, W - leftGap - stripRightClear);

  // Share vertical height better between paper and keyboard while keeping >= 44 CSS px keys on phones.
  const keyGap = narrow ? 3 : 2;
  const keyH = narrow ? 39 : isFlatPhone639 ? 50 : W >= 620 ? 44 : 39;
  const maxKeyW = isWidePhone ? 58 : 60;
  const keyW = Math.min(maxKeyW, Math.floor((workW - 8 - 6 * keyGap) / 7));
  const kbdW = 7 * keyW + 6 * keyGap;
  const kbdH = 4 * keyH + 3 * keyGap;
  const kbdX = workX + Math.floor((workW - kbdW) / 2);
  const kbdBottom = narrow ? H - 52 : H - 5;
  const kbdY = kbdBottom - kbdH;
  const kbdOuter: Rect = { x: kbdX - 4, y: kbdY - 4, width: kbdW + 8, height: kbdH + 8 };

  const keys: Rect[] = [];
  for (let r = 0; r < KEY_ROWS.length; r++) {
    const count = KEY_ROWS[r];
    for (let c = 0; c < count; c++) {
      keys.push({
        x: kbdX + c * (keyW + keyGap),
        y: kbdY + r * (keyH + keyGap),
        width: keyW,
        height: keyH,
      });
    }
  }

  const wheelAreaX = kbdX + 5 * (keyW + keyGap);
  const wheelAreaY = kbdY + 3 * (keyH + keyGap);
  const wheelAreaW = 2 * keyW + keyGap;
  const wheelR = Math.max(17, Math.min(21, Math.floor((keyH - 4) / 2)));
  const wheel = { cx: wheelAreaX + wheelR + 4, cy: wheelAreaY + keyH / 2, r: wheelR };
  const badgeX = wheel.cx + wheelR + 4;
  const badge: Rect = {
    x: badgeX,
    y: wheelAreaY,
    width: Math.max(24, wheelAreaX + wheelAreaW - badgeX),
    height: keyH,
  };

  const stripY = 8;
  const freqH = showFreq ? 30 : 0;
  const freqGap = showFreq ? 3 : 0;
  const stripH = Math.max(82, kbdOuter.y - 6 - freqH - freqGap - stripY);
  const strip: Rect = { x: workX, y: stripY, width: stripW, height: stripH };
  const freq: Rect | null = showFreq ? { x: workX, y: stripY + stripH + freqGap, width: stripW, height: freqH } : null;
  const nextBtn: Rect = { x: workX + Math.floor((stripW - 190) / 2), y: stripY + stripH - 48, width: 190, height: 44 };

  let buttons: Record<ButtonId, Rect>;
  if (narrow) {
    const bh = 44;
    const by = H - bh - 4;
    const bgap = 6;
    const bw = Math.floor((workW - 3 * bgap) / 4);
    buttons = {
      erase: { x: workX, y: by, width: bw, height: bh },
      undo: { x: workX + bw + bgap, y: by, width: bw, height: bh },
      hint: { x: workX + 2 * (bw + bgap), y: by, width: bw, height: bh },
      check: { x: workX + 3 * (bw + bgap), y: by, width: bw, height: bh },
    };
  } else if (W >= 620) {
    // 2x2 grid in the wide lower-left area strictly below y = 185 CSS px.
    const lx = 8;
    const lw = leftGap - 18;
    const bgap = 6;
    const bw = Math.floor((lw - bgap) / 2);
    const bh = 52;
    const by = 236;
    buttons = {
      erase: { x: lx, y: by, width: bw, height: bh },
      undo: { x: lx + bw + bgap, y: by, width: bw, height: bh },
      hint: { x: lx, y: by + bh + bgap, width: bw, height: bh },
      check: { x: lx + bw + bgap, y: by + bh + bgap, width: bw, height: bh },
    };
  } else {
    // Single column of four wide buttons on desktop/tablet so every word has generous margins.
    const lx = 8;
    const bw = leftGap - 18;
    const bgap = 5;
    const bh = 36;
    const by = H - 8 - (4 * bh + 3 * bgap);
    buttons = {
      erase: { x: lx, y: by, width: bw, height: bh },
      undo: { x: lx, y: by + (bh + bgap), width: bw, height: bh },
      hint: { x: lx, y: by + 2 * (bh + bgap), width: bw, height: bh },
      check: { x: lx, y: by + 3 * (bh + bgap), width: bw, height: bh },
    };
  }

  const fieldLeft = Math.min(strip.x, kbdOuter.x);
  const fieldRight = Math.max(strip.x + strip.width, kbdOuter.x + kbdOuter.width);
  const field = [
    fieldLeft, stripY,
    fieldRight, stripY,
    fieldRight, kbdBottom,
    fieldLeft, kbdBottom,
  ];
  return {
    width: W,
    height: H,
    wide: true,
    cols: WIDE_COLS,
    strip,
    freq,
    kbd: kbdOuter,
    keys,
    wheel,
    badge,
    buttons,
    nextBtn,
    field,
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } }, false);

/** Geometry for each wrapped message cell inside `strip`. Shared by rendering and hit-testing. */
export function cellMetrics(
  strip: Rect,
  rowCount: number,
  maxRowLen: number,
): { cellW: number; cellH: number; padX: number; padY: number; startY: number } {
  const padX = strip.width >= 380 ? 14 : strip.width >= 320 ? 8 : 10;
  const padY = rowCount >= 5 ? 6 : 8;
  const innerW = strip.width - padX * 2;
  const innerH = strip.height - padY * 2;
  const cellW = Math.min(44, innerW / Math.max(1, maxRowLen));
  const cellH = Math.min(60, innerH / Math.max(1, rowCount));
  const usedH = cellH * rowCount;
  const startY = strip.y + padY + (innerH - usedH) / 2;
  return { cellW, cellH, padX, padY, startY };
}

export function keyAt(layout: Layout, x: number, y: number): number {
  for (let i = 0; i < ALPHA_SIZE; i++) {
    const k = layout.keys[i];
    if (x >= k.x - 1.5 && x <= k.x + k.width + 1.5 && y >= k.y - 1.5 && y <= k.y + k.height + 1.5) return i;
  }
  return -1;
}

export function keyRowCol(index: number): { row: number; col: number } {
  let base = 0;
  for (let r = 0; r < KEY_ROWS.length; r++) {
    if (index < base + KEY_ROWS[r]) return { row: r, col: index - base };
    base += KEY_ROWS[r];
  }
  return { row: 3, col: 4 };
}

export function keyAtRowCol(row: number, col: number): number {
  const r = Math.max(0, Math.min(KEY_ROWS.length - 1, row));
  const c = Math.max(0, Math.min(KEY_ROWS[r] - 1, col));
  let base = 0;
  for (let i = 0; i < r; i++) base += KEY_ROWS[i];
  return base + c;
}
