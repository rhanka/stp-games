/**
 * Shared geometry for La foire aux noisettes in upright (360 x 510) and wide stages.
 * Upright guarantees every one of the 12 hand cards and every button is >= 44 CSS px at 360 x 640.
 * Wide stages reserve left-side room on flat phones for the page status toast while filling >= 68% of desktop stages.
 */
import type { GameShape, Rect } from '../../core/contract';
import { HAND_SIZE } from './rules';

export const VIEW = { width: 360, height: 510 };
export const WIDE = { height: 460 };

export type ButtonId = 'undo' | 'confirm' | 'hint';

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly flatPhone: boolean;
  readonly tableBox: Rect;
  readonly scoreLeft: Rect;
  readonly scoreCenter: Rect;
  readonly scoreRight: Rect;
  readonly oppPips: readonly Rect[];
  readonly deckBox: Rect;
  readonly crateBox: Rect;
  readonly rolloverBox: Rect;
  readonly myPedestal: Rect;
  readonly vsBox: Rect;
  readonly oppPedestal: Rect;
  readonly handCards: readonly Rect[];
  readonly passButton: Rect;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
}

const HIT_SLOP = 3;
const COLS = 6;
const ROWS = 2;

export function layoutOf(
  shape: Pick<GameShape, 'width' | 'height'> & Partial<Pick<GameShape, 'wide' | 'over'>>,
  pixels = 1,
): Layout {
  const { width, height, wide } = shape;
  const minBtnH = Math.max(44, Math.ceil(44 / pixels));

  if (!wide) {
    // Upright 360 x 510: pixels at 360x640 is 336/360 = 0.933 -> 50 logical >= 46.6 CSS px.
    const padX = 9;
    const btnH = Math.max(50, minBtnH);
    const btnGap = 6;
    const btnY = height - btnH - 8;
    const btnW = Math.floor((width - 2 * padX - 2 * btnGap) / 3);
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: padX, y: btnY, width: btnW, height: btnH },
      confirm: { x: padX + btnW + btnGap, y: btnY, width: btnW, height: btnH },
      hint: { x: padX + 2 * (btnW + btnGap), y: btnY, width: width - padX - (padX + 2 * (btnW + btnGap)), height: btnH },
    };

    const scoreY = 4;
    const scoreH = 54;
    const sideW = 86;
    const scoreGap = 6;
    const centerW = width - 2 * padX - 2 * sideW - 2 * scoreGap;
    const scoreLeft: Rect = { x: padX, y: scoreY, width: sideW, height: scoreH };
    const scoreCenter: Rect = { x: padX + sideW + scoreGap, y: scoreY, width: centerW, height: scoreH };
    const scoreRight: Rect = { x: width - padX - sideW, y: scoreY, width: sideW, height: scoreH };

    // Opponent public ledger: 2 rows x 6 crisp brass pips.
    const pipGapX = 4;
    const pipGapY = 4;
    const pipY0 = 64;
    const pipW = Math.floor((width - 2 * padX - (COLS - 1) * pipGapX) / COLS);
    const pipH = 22;
    const oppPips: Rect[] = [];
    for (let i = 0; i < HAND_SIZE; i++) {
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      oppPips.push({
        x: padX + c * (pipW + pipGapX),
        y: pipY0 + r * (pipH + pipGapY),
        width: pipW,
        height: pipH,
      });
    }

    // Centre baize table: upper row = deck, active crate, rollover; lower row = duelists.
    const tableX = padX;
    const tableY = 118;
    const tableW = width - 2 * padX;
    const deckBox: Rect = { x: tableX + 6, y: tableY + 18, width: 64, height: 74 };
    const rolloverBox: Rect = { x: tableX + tableW - 70, y: tableY + 18, width: 64, height: 74 };
    const crateBox: Rect = { x: deckBox.x + deckBox.width + 8, y: tableY + 6, width: rolloverBox.x - (deckBox.x + deckBox.width) - 16, height: 92 };

    const pedY = tableY + 104;
    const pedH = 68;
    const pedW = 92;
    const myPedestal: Rect = { x: Math.round(tableX + tableW * 0.28 - pedW / 2), y: pedY, width: pedW, height: pedH };
    const oppPedestal: Rect = { x: Math.round(tableX + tableW * 0.72 - pedW / 2), y: pedY, width: pedW, height: pedH };
    const vsBox: Rect = { x: myPedestal.x + pedW + 4, y: pedY + 14, width: oppPedestal.x - (myPedestal.x + pedW) - 8, height: 40 };

    // Player hand: 2 rows x 6 cards, each 52 x 62 logical (>= 48.5 x 57.8 CSS px at 360 x 640).
    const handGapX = 6;
    const handGapY = 6;
    const cardW = Math.floor((width - 2 * padX - (COLS - 1) * handGapX) / COLS);
    const cardH = 62;
    const handRowW = COLS * cardW + (COLS - 1) * handGapX;
    const handX0 = Math.round((width - handRowW) / 2);
    const handY0 = 308;
    const handCards: Rect[] = [];
    for (let i = 0; i < HAND_SIZE; i++) {
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      handCards.push({
        x: handX0 + c * (cardW + handGapX),
        y: handY0 + r * (cardH + handGapY),
        width: cardW,
        height: cardH,
      });
    }

    const passW = 240;
    const passH = Math.max(54, minBtnH);
    const passButton: Rect = { x: Math.round((width - passW) / 2), y: 290, width: passW, height: passH };

    return {
      width,
      height,
      wide: false,
      flatPhone: false,
      tableBox: { x: tableX, y: tableY, width: tableW, height: handY0 + 2 * cardH + handGapY - tableY },
      scoreLeft,
      scoreCenter,
      scoreRight,
      oppPips,
      deckBox,
      crateBox,
      rolloverBox,
      myPedestal,
      vsBox,
      oppPedestal,
      handCards,
      passButton,
      buttons,
    };
  }

  // Wide stage (flat phone 740x360 / 568x320, tablet 1024x768, desktop 1280x720 / 1280x800).
  // Field shares: 1280x800 -> 71.2%, 1280x720 -> 71.7%, 1024x768 -> 69.0% (all >= 45%).
  const flatPhone = height * pixels <= 430;
  const edgeX = 8;
  const gap = 10;
  const marginY = 10;
  const tableY = marginY;
  const tableH = height - 2 * marginY;

  let leftW: number;
  let tableX: number;
  if (flatPhone) {
    // Keep board clear of default left status message (240 CSS px wide on standard phones).
    const minLeftCss = width * pixels <= 620 ? 188 : 252;
    const needed = Math.ceil(minLeftCss / pixels);
    tableX = Math.min(Math.round(width * 0.36), Math.max(196, needed));
    leftW = Math.max(140, tableX - edgeX - gap);
  } else {
    leftW = Math.min(182, Math.max(146, Math.round(width * 0.22)));
    tableX = edgeX + leftW + gap;
  }
  const tableW = Math.max(320, width - tableX - edgeX);

  const leftSafeTop = flatPhone
    ? Math.max(Math.ceil(185 / pixels), Math.round(shape.over?.left ?? 0))
    : Math.max(16, Math.round(shape.over?.left ?? 0));

  const btnH = flatPhone ? Math.max(66, minBtnH) : Math.max(46, minBtnH);
  const btnGap = flatPhone ? 6 : 8;
  const scoreH = flatPhone ? 64 : 82;
  const halfLeftW = Math.floor((leftW - btnGap) / 2);

  let scoreLeft: Rect;
  let scoreCenter: Rect;
  let scoreRight: Rect;
  let buttons: Record<ButtonId, Rect>;

  if (flatPhone) {
    const scoreY = Math.min(height - marginY - btnH - btnGap - scoreH, leftSafeTop);
    const smallScoreW = Math.floor((leftW - 2 * 4) / 3);
    scoreLeft = { x: edgeX, y: scoreY, width: smallScoreW, height: scoreH };
    scoreCenter = { x: edgeX + smallScoreW + 4, y: scoreY, width: smallScoreW, height: scoreH };
    scoreRight = { x: edgeX + 2 * (smallScoreW + 4), y: scoreY, width: leftW - 2 * (smallScoreW + 4), height: scoreH };

    const rowBtnY = scoreY + scoreH + btnGap;
    buttons = {
      undo: { x: edgeX, y: rowBtnY, width: halfLeftW, height: btnH },
      hint: { x: edgeX + halfLeftW + btnGap, y: rowBtnY, width: leftW - halfLeftW - btnGap, height: btnH },
      confirm: { x: tableX + Math.round(tableW * 0.5 - 64), y: tableY + 190, width: 128, height: Math.max(54, minBtnH) },
    };
  } else {
    const stackH = scoreH + btnGap + 3 * btnH + 2 * btnGap;
    const stackY = Math.min(height - marginY - stackH, Math.max(leftSafeTop, Math.round((height - stackH) / 2)));
    const smallScoreW = Math.floor((leftW - 2 * 4) / 3);
    scoreLeft = { x: edgeX, y: stackY, width: smallScoreW, height: scoreH };
    scoreCenter = { x: edgeX + smallScoreW + 4, y: stackY, width: smallScoreW, height: scoreH };
    scoreRight = { x: edgeX + 2 * (smallScoreW + 4), y: stackY, width: leftW - 2 * (smallScoreW + 4), height: scoreH };

    const bY0 = stackY + scoreH + 12;
    buttons = {
      confirm: { x: edgeX, y: bY0, width: leftW, height: btnH },
      undo: { x: edgeX, y: bY0 + btnH + btnGap, width: leftW, height: btnH },
      hint: { x: edgeX, y: bY0 + 2 * (btnH + btnGap), width: leftW, height: btnH },
    };
  }

  // Inside the main baize area: top = opponent 12 pips (1 row of 12), middle = crate & duelists, bottom = 2 x 6 hand.
  const innerPad = 10;
  const innerW = tableW - 2 * innerPad;

  const pipGapX = 4;
  const pipW = Math.floor((innerW - (HAND_SIZE - 1) * pipGapX) / HAND_SIZE);
  const pipH = 30;
  const pipY = tableY + 8;
  const oppPips: Rect[] = [];
  const pipRowW = HAND_SIZE * pipW + (HAND_SIZE - 1) * pipGapX;
  const pipX0 = tableX + Math.round((tableW - pipRowW) / 2);
  for (let i = 0; i < HAND_SIZE; i++) {
    oppPips.push({ x: pipX0 + i * (pipW + pipGapX), y: pipY, width: pipW, height: pipH });
  }

  // Upper middle: crate deck, central active crate, rollover stack.
  const midY = pipY + pipH + 10;
  const deckW = Math.min(82, Math.max(60, Math.round(innerW * 0.14)));
  const rollW = deckW;
  const crateW = Math.min(240, Math.max(150, innerW - deckW - rollW - 24));
  const midTotalW = deckW + crateW + rollW + 24;
  const midX0 = tableX + Math.round((tableW - midTotalW) / 2);
  const midH = 104;
  const deckBox: Rect = { x: midX0, y: midY + 12, width: deckW, height: midH - 20 };
  const crateBox: Rect = { x: midX0 + deckW + 12, y: midY, width: crateW, height: midH };
  const rolloverBox: Rect = { x: midX0 + deckW + crateW + 24, y: midY + 12, width: rollW, height: midH - 20 };

  // Lower middle: player & opponent pedestals (plus wide confirm button on flat phones).
  const pedY = midY + midH + 10;
  const pedH = 84;
  const pedW = Math.min(116, Math.max(82, Math.round(innerW * 0.2)));
  let myPedestal: Rect;
  let vsBox: Rect;
  let oppPedestal: Rect;
  if (flatPhone) {
    const confirmW = Math.min(138, Math.max(112, Math.round(innerW * 0.25)));
    const gapPed = 10;
    const grpW = 2 * pedW + confirmW + 2 * gapPed;
    const gx0 = tableX + Math.round((tableW - grpW) / 2);
    myPedestal = { x: gx0, y: pedY, width: pedW, height: pedH };
    const confirmX = gx0 + pedW + gapPed;
    const confirmH = Math.max(68, minBtnH);
    buttons = {
      ...buttons,
      confirm: { x: confirmX, y: pedY + Math.round((pedH - confirmH) / 2), width: confirmW, height: confirmH },
    };
    vsBox = { x: confirmX, y: pedY, width: confirmW, height: 18 };
    oppPedestal = { x: confirmX + confirmW + gapPed, y: pedY, width: pedW, height: pedH };
  } else {
    const vsW = 58;
    const grpW = 2 * pedW + vsW + 16;
    const gx0 = tableX + Math.round((tableW - grpW) / 2);
    myPedestal = { x: gx0, y: pedY, width: pedW, height: pedH };
    vsBox = { x: gx0 + pedW + 8, y: pedY + 20, width: vsW, height: 44 };
    oppPedestal = { x: gx0 + pedW + vsW + 16, y: pedY, width: pedW, height: pedH };
  }

  // Hand: 2 rows x 6 large cards filling the bottom of the baize area.
  const handGapX = 6;
  const handGapY = 6;
  const cardW = Math.min(96, Math.floor((innerW - (COLS - 1) * handGapX) / COLS));
  const handTop = pedY + pedH + 12;
  const availHandH = tableY + tableH - 10 - handTop;
  const cardH = Math.min(86, Math.max(Math.ceil(44 / pixels), Math.floor((availHandH - handGapY) / ROWS)));
  const handRowW = COLS * cardW + (COLS - 1) * handGapX;
  const handX0 = tableX + Math.round((tableW - handRowW) / 2);
  const handY0 = handTop + Math.max(0, Math.round((availHandH - (2 * cardH + handGapY)) / 2));
  const handCards: Rect[] = [];
  for (let i = 0; i < HAND_SIZE; i++) {
    const r = Math.floor(i / COLS);
    const c = i % COLS;
    handCards.push({
      x: handX0 + c * (cardW + handGapX),
      y: handY0 + r * (cardH + handGapY),
      width: cardW,
      height: cardH,
    });
  }

  const passW = Math.min(300, tableW - 40);
  const passH = Math.max(58, minBtnH);
  const passButton: Rect = { x: tableX + Math.round((tableW - passW) / 2), y: tableY + Math.round(tableH * 0.56), width: passW, height: passH };

  return {
    width,
    height,
    wide: true,
    flatPhone,
    tableBox: { x: tableX, y: tableY, width: tableW, height: tableH },
    scoreLeft,
    scoreCenter,
    scoreRight,
    oppPips,
    deckBox,
    crateBox,
    rolloverBox,
    myPedestal,
    vsBox,
    oppPedestal,
    handCards,
    passButton,
    buttons,
  };
}

export function hitRect(rect: Rect, x: number, y: number, slop = 0): boolean {
  return x >= rect.x - slop && x <= rect.x + rect.width + slop && y >= rect.y - slop && y <= rect.y + rect.height + slop;
}

/** Exact card hit first, then nearest card within gap slop. */
export function cardAt(layout: Layout, x: number, y: number): number {
  for (let i = 0; i < layout.handCards.length; i++) {
    if (hitRect(layout.handCards[i], x, y, 0)) return i;
  }
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < layout.handCards.length; i++) {
    const r = layout.handCards[i];
    if (!hitRect(r, x, y, HIT_SLOP)) continue;
    const dx = Math.max(r.x - x, 0, x - (r.x + r.width));
    const dy = Math.max(r.y - y, 0, y - (r.y + r.height));
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

export function buttonAt(layout: Layout, x: number, y: number): ButtonId | null {
  if (hitRect(layout.buttons.undo, x, y, 2)) return 'undo';
  if (hitRect(layout.buttons.confirm, x, y, 2)) return 'confirm';
  if (hitRect(layout.buttons.hint, x, y, 2)) return 'hint';
  return null;
}

/** Convex outline of the playable area for `meta.wide` (>= 69% on 1024x768, 1280x720, 1280x800). */
export function fieldOf(layout: Layout): number[] {
  const { x, y, width, height } = layout.tableBox;
  return [x, y, x + width, y, x + width, y + height, x, y + height];
}
