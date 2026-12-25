/**
 * 2D salon view of Cinq fois cinq: green baize, walnut rail, real linen cards, brass plates,
 * live row/column preview on hover or cursor, celebration lift, and end-of-round ten-line table.
 * All drawing option objects and colours are cached at module level.
 */
import { hex, mix, withAlpha } from '../../gl/color';
import { drawButton, drawUndo, inkOf } from '../../gl/ivory';
import { readable } from '../../gl/readable';
import type { CircleOptions, Color, RectOptions, Renderer, TextOptions } from '../../gl/types';
import { type Card, rankOf, suitOf } from '../../patience/cards';
import { rankLabel } from '../../patience/names';
import {
  drawBackPrint, drawBelt, drawFigure, drawFrame, drawLinen, drawPaper, drawPip,
  INDEX, inkOf as cardInkOf, PICTURE, pipsOf, type Print,
} from '../../patience/realFaces';
import { SALON } from '../../patience/salon';
import type { ButtonId, Layout } from './layout';
import {
  CELLS, colOf, currentCard, GRID, LEVEL_CONFIG, type LinePreview,
  type LineScore, linePreview, previewCards, remainingCount, rowOf, scoreAllLines,
  type State, totalScore,
} from './rules';
import { texts } from './texts';

export interface Flight2D {
  readonly card: Card;
  readonly square: number;
  readonly fromX: number;
  readonly fromY: number;
  /** 0..1 progress. */
  t: number;
}

export interface Wave2D {
  /** Line index 0..9. */
  readonly line: number;
  /** Elapsed seconds since the line was completed. */
  t: number;
}

export interface View2DState {
  readonly state: State;
  readonly hoverSquare: number;
  readonly hintSquare: number;
  readonly cursorSquare: number;
  readonly cursorButton: ButtonId | null;
  readonly keyboard: boolean;
  readonly dragging: { readonly card: Card; readonly x: number; readonly y: number } | null;
  readonly undoEnabled: boolean;
  readonly hintEnabled: boolean;
  readonly undoPressed: boolean;
  readonly hintPressed: boolean;
  readonly undoLabel: string;
  readonly hintLabel: string;
  readonly flight: Flight2D | null;
  readonly waves: readonly Wave2D[];
  readonly ended: boolean;
  readonly won: boolean;
}

// Palette derived from SALON so 2D matches the 3D salon table by day and evening.
const C = {
  roomDay: hex(0x3a2a1f),
  roomNight: hex(0x160f0b),
  wood: SALON.table.edge,
  woodLight: mix(SALON.table.edge, hex(0xb57b4a), 0.35),
  woodDark: mix(SALON.table.edge, hex(0x090503), 0.55),
  feltDay: SALON.table.felt,
  feltNight: mix(SALON.table.felt, hex(0x091610), 0.25),
  lampWarm: withAlpha(hex(0xf8dc9e), 0.14),
  lampWarmNight: withAlpha(hex(0xf4c878), 0.16),
  gold: SALON.mark,
  goldDim: withAlpha(SALON.mark, 0.55),
  goldSoft: withAlpha(SALON.mark, 0.24),
  brassLight: hex(0xe8c775),
  brassMid: hex(0xc99c41),
  brassDark: hex(0x7a561a),
  brassEdge: hex(0x4b330c),
  brassInk: hex(0x1c1208),
  brassMuted: hex(0x3d2809),
  paper: SALON.card.paper,
  paperShade: mix(SALON.card.paper, hex(0x1a120a), 0.12),
  ivoryInk: hex(0x1b120b),
  ivoryMuted: hex(0x5a4531),
  focusLine: hex(0xfff4d4),
  focusHalo: withAlpha(hex(0x120b05), 0.7),
  hintGlow: hex(0x54d39c),
  hintBg: withAlpha(hex(0x54d39c), 0.22),
  shadow: withAlpha(hex(0x040907), 0.42),
  shadowSoft: withAlpha(hex(0x040907), 0.24),
  labelLight: hex(0xf6ecda),
  winBadge: hex(0x1f6e44),
  endBadge: hex(0x5f4321),
} as const;

// Fixed option objects (never allocated inside frame loops).
const TXT_CENTER_BOLD: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const TXT_LEFT_BOLD: TextOptions = { align: 'left', baseline: 'middle', weight: 'bold' };
const TXT_RIGHT_BOLD: TextOptions = { align: 'right', baseline: 'middle', weight: 'bold' };
const TXT_CENTER_TITLE: TextOptions = { align: 'center', baseline: 'middle', weight: 'title' };
const TXT_CENTER_LABEL: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };
const TXT_LEFT_LABEL: TextOptions = { align: 'left', baseline: 'middle', weight: 'label' };
const TXT_CARD_MEASURE: Pick<TextOptions, 'weight'> = { weight: 'title' };

const OPT_R2: RectOptions = { radius: 2 };
const OPT_R4: RectOptions = { radius: 4 };
const OPT_R5: RectOptions = { radius: 5 };
const OPT_R6: RectOptions = { radius: 6 };
const OPT_R8: RectOptions = { radius: 8 };
const OPT_R10: RectOptions = { radius: 10 };
const OPT_HALO: CircleOptions = { halo: true };
const OPT_GOLD_STROKE: RectOptions = { radius: 5, stroke: 1.3 };
const OPT_GOLD_BOLD: RectOptions = { radius: 5, stroke: 2.6 };
const OPT_HINT_STROKE: RectOptions = { radius: 6, stroke: 3.2 };
const OPT_HINT_HALO: RectOptions = { radius: 7, stroke: 5.5 };
const OPT_FOCUS_LINE: RectOptions = { radius: 6, stroke: 2.8 };
const OPT_FOCUS_HALO: RectOptions = { radius: 7, stroke: 5.2 };
const OPT_PLATE_STROKE: RectOptions = { radius: 4, stroke: 1.2 };
const OPT_ICON_STROKE: CircleOptions = { stroke: 2 };
const OPT_PANEL_STROKE: RectOptions = { radius: 10, stroke: 2.4 };

const rectOptCache = new Map<string, RectOptions>();
const circleOptCache = new Map<string, CircleOptions>();
const getRectOpt = (radius: number, rotation: number, stroke: number): RectOptions => {
  const key = `${radius.toFixed(1)}:${rotation.toFixed(2)}:${stroke.toFixed(1)}`;
  let found = rectOptCache.get(key);
  if (!found) {
    found = stroke > 0
      ? (rotation !== 0 ? { radius, rotation, stroke } : { radius, stroke })
      : (rotation !== 0 ? { radius, rotation } : { radius });
    rectOptCache.set(key, found);
  }
  return found;
};
const getCircleOpt = (stroke: number): CircleOptions => {
  const key = stroke.toFixed(1);
  let found = circleOptCache.get(key);
  if (!found) {
    found = { stroke };
    circleOptCache.set(key, found);
  }
  return found;
};

/** Small deterministic hand-laid tilt for placed cards (radians). */
export function cardTiltOf(square: number, card: Card): number {
  const h = ((square * 31 + card * 17) % 11) - 5;
  return h * 0.0085;
}

/** Vertical lift for a card in a celebrating completed line. */
export function cardWaveLift(waves: readonly Wave2D[], square: number): number {
  if (waves.length === 0) return 0;
  const r = rowOf(square);
  const c = colOf(square);
  let lift = 0;
  for (let i = 0; i < waves.length; i++) {
    const wave = waves[i];
    const idx = wave.line === r ? c : wave.line === GRID + c ? r : -1;
    if (idx < 0) continue;
    const local = wave.t - idx * 0.065;
    if (local <= 0 || local >= 0.42) continue;
    const s = Math.sin((local / 0.42) * Math.PI);
    if (s > lift) lift = s;
  }
  return lift;
}

type Pen2D = Pick<Print<null>, 'circle' | 'rect' | 'line' | 'poly' | 'word' | 'measure'> & { readonly theme: null };

function makePen(r: Renderer, cx: number, cy: number, sx: number, sy: number): Pen2D {
  const s = Math.min(sx, sy);
  return {
    theme: null,
    circle(x, y, radius, color, options) {
      if (options?.stroke) r.circle(cx + x * s, cy + y * s, radius * s, color, getCircleOpt(Math.max(0.5, options.stroke * s)));
      else r.circle(cx + x * s, cy + y * s, radius * s, color);
    },
    rect(x, y, w, h, color, options) {
      const rr = options?.radius ? options.radius * s : 0;
      const st = options?.stroke ? Math.max(0.4, options.stroke * s) : 0;
      const rot = options?.rotation ?? 0;
      if (rr || st || rot) r.rect(cx + x * sx, cy + y * sy, w * sx, h * sy, color, getRectOpt(rr, rot, st));
      else r.rect(cx + x * sx, cy + y * sy, w * sx, h * sy, color);
    },
    line(x1, y1, x2, y2, width, color) {
      r.line(cx + x1 * s, cy + y1 * s, cx + x2 * s, cy + y2 * s, Math.max(0.45, width * s), color);
    },
    poly(points, color) {
      const out = new Array<number>(points.length);
      for (let i = 0; i < points.length; i += 2) {
        out[i] = cx + points[i] * s;
        out[i + 1] = cy + points[i + 1] * s;
      }
      r.poly(out, color);
    },
    measure(word, size) {
      return r.measureText(word, size * s, TXT_CARD_MEASURE) / s;
    },
    word(word, x, y, size, color) {
      r.text(word, cx + x * s, cy + y * s, size * s, color, TXT_CENTER_TITLE);
    },
  };
}

/** Draws a real salon linen card face (reusing patience/realFaces.ts) inside x, y, w, h. */
export function drawCardFace2D(r: Renderer, card: Card, x: number, y: number, w: number, h: number, tilt = 0, shadow = true): void {
  const rank = rankOf(card);
  const suit = suitOf(card);
  const ink = cardInkOf(suit);
  const label = rankLabel(rank);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const sx = w / 48;
  const sy = h / 70;
  const s = Math.min(sx, sy);

  if (shadow) r.rect(x + 2, y + 3, w, h, C.shadow, getRectOpt(5 * s, tilt, 0));

  r.rect(x, y, w, h, C.paperShade, getRectOpt(4 * s, tilt, 0));
  r.rect(x + 0.8, y + 0.8, w - 1.6, h - 1.6, C.paper, getRectOpt(3.5 * s, tilt, 0));
  if (w >= 46 && h >= 56 && tilt === 0) {
    drawLinen(makePen(r, cx, cy, sx, sy), withAlpha(C.paperShade, 0.25));
  }

  // Large readable index (rank + suit) at the top, always >= 12.2 CSS px.
  const idxSize = Math.max(readable(r, 12.6), Math.min(h * 0.3, w * 0.36));
  const topY = y + idxSize * 0.56 + 2;
  r.text(label, x + w * 0.12, topY, idxSize, ink, TXT_LEFT_BOLD);
  const pipSize = Math.max(readable(r, 12.2) * 0.92, Math.min(w, h) * 0.28);
  const pipPen = makePen(r, cx, cy, s, s);
  drawPip(pipPen, suit, INDEX.suit * 0.92, -35 + (topY - y) / s, pipSize / s, ink);

  // Lower body: court figure or standard pips from realFaces.ts.
  if (w >= 42 && h >= 52) {
    const bodyCy = cy + h * 0.1;
    const bodyPen = makePen(r, cx, bodyCy, s * 0.92, s * 0.92);
    if (rank > 10) {
      const figScale = Math.min(s * 0.82 * (h / (w * 1.15)), s * 0.95);
      const fPen = makePen(r, cx, y + h - 4, figScale, figScale);
      drawFrame(fPen);
      drawFigure(fPen, rank, suit);
      drawBelt(fPen);
    } else if (rank === 1) {
      drawPip(bodyPen, suit, 0, 2, 29, ink);
      drawPip(bodyPen, suit, 0, 2.5, 11.5, C.paper);
      drawPip(bodyPen, suit, 0, 2.5, 8.2, ink);
    } else {
      const pips = pipsOf(rank, suit);
      for (let i = 0; i < pips.length; i++) {
        const p = pips[i];
        drawPip(bodyPen, suit, p.x * 0.92, (p.y - PICTURE.y) * 0.72 + 2, p.size * 0.95, p.paper ? C.paper : ink, p.turned);
      }
    }
  } else {
    const smallPen = makePen(r, cx, cy + h * 0.12, s, s);
    drawPip(smallPen, suit, 0, 0, 24, ink);
  }
}

/** Draws a real salon navy compass-rose card back. */
function drawCardBack2D(r: Renderer, x: number, y: number, w: number, h: number): void {
  const pen = makePen(r, x + w / 2, y + h / 2, w / 48, h / 70);
  r.rect(x + 2, y + 3, w, h, C.shadow, OPT_R5);
  drawPaper(pen);
  drawBackPrint(pen);
}

/** Draws a small bevelled brass plate with dark bronze rim and corner rivets. */
function drawBrassPlate(r: Renderer, x: number, y: number, w: number, h: number, highlight: boolean, scored: boolean): void {
  r.rect(x + 1, y + 2, w, h, C.shadowSoft, OPT_R4);
  r.rect(x, y, w, h, C.brassEdge, OPT_R4);
  r.rect(x + 1.2, y + 1.2, w - 2.4, h - 2.4, highlight ? C.brassLight : scored ? C.brassMid : mix(C.brassMid, C.brassDark, 0.35), OPT_R4);
  r.rect(x + 3, y + 2.2, w - 6, 1.8, withAlpha(C.focusLine, highlight ? 0.65 : 0.32), OPT_R2);
  if (highlight) r.rect(x, y, w, h, C.focusLine, OPT_PLATE_STROKE);
  r.circle(x + 4, y + 4, 1.1, C.brassEdge);
  r.circle(x + w - 4, y + 4, 1.1, C.brassEdge);
  r.circle(x + 4, y + h - 4, 1.1, C.brassEdge);
  r.circle(x + w - 4, y + h - 4, 1.1, C.brassEdge);
}

function drawFittedText(r: Renderer, text: string, cx: number, cy: number, maxW: number, wanted: number, color: Color, opts: TextOptions): void {
  const minSize = readable(r, 12.2);
  let size = Math.max(wanted, minSize);
  const measured = r.measureText(text, size, opts);
  if (measured > maxW && maxW > 0) size = Math.max(minSize * 0.96, (size * maxW) / measured);
  r.text(text, cx, cy, size, color, opts);
}

function drawPlateContent(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  score: LineScore,
  preview: LinePreview | null,
  verticalPlate: boolean,
): void {
  const cx = x + w / 2;
  const maxW = w - 6;
  const baseSize = readable(r, 12.2);
  if (preview && !preview.complete) {
    const nowLabel = texts.lineNow[preview.now];
    const bestLabel = texts.lineNow[preview.best];
    drawBrassPlate(r, x, y, w, h, true, false);
    if (verticalPlate) {
      drawFittedText(r, nowLabel, cx, y + h * 0.3, maxW, baseSize, C.brassInk, TXT_CENTER_BOLD);
      if (preview.now !== preview.best) drawFittedText(r, `→${bestLabel}`, cx, y + h * 0.72, maxW, baseSize, C.brassMuted, TXT_CENTER_LABEL);
    } else {
      drawFittedText(r, nowLabel, cx, y + h * 0.31, maxW, baseSize, C.brassInk, TXT_CENTER_BOLD);
      if (preview.now !== preview.best) drawFittedText(r, `→ ${bestLabel}`, cx, y + h * 0.69, maxW, baseSize, C.brassMuted, TXT_CENTER_LABEL);
    }
    return;
  }
  drawBrassPlate(r, x, y, w, h, false, score.complete && score.points > 0);
  if (!score.complete) {
    const label = score.figure !== 'none' ? texts.lineNow[score.figure] : '·';
    drawFittedText(r, label, cx, y + h * 0.5, maxW, baseSize, score.figure !== 'none' ? C.brassInk : C.brassMuted, TXT_CENTER_BOLD);
    return;
  }
  drawFittedText(r, texts.shortFigures[score.figure], cx, y + h * 0.3, maxW, baseSize, C.brassInk, TXT_CENTER_LABEL);
  drawFittedText(r, score.points > 0 ? `+${score.points}` : '0', cx, y + h * 0.71, maxW, Math.max(baseSize, 13.5), C.brassInk, TXT_CENTER_BOLD);
}

/** Draws the salon wood frame, baize cloth, warm lamp pool and 25 thin gold squares. */
function drawTable2D(r: Renderer, layout: Layout): void {
  const dark = r.theme.dark;
  r.clear(dark ? C.roomNight : C.roomDay);

  const tb = layout.tableBox;
  r.rect(tb.x + 3, tb.y + 4, tb.width, tb.height, C.shadow, OPT_R10);
  r.rect(tb.x, tb.y, tb.width, tb.height, C.woodDark, OPT_R10);
  r.rect(tb.x + 2, tb.y + 2, tb.width - 4, tb.height - 4, C.wood, OPT_R8);
  r.rect(tb.x + 4, tb.y + 3, tb.width - 8, 3, C.woodLight, OPT_R2);

  const fx = tb.x + 6;
  const fy = tb.y + 6;
  const fw = tb.width - 12;
  const fh = tb.height - 12;
  r.rect(fx, fy, fw, fh, dark ? C.feltNight : C.feltDay, OPT_R6);
  r.circle(fx + fw * 0.42, fy + fh * 0.38, Math.max(fw, fh) * 0.72, dark ? C.lampWarmNight : C.lampWarm, OPT_HALO);
  r.rect(fx + 3, fy + 3, fw - 6, fh - 6, C.goldSoft, OPT_GOLD_STROKE);

  for (let sq = 0; sq < CELLS; sq++) {
    const rect = layout.squares[sq];
    r.rect(rect.x, rect.y, rect.width, rect.height, C.goldDim, OPT_GOLD_STROKE);
    r.line(rect.x + 4, rect.y + 4, rect.x + 9, rect.y + 4, 1, C.goldSoft);
    r.line(rect.x + rect.width - 9, rect.y + rect.height - 4, rect.x + rect.width - 4, rect.y + rect.height - 4, 1, C.goldSoft);
  }
}

export function drawButtons2D(r: Renderer, layout: Layout, view: View2DState): void {
  const most = readable(r, 15.5);
  const k = most / 15.5;
  const undoLook = view.undoEnabled ? 'ready' : 'flat';
  const hintLook = view.hintEnabled ? 'ready' : 'flat';

  drawUndo(r, layout.buttons.undo, undoLook, view.undoPressed, view.keyboard && view.cursorButton === 'undo', most, undefined, view.undoLabel);

  const hb = layout.buttons.hint;
  const cy = drawButton(r, hb, hintLook, view.hintPressed, view.keyboard && view.cursorButton === 'hint');
  const ink = inkOf(r.theme, hintLook);
  const icon = 22 * k;
  const size = Math.max(
    readable(r, 12.6),
    Math.min(most, (most * (hb.width - 16 - icon)) / Math.max(1, r.measureText(view.hintLabel, most, TXT_CENTER_BOLD))),
  );
  const tw = r.measureText(view.hintLabel, size, TXT_CENTER_BOLD);
  const left = hb.x + (hb.width - icon - tw) / 2;
  r.text(view.hintLabel, left + icon, cy, size, ink, TXT_LEFT_BOLD);
  const cx = left + 9 * k;
  r.circle(cx, cy - 2 * k, 6 * k, ink, OPT_ICON_STROKE);
  r.line(cx, cy + 4 * k, cx, cy + 5.5 * k, 4.5 * k, ink);
  r.line(cx - 2 * k, cy + 8.5 * k, cx + 2 * k, cy + 8.5 * k, 1.8 * k, ink);
}

/** Draws the brass plates, live hover preview and score box. */
export function drawPlatesOverlay(
  r: Renderer,
  layout: Layout,
  scores: readonly LineScore[],
  rowPrev: LinePreview | null,
  colPrev: LinePreview | null,
  activeRow: number,
  activeCol: number,
  score: number,
  target: number,
): void {
  for (let row = 0; row < GRID; row++) {
    const p = layout.rowPlates[row];
    drawPlateContent(r, p.x, p.y, p.width, p.height, scores[row], row === activeRow ? rowPrev : null, false);
  }
  for (let col = 0; col < GRID; col++) {
    const p = layout.colPlates[col];
    drawPlateContent(r, p.x, p.y, p.width, p.height, scores[GRID + col], col === activeCol ? colPrev : null, true);
  }
  const sb = layout.scoreBox;
  drawBrassPlate(r, sb.x, sb.y, sb.width, sb.height, score >= target, score >= target);
  drawFittedText(r, texts.totalLabel, sb.x + sb.width / 2, sb.y + sb.height * 0.3, sb.width - 8, readable(r, 12.2), C.brassMuted, TXT_CENTER_LABEL);
  drawFittedText(r, texts.scoreLabel(score, target), sb.x + sb.width / 2, sb.y + sb.height * 0.68, sb.width - 8, readable(r, 13.5), C.brassInk, TXT_CENTER_BOLD);
}

/** Draws the end-of-round ten-line summary table on high-contrast ivory paper. */
export function drawSummaryTable(r: Renderer, layout: Layout, state: State, won: boolean): void {
  const scores = scoreAllLines(state.grid);
  const total = totalScore(state.grid);
  const target = LEVEL_CONFIG[state.level].target;
  const pw = Math.max(250, Math.min(340, layout.width - 20));
  const ph = Math.max(248, Math.min(320, layout.height - 28));
  const px = Math.round((layout.width - pw) / 2);
  const py = Math.round((layout.height - ph) / 2);

  r.rect(0, 0, layout.width, layout.height, withAlpha(C.roomNight, 0.45));
  r.rect(px + 3, py + 4, pw, ph, C.shadow, OPT_R10);
  r.rect(px, py, pw, ph, C.paper, OPT_R10);
  r.rect(px, py, pw, ph, C.brassMid, OPT_PANEL_STROKE);

  const fTitle = Math.max(readable(r, 14), 16);
  const fRow = readable(r, 12.4);
  r.text(texts.summaryTitle, px + pw / 2, py + 22, fTitle, C.ivoryInk, TXT_CENTER_BOLD);
  r.line(px + 14, py + 38, px + pw - 14, py + 38, 1.2, C.brassMid);

  const colW = (pw - 36) / 2;
  const rowStep = Math.max(28, (ph - 108) / 5);
  const startY = py + 56;
  for (let i = 0; i < GRID; i++) {
    const ry = startY + i * rowStep;
    const ls = scores[i];
    const cs = scores[GRID + i];
    const leftX = px + 14;
    const rightX = px + 22 + colW;
    r.text(`${texts.rowShort(i)} ${texts.shortFigures[ls.figure]}`, leftX, ry, fRow, C.ivoryInk, TXT_LEFT_LABEL);
    r.text(String(ls.points), leftX + colW, ry, fRow, ls.points > 0 ? C.brassEdge : C.ivoryMuted, TXT_RIGHT_BOLD);
    r.text(`${texts.colShort(i)} ${texts.shortFigures[cs.figure]}`, rightX, ry, fRow, C.ivoryInk, TXT_LEFT_LABEL);
    r.text(String(cs.points), rightX + colW, ry, fRow, cs.points > 0 ? C.brassEdge : C.ivoryMuted, TXT_RIGHT_BOLD);
    if (i < GRID - 1) {
      r.line(leftX, ry + rowStep * 0.5, leftX + colW, ry + rowStep * 0.5, 0.8, withAlpha(C.brassMid, 0.35));
      r.line(rightX, ry + rowStep * 0.5, rightX + colW, ry + rowStep * 0.5, 0.8, withAlpha(C.brassMid, 0.35));
    }
  }

  const footY = py + ph - 36;
  r.rect(px + 14, footY - 14, pw - 28, 34, won ? C.winBadge : C.endBadge, OPT_R6);
  const summary = `${texts.totalLabel} : ${total}  ·  ${texts.targetShort} ${target}`;
  r.text(summary, px + pw / 2, footY + 3, Math.max(readable(r, 13), 14), C.labelLight, TXT_CENTER_BOLD);
}

/** Full 2D frame. */
export function drawScene2D(r: Renderer, layout: Layout, view: View2DState): void {
  const { state, hoverSquare, hintSquare, cursorSquare, cursorButton, keyboard, dragging, flight, waves, ended, won } = view;
  const calm = r.reducedMotion;
  drawTable2D(r, layout);

  const scores = scoreAllLines(state.grid);
  const total = totalScore(state.grid);
  const target = LEVEL_CONFIG[state.level].target;
  const hand = currentCard(state);
  const activeSq = !ended && hoverSquare >= 0 && state.grid[hoverSquare] < 0
    ? hoverSquare
    : !ended && keyboard && cursorButton === null && cursorSquare >= 0 && state.grid[cursorSquare] < 0
      ? cursorSquare
      : -1;
  const activeRow = activeSq >= 0 ? rowOf(activeSq) : -1;
  const activeCol = activeSq >= 0 ? colOf(activeSq) : -1;
  const rowPrev = activeSq >= 0 && hand !== null ? linePreview(state, activeRow, hand) : null;
  const colPrev = activeSq >= 0 && hand !== null ? linePreview(state, GRID + activeCol, hand) : null;

  if (activeSq >= 0) {
    const rect = layout.squares[activeSq];
    r.rect(rect.x, rect.y, rect.width, rect.height, C.goldSoft, OPT_R5);
    r.rect(rect.x, rect.y, rect.width, rect.height, C.gold, OPT_GOLD_BOLD);
  }
  if (!ended && hintSquare >= 0 && state.grid[hintSquare] < 0) {
    const rect = layout.squares[hintSquare];
    r.rect(rect.x - 1, rect.y - 1, rect.width + 2, rect.height + 2, C.hintBg, OPT_R6);
    r.rect(rect.x - 2, rect.y - 2, rect.width + 4, rect.height + 4, C.focusHalo, OPT_HINT_HALO);
    r.rect(rect.x - 1, rect.y - 1, rect.width + 2, rect.height + 2, C.hintGlow, OPT_HINT_STROKE);
  }
  if (!ended && keyboard && cursorButton === null && cursorSquare >= 0) {
    const rect = layout.squares[cursorSquare];
    r.rect(rect.x - 1, rect.y - 1, rect.width + 2, rect.height + 2, C.focusHalo, OPT_FOCUS_HALO);
    r.rect(rect.x, rect.y, rect.width, rect.height, C.focusLine, OPT_FOCUS_LINE);
  }

  for (let sq = 0; sq < CELLS; sq++) {
    const card = state.grid[sq];
    if (card < 0) continue;
    if (flight && flight.square === sq && !calm) continue;
    const rect = layout.squares[sq];
    const lift = calm ? 0 : cardWaveLift(waves, sq) * 9;
    drawCardFace2D(r, card, rect.x, rect.y - lift, rect.width, rect.height, cardTiltOf(sq, card));
  }

  if (flight && !calm) {
    const t = Math.min(1, Math.max(0, flight.t));
    const ease = 1 - (1 - t) ** 3;
    const dst = layout.squares[flight.square];
    const x = flight.fromX + (dst.x - flight.fromX) * ease;
    const y = flight.fromY + (dst.y - flight.fromY) * ease - Math.sin(t * Math.PI) * 14;
    drawCardFace2D(r, flight.card, x, y, dst.width, dst.height, cardTiltOf(flight.square, flight.card) * ease);
  }

  drawPlatesOverlay(r, layout, scores, rowPrev, colPrev, activeRow, activeCol, total, target);

  // Pack stack with count badge.
  const left = remainingCount(state);
  const pack = layout.pack;
  if (left > 0) {
    const layers = Math.min(3, Math.ceil(left / 8));
    for (let i = layers - 1; i >= 1; i--) r.rect(pack.x - i * 1.5, pack.y - i * 1.5, pack.width, pack.height, C.paperShade, OPT_R4);
    drawCardBack2D(r, pack.x, pack.y, pack.width, pack.height);
    const badgeR = Math.max(12, readable(r, 12.2) * 0.9);
    r.circle(pack.x + pack.width / 2, pack.y + pack.height / 2, badgeR, C.paper);
    r.circle(pack.x + pack.width / 2, pack.y + pack.height / 2, badgeR, C.brassMid, OPT_ICON_STROKE);
    r.text(String(left), pack.x + pack.width / 2, pack.y + pack.height / 2, readable(r, 13), C.ivoryInk, TXT_CENTER_BOLD);
  } else {
    r.rect(pack.x, pack.y, pack.width, pack.height, C.goldSoft, OPT_GOLD_STROKE);
  }

  const previews = previewCards(state);
  for (let i = 0; i < previews.length && i < layout.previews.length; i++) {
    const pr = layout.previews[i];
    drawCardFace2D(r, previews[i], pr.x, pr.y, pr.width, pr.height, 0, true);
  }
  if (layout.wide && previews.length > 0) {
    const p0 = layout.previews[0];
    r.text(texts.nextLabel, p0.x, p0.y - 8, readable(r, 12.2), C.labelLight, TXT_LEFT_LABEL);
  }

  if (hand !== null && !dragging) {
    const hr = layout.hand;
    r.rect(hr.x - 2, hr.y - 2, hr.width + 4, hr.height + 4, C.goldSoft, OPT_R6);
    drawCardFace2D(r, hand, hr.x, hr.y, hr.width, hr.height, 0, true);
  }

  drawButtons2D(r, layout, view);

  if (dragging && hand !== null) {
    const hr = layout.hand;
    drawCardFace2D(r, dragging.card, dragging.x - hr.width / 2, dragging.y - hr.height / 2, hr.width, hr.height, 0.04, true);
  }

  if (ended) drawSummaryTable(r, layout, state, won);
}
