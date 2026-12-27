/**
 * 2D autumn guild-hall view of La foire aux noisettes: walnut desk, forest baize mat,
 * carved wooden harvest crates (with brass corners & acorn emblems) vs cracked slate-blue
 * soaked crates (with raindrop notches), brass opponent pip ledger, bevelled ivory cards
 * with distinct acorn/oak-leaf pips, reveal animation, pass-and-play curtain, and final tally.
 * Zero per-frame object allocations: all colours, option structs and polygon buffers are hoisted.
 */
import type { Rect } from '../../core/contract';
import { hex, withAlpha } from '../../gl/color';
import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import { readable } from '../../gl/readable';
import type { CircleOptions, Color, RectOptions, Renderer, TextOptions } from '../../gl/types';
import type { ButtonId, Layout } from './layout';
import {
  activeCrates, currentCrateValue, HAND_SIZE, isCardAvailable, isComplete,
  type State, sumOf, type TurnRecord,
} from './rules';
import { signed, texts } from './texts';

export interface RevealAnim {
  readonly card0: number;
  readonly card1: number;
  readonly crateSum: number;
  readonly winner: 0 | 1 | -1;
  /** Elapsed seconds since simultaneous reveal started. */
  t: number;
}

export type CursorTarget =
  | { readonly kind: 'card'; readonly index: number }
  | { readonly kind: 'button'; readonly id: ButtonId }
  | { readonly kind: 'pass' };

export interface View2DState {
  readonly state: State;
  readonly phase: 'pick' | 'pass' | 'pick1' | 'pass0';
  readonly selectedCard: number;
  readonly dragging: { readonly card: number; readonly x: number; readonly y: number } | null;
  readonly hoverCard: number;
  readonly hintLow: number;
  readonly hintHigh: number;
  readonly cursor: CursorTarget;
  readonly keyboard: boolean;
  readonly downButton: ButtonId | null;
  readonly downPass: boolean;
  readonly undoEnabled: boolean;
  readonly confirmEnabled: boolean;
  readonly hintEnabled: boolean;
  readonly confirmLabel: string;
  readonly hintLabel: string;
  readonly preState: State | null;
  readonly reveal: RevealAnim | null;
  readonly ended: boolean;
  readonly endMessage: string;
}

export const C = {
  roomDay: hex(0x4b2b18),
  roomNight: hex(0x23140b),
  plank: withAlpha(hex(0x140a04), 0.25),
  wood: hex(0x6c4226),
  woodLight: hex(0x9a653d),
  woodDark: hex(0x3a2110),
  feltDay: hex(0x2d4a36),
  feltNight: hex(0x1f3526),
  lampDay: withAlpha(hex(0xf8dc9e), 0.14),
  lampNight: withAlpha(hex(0xf2c678), 0.14),
  gold: hex(0xd1a447),
  goldSoft: withAlpha(hex(0xd1a447), 0.25),
  goldDim: withAlpha(hex(0xd1a447), 0.55),
  brassLight: hex(0xebd084),
  ivory: hex(0xf6eedb),
  ivoryShade: hex(0xd5c4a1),
  ivoryBack: hex(0x23384a),
  ivoryBackInner: hex(0x345169),
  ink: hex(0x1d130b),
  inkSoft: hex(0x523b26),
  slate: hex(0x324756),
  slateLight: hex(0x5d7a8e),
  slateEdge: hex(0x1a2630),
  raindrop: hex(0xb8d9ee),
  crateGood: hex(0x7e4c23),
  crateGoodLight: hex(0xa97240),
  crateGoodEdge: hex(0x40240f),
  crateGoodInk: hex(0xfff4dd),
  crateBadInk: hex(0xeef6fc),
  crateZero: hex(0x4d463c),
  crateZeroEdge: hex(0x2a251f),
  acornCap: hex(0x5d3515),
  acornBody: hex(0xb8862b),
  leafInk: hex(0x334e62),
  leafBody: hex(0x5e8299),
  spentBg: hex(0x23392a),
  spentEdge: hex(0x3d5c45),
  spentInk: hex(0x9fb8a5),
  hintGlow: hex(0x57d69b),
  hintBg: withAlpha(hex(0x57d69b), 0.2),
  focusLine: hex(0xfff4d4),
  focusHalo: withAlpha(hex(0x100804), 0.78),
  winBg: hex(0x235f3a),
  loseBg: hex(0x4f351f),
  shadow: withAlpha(hex(0x060b07), 0.42),
  veil: withAlpha(hex(0x120b07), 0.52),
  panelRule: withAlpha(hex(0xc99c41), 0.36),
  pedestalDay: hex(0x223b2a),
  pedestalNight: hex(0x182b1e),
  labelLight: hex(0xf8eedb),
  amberText: hex(0xf4d284),
} as const;

// Hoisted option constants (zero per-frame allocation).
const TXT_CENTER_BOLD: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const TXT_LEFT_BOLD: TextOptions = { align: 'left', baseline: 'middle', weight: 'bold' };
const TXT_CENTER_LABEL: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };
const TXT_RIGHT_BOLD: TextOptions = { align: 'right', baseline: 'middle', weight: 'bold' };

const OPT_R2: RectOptions = { radius: 2 };
const OPT_R3: RectOptions = { radius: 3 };
const OPT_R4: RectOptions = { radius: 4 };
const OPT_R5: RectOptions = { radius: 5 };
const OPT_R6: RectOptions = { radius: 6 };
const OPT_R8: RectOptions = { radius: 8 };
const OPT_R10: RectOptions = { radius: 10 };
const OPT_HALO: CircleOptions = { halo: true };
const OPT_STROKE_1: RectOptions = { radius: 4, stroke: 1.2 };
const OPT_STROKE_2: RectOptions = { radius: 5, stroke: 2 };
const OPT_STROKE_3: RectOptions = { radius: 6, stroke: 3 };
const OPT_STROKE_HALO: RectOptions = { radius: 7, stroke: 5.2 };
const OPT_STROKE_PANEL: RectOptions = { radius: 10, stroke: 2.2 };
const OPT_ICON_STROKE: CircleOptions = { stroke: 1.9 };

const rectOptCache = new Map<string, RectOptions>();
function getRectOpt(radius: number, rotation = 0, stroke = 0): RectOptions {
  const key = `${radius.toFixed(1)}:${rotation.toFixed(2)}:${stroke.toFixed(1)}`;
  let found = rectOptCache.get(key);
  if (!found) {
    found = stroke > 0
      ? (rotation !== 0 ? { radius, rotation, stroke } : { radius, stroke })
      : (rotation !== 0 ? { radius, rotation } : { radius });
    rectOptCache.set(key, found);
  }
  return found;
}

const polyPool: number[][] = [];
let polyCursor = 0;
function allocPoly(len: number): number[] {
  const existing = polyPool[polyCursor];
  if (existing && existing.length === len) {
    polyCursor++;
    return existing;
  }
  const fresh = new Array<number>(len);
  polyPool[polyCursor++] = fresh;
  return fresh;
}

export function beginFrame2D(): void {
  polyCursor = 0;
}

/** Draws a crisp brass acorn (high cards 7..12 & harvest crates) — shape differs from leaf! */
export function drawAcornIcon(r: Renderer, cx: number, cy: number, size: number, body: Color, cap: Color): void {
  r.circle(cx, cy + size * 0.14, size * 0.34, body);
  r.rect(cx - size * 0.38, cy - size * 0.24, size * 0.76, size * 0.3, cap, OPT_R3);
  r.line(cx, cy - size * 0.24, cx + size * 0.08, cy - size * 0.44, Math.max(1.2, size * 0.12), cap);
  r.circle(cx - size * 0.12, cy + size * 0.1, size * 0.09, C.brassLight);
}

/** Draws a crisp oak-leaf diamond (low cards 1..6) — distinct in greyscale! */
export function drawLeafIcon(r: Renderer, cx: number, cy: number, size: number, fill: Color, vein: Color): void {
  const pts = allocPoly(8);
  pts[0] = cx;
  pts[1] = cy - size * 0.44;
  pts[2] = cx + size * 0.32;
  pts[3] = cy - size * 0.02;
  pts[4] = cx;
  pts[5] = cy + size * 0.38;
  pts[6] = cx - size * 0.32;
  pts[7] = cy - size * 0.02;
  r.poly(pts, fill);
  r.line(cx, cy - size * 0.32, cx, cy + size * 0.48, Math.max(1, size * 0.1), vein);
}

/** Draws a raindrop emblem for rain-soaked negative crates (never colour alone). */
export function drawRaindrop(r: Renderer, cx: number, cy: number, size: number, color: Color): void {
  const pts = allocPoly(6);
  pts[0] = cx;
  pts[1] = cy - size * 0.48;
  pts[2] = cx + size * 0.34;
  pts[3] = cy + size * 0.12;
  pts[4] = cx - size * 0.34;
  pts[5] = cy + size * 0.12;
  r.poly(pts, color);
  r.circle(cx, cy + size * 0.14, size * 0.32, color);
}

/** Draws a bevelled ivory playing card (1..12) with bold numeral and acorn/leaf pip. */
export function drawBidCard2D(
  r: Renderer,
  rect: Rect,
  value: number,
  selected = false,
  hinted = false,
  focused = false,
  tilt = 0,
  lift = 0,
): void {
  const x = rect.x;
  const y = rect.y - lift;
  const w = rect.width;
  const h = rect.height;
  const opt = getRectOpt(5, tilt, 0);
  const innerOpt = getRectOpt(4, tilt, 0);

  if (hinted) {
    r.rect(x - 2, y - 2, w + 4, h + 4, C.hintBg, OPT_R6);
    r.rect(x - 2, y - 2, w + 4, h + 4, C.hintGlow, OPT_STROKE_3);
  }
  r.rect(x + 1.5, y + 3 + lift * 0.5, w, h, C.shadow, opt);
  r.rect(x, y, w, h, selected ? C.gold : C.ivoryShade, opt);
  r.rect(x + 1.5, y + 1.5, w - 3, h - 3, C.ivory, innerOpt);
  if (selected) r.rect(x + 0.5, y + 0.5, w - 1, h - 1, C.brassLight, OPT_STROKE_2);

  const high = value >= 7;
  const numSize = Math.max(readable(r, 12.6), Math.min(22, h * 0.36, w * 0.44));
  r.text(String(value), x + w / 2, y + h * 0.34, numSize, C.ink, TXT_CENTER_BOLD);

  const iconSize = Math.min(w * 0.42, h * 0.34, 22);
  if (high) drawAcornIcon(r, x + w / 2, y + h * 0.72, iconSize, C.acornBody, C.acornCap);
  else drawLeafIcon(r, x + w / 2, y + h * 0.72, iconSize, C.leafBody, C.leafInk);

  if (focused) {
    r.rect(x - 2, y - 2, w + 4, h + 4, C.focusHalo, OPT_STROKE_HALO);
    r.rect(x - 1, y - 1, w + 2, h + 2, C.focusLine, OPT_STROKE_2);
  }
}

/** Draws a spent card slot (quiet recessed felt with diagonal notch). */
function drawSpentSlot2D(r: Renderer, rect: Rect, value: number, focused: boolean): void {
  r.rect(rect.x, rect.y, rect.width, rect.height, C.spentBg, OPT_R5);
  r.rect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2, C.spentEdge, OPT_STROKE_1);
  r.line(rect.x + 8, rect.y + rect.height - 8, rect.x + rect.width - 8, rect.y + 8, 1.2, C.spentEdge);
  r.text(String(value), rect.x + rect.width / 2, rect.y + rect.height / 2, readable(r, 12.2), C.spentInk, TXT_CENTER_LABEL);
  if (focused) {
    r.rect(rect.x - 1, rect.y - 1, rect.width + 2, rect.height + 2, C.focusHalo, OPT_STROKE_HALO);
    r.rect(rect.x, rect.y, rect.width, rect.height, C.focusLine, OPT_STROKE_2);
  }
}

/** Draws a hidden card back (navy geometric diamond + brass trim). */
function drawCardBack2D(r: Renderer, rect: Rect, label?: string): void {
  const { x, y, width: w, height: h } = rect;
  r.rect(x + 1.5, y + 3, w, h, C.shadow, OPT_R5);
  r.rect(x, y, w, h, C.ivory, OPT_R5);
  r.rect(x + 3, y + 3, w - 6, h - 6, C.ivoryBack, OPT_R3);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const pts = allocPoly(8);
  const rx = Math.min(w * 0.28, 16);
  const ry = Math.min(h * 0.28, 18);
  pts[0] = cx;
  pts[1] = cy - ry;
  pts[2] = cx + rx;
  pts[3] = cy;
  pts[4] = cx;
  pts[5] = cy + ry;
  pts[6] = cx - rx;
  pts[7] = cy;
  r.poly(pts, C.ivoryBackInner);
  r.rect(x + 5, y + 5, w - 10, h - 10, C.goldDim, OPT_STROKE_1);
  if (label) {
    const br = Math.max(12, readable(r, 12.2) * 0.92);
    r.circle(cx, cy, br, C.ivory);
    r.circle(cx, cy, br, C.gold, OPT_ICON_STROKE);
    r.text(label, cx, cy, readable(r, 12.4), C.ink, TXT_CENTER_BOLD);
  }
}

/** Draws the central crate plaque (carved wood for positive, cracked slate for negative). */
function drawCrateFace2D(r: Renderer, rect: Rect, crateValue: number, rolledCount: number): void {
  const { x, y, width: w, height: h } = rect;
  const isGood = crateValue > 0;
  const isBad = crateValue < 0;

  r.rect(x + 2, y + 4, w, h, C.shadow, OPT_R8);
  r.rect(x, y, w, h, isGood ? C.crateGoodEdge : isBad ? C.slateEdge : C.crateZeroEdge, OPT_R8);
  r.rect(x + 2, y + 2, w - 4, h - 4, isGood ? C.crateGood : isBad ? C.slate : C.crateZero, OPT_R6);

  if (isGood) {
    // Wooden crate slats + brass corner brackets.
    r.line(x + 6, y + h * 0.34, x + w - 6, y + h * 0.34, 1.5, C.crateGoodEdge);
    r.line(x + 6, y + h * 0.68, x + w - 6, y + h * 0.68, 1.5, C.crateGoodEdge);
    r.rect(x + 5, y + 4, w - 10, 3, C.crateGoodLight, OPT_R2);
    const pin = 7;
    r.rect(x + 4, y + 4, pin, pin, C.gold, OPT_R2);
    r.rect(x + w - 4 - pin, y + 4, pin, pin, C.gold, OPT_R2);
    r.rect(x + 4, y + h - 4 - pin, pin, pin, C.gold, OPT_R2);
    r.rect(x + w - 4 - pin, y + h - 4 - pin, pin, pin, C.gold, OPT_R2);
  } else if (isBad) {
    // Cracked slate diagonal fissures + raindrop band.
    r.line(x + w * 0.14, y + 8, x + w * 0.28, y + h * 0.44, 1.8, C.slateEdge);
    r.line(x + w * 0.28, y + h * 0.44, x + w * 0.2, y + h * 0.72, 1.5, C.slateEdge);
    r.line(x + w * 0.86, y + 10, x + w * 0.74, y + h * 0.48, 1.6, C.slateEdge);
    r.rect(x + 6, y + 4, w - 12, 2.5, C.slateLight, OPT_R2);
  }

  const ink = isGood ? C.crateGoodInk : isBad ? C.crateBadInk : C.ivory;
  const valSize = Math.max(readable(r, 22), Math.min(34, h * 0.42));
  const labelSize = readable(r, 12.2);
  const cx = x + w / 2;

  r.text(signed(crateValue), cx + 10, y + h * 0.44, valSize, ink, TXT_CENTER_BOLD);
  if (isGood) drawAcornIcon(r, cx - valSize * 1.15, y + h * 0.43, Math.min(24, h * 0.28), C.brassLight, C.crateGoodEdge);
  else if (isBad) drawRaindrop(r, cx - valSize * 1.15, y + h * 0.43, Math.min(22, h * 0.26), C.raindrop);
  else r.circle(cx - valSize * 1.15, y + h * 0.43, 7, C.ivory, OPT_ICON_STROKE);

  const subText = rolledCount > 1
    ? `${isGood ? texts.crateGood : isBad ? texts.crateBad : texts.crateZero} (${rolledCount})`
    : (isGood ? texts.crateGood : isBad ? texts.crateBad : texts.crateZero);
  r.text(subText, cx, y + h * 0.78, labelSize, ink, TXT_CENTER_LABEL);
}

/** Draws the three score badges (player, turn/lead, opponent). */
export function drawScoreBadges2D(r: Renderer, layout: Layout, state: State): void {
  const isDuo = state.mode === 'duo';
  const minSize = readable(r, 12.2);
  const valSize = Math.max(readable(r, 15), 17);
  const drawOne = (rect: Rect, label: string, value: string, strong: boolean) => {
    const cy = drawButton(r, rect, strong ? 'strong' : 'ready', false, false, 8);
    const ink = inkOf(r.theme, strong ? 'strong' : 'ready');
    const soft = faceOf(r.theme, strong ? 'strong' : 'ready').ink;
    const cx = rect.x + rect.width / 2;
    r.text(label, cx, cy - rect.height * 0.19, minSize, soft, TXT_CENTER_LABEL);
    r.text(value, cx, cy + rect.height * 0.18, valSize, ink, TXT_CENTER_BOLD);
  };
  const margin = state.score0 - state.score1;
  drawOne(layout.scoreLeft, isDuo ? texts.sideP1 : texts.sideYou, signed(state.score0), margin > 0);
  const turnLabel = layout.scoreCenter.width < 110
    ? texts.turnShort(Math.min(HAND_SIZE, state.turn + 1), HAND_SIZE)
    : `${texts.turnWord} ${texts.turnShort(Math.min(HAND_SIZE, state.turn + 1), HAND_SIZE)}`;
  drawOne(layout.scoreCenter, turnLabel, signed(margin), false);
  drawOne(layout.scoreRight, isDuo ? texts.sideP2 : texts.sideBot, signed(state.score1), margin < 0);
}

/** Formats the latest two-player duel result from saved history. */
export function duoResultText(record: TurnRecord): string {
  if (record.winner === -1) return texts.duoTie(record.card0, record.card1);
  const pts = signed(record.crateSum);
  return record.winner === 0
    ? texts.duoWin0(record.card0, record.card1, pts)
    : texts.duoWin1(record.card0, record.card1, pts);
}

/** Draws the public opponent card pips (1..12). Only revealed turns mark them spent. */
export function drawOpponentPips2D(
  r: Renderer,
  layout: Layout,
  state: State,
  phase: View2DState['phase'],
): void {
  const minSize = readable(r, 12.2);
  const usedMask = phase === 'pick1' ? state.usedMask0 : state.usedMask1;
  for (let i = 0; i < HAND_SIZE; i++) {
    const rect = layout.oppPips[i];
    const card = i + 1;
    const avail = isCardAvailable(usedMask, card);
    if (avail) {
      r.rect(rect.x, rect.y, rect.width, rect.height, C.gold, OPT_R4);
      r.rect(rect.x + 1.2, rect.y + 1.2, rect.width - 2.4, rect.height - 2.4, C.ivory, OPT_R3);
      r.text(String(card), rect.x + rect.width / 2, rect.y + rect.height / 2, minSize, C.ink, TXT_CENTER_BOLD);
    } else {
      r.rect(rect.x, rect.y, rect.width, rect.height, C.spentBg, OPT_R4);
      r.rect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2, C.spentEdge, OPT_STROKE_1);
      r.line(rect.x + 4, rect.y + rect.height - 4, rect.x + rect.width - 4, rect.y + 4, 1, C.spentEdge);
      r.text(String(card), rect.x + rect.width / 2, rect.y + rect.height / 2, minSize, C.spentInk, TXT_CENTER_LABEL);
    }
  }
}

/** Draws the three action buttons, using shared `drawUndo` for Undo. */
export function drawButtons2D(r: Renderer, layout: Layout, view: View2DState): void {
  const minSize = readable(r, 12.2);
  const most = readable(r, 15);
  const isFocused = (id: ButtonId) => view.keyboard && view.cursor.kind === 'button' && view.cursor.id === id;

  const ub = layout.buttons.undo;
  const undoLook = view.undoEnabled ? 'ready' : 'flat';
  const undoRatio = r.measureText(texts.buttons.undo, 1, TXT_CENTER_BOLD) + 1.3;
  const undoSize = Math.max(minSize, Math.min(most, (ub.width - 14) / Math.max(1, undoRatio)));
  drawUndo(r, ub, undoLook, view.downButton === 'undo', isFocused('undo'), undoSize, 10, texts.buttons.undo);

  const cb = layout.buttons.confirm;
  const confirmLook = view.confirmEnabled ? 'strong' : 'flat';
  const ccy = drawButton(r, cb, confirmLook, view.downButton === 'confirm', isFocused('confirm'), 10);
  const cInk = inkOf(r.theme, confirmLook);
  const cSize = Math.max(minSize, Math.min(most, (most * (cb.width - 16)) / Math.max(1, r.measureText(view.confirmLabel, most, TXT_CENTER_BOLD))));
  r.text(view.confirmLabel, cb.x + cb.width / 2, ccy, cSize, cInk, TXT_CENTER_BOLD);

  const hb = layout.buttons.hint;
  const hintLook = view.hintEnabled ? 'ready' : 'flat';
  const hcy = drawButton(r, hb, hintLook, view.downButton === 'hint', isFocused('hint'), 10);
  const hInk = inkOf(r.theme, hintLook);
  const hSize = Math.max(minSize, Math.min(most, (most * (hb.width - 16)) / Math.max(1, r.measureText(view.hintLabel, most, TXT_CENTER_BOLD))));
  r.text(view.hintLabel, hb.x + hb.width / 2, hcy, hSize, hInk, TXT_CENTER_BOLD);
}

/** Draws the pass-and-play privacy curtain hiding Seat 0's hand before Seat 1 takes the phone. */
export function drawPassCurtain2D(r: Renderer, layout: Layout, view: View2DState): void {
  const { x, y, width, height } = layout.tableBox;
  r.rect(x, y, width, height, C.feltNight, OPT_R8);
  r.rect(x + 6, y + 6, width - 12, height - 12, C.gold, OPT_STROKE_PANEL);
  const cx = x + width / 2;
  const cy = y + height * 0.34;
  const isReturn = view.phase === 'pass0';
  const last = isReturn ? view.state.history[view.state.history.length - 1] : undefined;
  const body = last ? duoResultText(last) : (isReturn ? texts.passReturnBody : texts.passBody);
  const bodyBase = readable(r, 13);
  const bodyMin = readable(r, 12.2);
  const bodySize = Math.max(bodyMin, Math.min(bodyBase, (bodyBase * (width - 28)) / Math.max(1, r.measureText(body, bodyBase, TXT_CENTER_LABEL))));
  r.text(isReturn ? texts.passReturnTitle : texts.passTitle, cx, cy, Math.max(readable(r, 18), 20), C.ivory, TXT_CENTER_BOLD);
  r.text(body, cx, cy + 28, bodySize, C.amberText, TXT_CENTER_LABEL);

  const pb = layout.passButton;
  const focused = view.keyboard && view.cursor.kind === 'pass';
  const pcy = drawButton(r, pb, 'strong', view.downPass, focused, 10);
  r.text(texts.passConfirm, pb.x + pb.width / 2, pcy, readable(r, 15), inkOf(r.theme, 'strong'), TXT_CENTER_BOLD);
}

/** Draws the final 12-turn summary ledger on crisp ivory paper. */
export function drawSummary2D(r: Renderer, layout: Layout, state: State, endMessage: string): void {
  const pw = Math.min(340, layout.width - 20);
  const ph = Math.min(350, layout.height - 28);
  const px = Math.round((layout.width - pw) / 2);
  const py = Math.round((layout.height - ph) / 2);

  r.rect(0, 0, layout.width, layout.height, C.veil);
  r.rect(px + 3, py + 4, pw, ph, C.shadow, OPT_R10);
  r.rect(px, py, pw, ph, C.ivory, OPT_R10);
  r.rect(px, py, pw, ph, C.gold, OPT_STROKE_PANEL);

  const minSize = readable(r, 12.2);
  r.text(texts.summaryTitle, px + pw / 2, py + 22, Math.max(readable(r, 15), 16), C.ink, TXT_CENTER_BOLD);
  r.line(px + 14, py + 38, px + pw - 14, py + 38, 1.2, C.gold);

  const colW = (pw - 36) / 2;
  const rowStep = Math.max(26, Math.floor((ph - 122) / 6));
  const y0 = py + 56;
  for (let i = 0; i < 6; i++) {
    const ry = y0 + i * rowStep;
    const hLeft = state.history[i];
    const hRight = state.history[i + 6];
    if (hLeft) drawHistoryRow(r, px + 14, ry, colW, hLeft, minSize);
    if (hRight) drawHistoryRow(r, px + 22 + colW, ry, colW, hRight, minSize);
    if (i < 5) {
      r.line(px + 14, ry + rowStep * 0.5, px + 14 + colW, ry + rowStep * 0.5, 0.7, C.panelRule);
      r.line(px + 22 + colW, ry + rowStep * 0.5, px + 22 + 2 * colW, ry + rowStep * 0.5, 0.7, C.panelRule);
    }
  }

  const footY = py + ph - 48;
  const won = state.score0 > state.score1;
  r.rect(px + 14, footY, pw - 28, 36, won ? C.winBg : C.loseBg, OPT_R6);
  const fText = endMessage.length > 36 ? `${texts.totalLabel} : ${signed(state.score0)} / ${signed(state.score1)}` : endMessage;
  r.text(fText, px + pw / 2, footY + 18, Math.max(minSize, 13.5), C.labelLight, TXT_CENTER_BOLD);
}

function drawHistoryRow(r: Renderer, x: number, y: number, w: number, h: TurnRecord, size: number): void {
  const tag = h.winner === 0 ? '▸' : h.winner === 1 ? '◂' : '=';
  r.text(`${signed(h.crateSum)} ${tag}`, x, y, size, C.ink, TXT_LEFT_BOLD);
  r.text(`${h.card0}/${h.card1}`, x + w, y, size, C.inkSoft, TXT_RIGHT_BOLD);
}

/** Full 2D frame. */
export function drawScene2D(r: Renderer, layout: Layout, view: View2DState): void {
  beginFrame2D();
  const dark = r.theme.dark;
  const calm = r.reducedMotion;
  const { state, phase, selectedCard, dragging, hoverCard, hintLow, hintHigh, cursor, keyboard, reveal, ended } = view;

  r.clear(dark ? C.roomNight : C.roomDay);
  for (let y = 42; y < layout.height; y += 42) r.line(0, y, layout.width, y, 1, C.plank);

  const tb = layout.tableBox;
  r.rect(tb.x + 2, tb.y + 4, tb.width, tb.height, C.shadow, OPT_R10);
  r.rect(tb.x, tb.y, tb.width, tb.height, C.woodDark, OPT_R10);
  r.rect(tb.x + 3, tb.y + 3, tb.width - 6, tb.height - 6, C.wood, OPT_R8);
  r.rect(tb.x + 6, tb.y + 5, tb.width - 12, 2.5, C.woodLight, OPT_R2);
  r.rect(tb.x + 6, tb.y + 6, tb.width - 12, tb.height - 12, dark ? C.feltNight : C.feltDay, OPT_R6);
  r.circle(tb.x + tb.width * 0.48, tb.y + tb.height * 0.36, Math.max(tb.width, tb.height) * 0.65, dark ? C.lampNight : C.lampDay, OPT_HALO);
  r.rect(tb.x + 8, tb.y + 8, tb.width - 16, tb.height - 16, C.goldSoft, OPT_STROKE_1);

  drawScoreBadges2D(r, layout, state);

  if ((phase === 'pass' || (phase === 'pass0' && !reveal)) && !ended) {
    drawPassCurtain2D(r, layout, view);
    drawButtons2D(r, layout, view);
    return;
  }

  drawOpponentPips2D(r, layout, state, phase);

  // Crate deck (left).
  const leftCrates = Math.max(0, HAND_SIZE - state.turn);
  if (leftCrates > 0) drawCardBack2D(r, layout.deckBox, String(leftCrates));
  else r.rect(layout.deckBox.x, layout.deckBox.y, layout.deckBox.width, layout.deckBox.height, C.goldSoft, OPT_STROKE_1);

  // Active central crate plaque.
  const active = activeCrates(state);
  const crateVal = reveal ? reveal.crateSum : currentCrateValue(state);
  if (active.length > 0 || reveal) {
    drawCrateFace2D(r, layout.crateBox, crateVal, active.length || 1);
  }

  // Rollover stack (right).
  const rollSum = sumOf(state.rollover);
  const rb = layout.rolloverBox;
  r.rect(rb.x, rb.y, rb.width, rb.height, dark ? C.pedestalNight : C.pedestalDay, OPT_R6);
  r.rect(rb.x + 1, rb.y + 1, rb.width - 2, rb.height - 2, state.rollover.length > 0 ? C.gold : C.spentEdge, OPT_STROKE_1);
  if (state.rollover.length > 0) {
    r.text(texts.rollLabel, rb.x + rb.width / 2, rb.y + 16, readable(r, 12.2), C.amberText, TXT_CENTER_LABEL);
    r.text(signed(rollSum), rb.x + rb.width / 2, rb.y + rb.height * 0.62, readable(r, 18), C.ivory, TXT_CENTER_BOLD);
  } else {
    const last = state.history[state.history.length - 1];
    r.text(texts.histLabel, rb.x + rb.width / 2, rb.y + 16, readable(r, 12.2), C.spentInk, TXT_CENTER_LABEL);
    r.text(last ? `${last.card0}/${last.card1}` : '—', rb.x + rb.width / 2, rb.y + rb.height * 0.62, readable(r, 13), C.ivory, TXT_CENTER_LABEL);
  }

  // Duelist pedestals.
  const drawPedestal = (rect: Rect) => {
    r.rect(rect.x, rect.y, rect.width, rect.height, dark ? C.pedestalNight : C.pedestalDay, OPT_R6);
    r.rect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2, C.goldDim, OPT_STROKE_1);
  };
  drawPedestal(layout.myPedestal);
  drawPedestal(layout.oppPedestal);

  const flipLift = reveal && !calm ? Math.sin(Math.min(1, reveal.t / 0.36) * Math.PI) * 10 : 0;
  if (reveal) {
    drawBidCard2D(r, layout.myPedestal, reveal.card0, reveal.winner === 0, false, false, -0.02, flipLift);
    drawBidCard2D(r, layout.oppPedestal, reveal.card1, reveal.winner === 1, false, false, 0.02, flipLift);
    const arrow = reveal.winner === 0 ? '▸' : reveal.winner === 1 ? '◂' : '=';
    r.text(arrow, layout.vsBox.x + layout.vsBox.width / 2, layout.vsBox.y + layout.vsBox.height / 2, readable(r, 20), C.brassLight, TXT_CENTER_BOLD);
  } else {
    if (selectedCard > 0) drawBidCard2D(r, layout.myPedestal, selectedCard, true, false, false, -0.02, 2);
    else if (phase === 'pick1') drawCardBack2D(r, layout.myPedestal);
    if (!isComplete(state)) {
      if (state.mode !== 'duo' || phase === 'pick1') drawCardBack2D(r, layout.oppPedestal);
    }
    if (!layout.flatPhone) {
      r.text(texts.vsLabel, layout.vsBox.x + layout.vsBox.width / 2, layout.vsBox.y + layout.vsBox.height / 2, readable(r, 12.2), C.amberText, TXT_CENTER_LABEL);
    }
  }

  // Active player's hand (2 x 6). Hidden during duo reveal so P2 never sees P1's next hand.
  if (state.mode !== 'duo' || !reveal) {
    const activeMask = phase === 'pick1' ? state.usedMask1 : state.usedMask0;
    for (let i = 0; i < HAND_SIZE; i++) {
      const rect = layout.handCards[i];
      const card = i + 1;
      const avail = isCardAvailable(activeMask, card);
      const focused = keyboard && cursor.kind === 'card' && cursor.index === i;
      if (!avail) {
        drawSpentSlot2D(r, rect, card, focused);
        continue;
      }
      if (dragging && dragging.card === card) {
        drawSpentSlot2D(r, rect, card, false);
        continue;
      }
      const sel = selectedCard === card;
      const hov = hoverCard === i && !sel;
      const hint = hintLow > 0 && card >= hintLow && card <= hintHigh;
      drawBidCard2D(r, rect, card, sel, hint, focused, 0, sel ? 4 : hov ? 2 : 0);
    }
  }

  drawButtons2D(r, layout, view);

  if (dragging) {
    const dRect: Rect = {
      x: dragging.x - layout.handCards[0].width / 2,
      y: dragging.y - layout.handCards[0].height / 2,
      width: layout.handCards[0].width,
      height: layout.handCards[0].height,
    };
    drawBidCard2D(r, dRect, dragging.card, true, false, false, 0.04, 8);
  }

  if (ended) drawSummary2D(r, layout, state, view.endMessage);
}
