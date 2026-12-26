import type { GameShape, Rect } from '../../core/contract';
import { FAMILIES_PER_BOARD, WORDS_PER_FAMILY } from './rules';

export const VIEW = { width: 360, height: 544 };
export const WIDE = { height: 360 };
export const BUTTON_IDS = ['undo', 'shuffle', 'hint', 'submit'] as const;
export type ButtonId = (typeof BUTTON_IDS)[number];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly headerBar: Rect;
  readonly sealBar: Rect;
  readonly tray: Rect;
  /** Inner grid area inside the mahogany tray frame (below wide nameplate strip if wide). */
  readonly grid: Rect;
  readonly padX: number;
  readonly padY: number;
  readonly gapX: number;
  readonly gapY: number;
  readonly plaqueW: number;
  readonly plaqueH: number;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
  readonly nextBtn: Rect;
  /** Convex playfield covering the tray for wide-screen share checks. */
  readonly field: readonly number[];
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** Rectangle of row `row` (0..3) banner spanning all 4 columns inside the tray. */
export function bannerRect(layout: Layout, row: number): Rect {
  const x = layout.grid.x + layout.padX;
  const y = layout.grid.y + layout.padY + row * (layout.plaqueH + layout.gapY);
  const width = layout.grid.width - layout.padX * 2;
  return { x, y, width, height: layout.plaqueH };
}

/** Rectangle of the `pos`-th remaining plaque (0..remaining-1) given `solvedRows` banners above it. */
export function slotRect(layout: Layout, solvedRows: number, pos: number): Rect {
  const r = solvedRows + Math.floor(pos / WORDS_PER_FAMILY);
  const c = pos % WORDS_PER_FAMILY;
  const x = layout.grid.x + layout.padX + c * (layout.plaqueW + layout.gapX);
  const y = layout.grid.y + layout.padY + r * (layout.plaqueH + layout.gapY);
  return { x, y, width: layout.plaqueW, height: layout.plaqueH };
}

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    const padOuter = 6;
    const contentW = shape.width - padOuter * 2; // 348 = 96.7% of 360
    const headerBar: Rect = { x: padOuter, y: 6, width: contentW, height: 40 };
    const tray: Rect = { x: padOuter, y: 54, width: contentW, height: 374 };
    const padX = 6;
    const padY = 10;
    const gapX = 4;
    const gapY = 8;
    const plaqueW = (tray.width - padX * 2 - gapX * 3) / 4; // 81
    const plaqueH = (tray.height - padY * 2 - gapY * 3) / 4; // 82.5
    const sealBar: Rect = { x: padOuter, y: 436, width: contentW, height: 42 };
    const btnY = 486;
    const btnH = 48;
    const btnGap = 4;
    const btnW = Math.floor((contentW - btnGap * 3) / 4); // 84
    const btnStartX = padOuter + Math.floor((contentW - (btnW * 4 + btnGap * 3)) / 2);
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: btnStartX, y: btnY, width: btnW, height: btnH },
      shuffle: { x: btnStartX + (btnW + btnGap), y: btnY, width: btnW, height: btnH },
      hint: { x: btnStartX + 2 * (btnW + btnGap), y: btnY, width: btnW, height: btnH },
      submit: { x: btnStartX + 3 * (btnW + btnGap), y: btnY, width: btnW, height: btnH },
    };
    const nextBtn: Rect = { x: padOuter + Math.floor((contentW - 220) / 2), y: btnY, width: 220, height: btnH };
    const field = [
      tray.x, tray.y,
      tray.x + tray.width, tray.y,
      tray.x + tray.width, tray.y + tray.height,
      tray.x, tray.y + tray.height,
    ];
    return {
      width: shape.width,
      height: shape.height,
      wide: false,
      headerBar,
      sealBar,
      tray,
      grid: tray,
      padX,
      padY,
      gapX,
      gapY,
      plaqueW,
      plaqueH,
      buttons,
      nextBtn,
      field,
    };
  }

  const W = shape.width;
  const H = shape.height;
  // Clear shell toast: >= 225 CSS px on 740x360, >= 200 CSS px on 568x320, >= 296 CSS px on desktop/tablet.
  const isFlatPhone = W >= 620;
  const isWidePhone = W >= 690;
  const leftGap = isWidePhone ? Math.max(244, Math.ceil(W * 0.25)) : isFlatPhone ? 244 : Math.max(152, Math.ceil(W * 0.296));
  const rightClear = isWidePhone ? 68 : isFlatPhone ? 68 : W >= 540 ? 34 : 32;
  const trayX = leftGap;
  const trayY = 8;
  const trayW = Math.max(260, W - leftGap - rightClear);
  const trayH = H - 16; // 344
  const tray: Rect = { x: trayX, y: trayY, width: trayW, height: trayH };

  // Slim brass nameplate strip inside the top of the mahogany tray holds board count, stars, and wax seals.
  const stripH = 30;
  const halfW = Math.floor((trayW - 16) / 2);
  const headerBar: Rect = { x: trayX + 6, y: trayY + 4, width: halfW, height: stripH - 4 };
  const sealBar: Rect = { x: trayX + 10 + halfW, y: trayY + 4, width: trayW - 16 - halfW, height: stripH - 4 };
  const grid: Rect = { x: trayX, y: trayY + stripH, width: trayW, height: trayH - stripH };
  const padX = 6;
  const padY = 6;
  const gapX = 4;
  const gapY = 6;
  const plaqueW = (grid.width - padX * 2 - gapX * 3) / FAMILIES_PER_BOARD;
  const plaqueH = (grid.height - padY * 2 - gapY * 3) / FAMILIES_PER_BOARD;

  let buttons: Record<ButtonId, Rect>;
  if (isFlatPhone) {
    // 2x2 grid in lower-left corner strictly below y = 185 CSS px on 568x320 (pixels 0.822 -> y >= 225) & 740x360.
    const lx = 8;
    const lw = leftGap - 16;
    const bgap = 6;
    const bw = Math.floor((lw - bgap) / 2);
    const bh = 56;
    const by = 232;
    buttons = {
      undo: { x: lx, y: by, width: bw, height: bh },
      shuffle: { x: lx + bw + bgap, y: by, width: bw, height: bh },
      hint: { x: lx, y: by + bh + bgap, width: bw, height: bh },
      submit: { x: lx + bw + bgap, y: by + bh + bgap, width: bw, height: bh },
    };
  } else {
    // Single column of four spacious buttons below the banker's lamp on desktop/tablet.
    const lx = 8;
    const bw = leftGap - 16;
    const bgap = 6;
    const bh = 38;
    const by = H - 8 - (4 * bh + 3 * bgap);
    buttons = {
      undo: { x: lx, y: by, width: bw, height: bh },
      shuffle: { x: lx, y: by + (bh + bgap), width: bw, height: bh },
      hint: { x: lx, y: by + 2 * (bh + bgap), width: bw, height: bh },
      submit: { x: lx, y: by + 3 * (bh + bgap), width: bw, height: bh },
    };
  }
  const nextBtn: Rect = {
    x: 8,
    y: H - 64,
    width: Math.max(120, leftGap - 16),
    height: 54,
  };
  const field = [
    tray.x, tray.y,
    tray.x + tray.width, tray.y,
    tray.x + tray.width, tray.y + tray.height,
    tray.x, tray.y + tray.height,
  ];
  return {
    width: W,
    height: H,
    wide: true,
    headerBar,
    sealBar,
    tray,
    grid,
    padX,
    padY,
    gapX,
    gapY,
    plaqueW,
    plaqueH,
    buttons,
    nextBtn,
    field,
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });

/** Hit-test exact plaque boxes first, then nearest plaque within gap reach. Shared by 2D and 3D. */
export function plaqueSlotAt(layout: Layout, solvedRows: number, remainingCount: number, x: number, y: number): number {
  for (let i = 0; i < remainingCount; i++) {
    const r = slotRect(layout, solvedRows, i);
    if (inside(r, x, y)) return i;
  }
  let best = -1;
  let bestDist = Infinity;
  const maxGap = Math.max(layout.gapX, layout.gapY) * 0.6;
  for (let i = 0; i < remainingCount; i++) {
    const r = slotRect(layout, solvedRows, i);
    const dx = x < r.x ? r.x - x : x > r.x + r.width ? x - (r.x + r.width) : 0;
    const dy = y < r.y ? r.y - y : y > r.y + r.height ? y - (r.y + r.height) : 0;
    if (dx <= maxGap && dy <= maxGap) {
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  return best;
}
