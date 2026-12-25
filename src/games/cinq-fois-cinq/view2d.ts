/**
 * 2D salon view of Cinq fois cinq: walnut desk, framed green baize mat, real linen cards,
 * small bevelled brass plates with two pins (quiet recessed cloth slot while empty, polished when scoring),
 * crisp pip signs where a word does not fit at >= 12 px, ivory total plaque matching the page buttons,
 * and end-of-round ten-line table. All colours, option objects and polygon buffers are reused across frames.
 */
import { hex, mix, withAlpha } from '../../gl/color';
import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import { readable } from '../../gl/readable';
import type { CircleOptions, Color, Rect, RectOptions, Renderer, TextOptions } from '../../gl/types';
import { type Card, rankOf, suitOf } from '../../patience/cards';
import { rankLabel } from '../../patience/names';
import {
  drawBackPrint, drawBelt, drawFigure, drawFrame, drawLinen, drawPaper, drawPip,
  inkOf as cardInkOf, PICTURE, pipsOf, type Print,
} from '../../patience/realFaces';
import { SALON } from '../../patience/salon';
import type { ButtonId, Layout } from './layout';
import {
  CELLS, colOf, currentCard, FIGURE_POINTS, type FigureId, GRID, LEVEL_CONFIG, type LinePreview,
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

// Module-level palette constants derived from SALON (never allocated during drawing).
const C = {
  roomDay: hex(0x4c2d19),
  roomNight: hex(0x28180e),
  plankLine: withAlpha(hex(0x190e07), 0.24),
  wood: SALON.table.edge,
  woodLight: mix(SALON.table.edge, hex(0xb57b4a), 0.35),
  woodDark: mix(SALON.table.edge, hex(0x090503), 0.52),
  feltDay: SALON.table.felt,
  feltNight: mix(SALON.table.felt, hex(0x091610), 0.22),
  lampWarm: withAlpha(hex(0xf8dc9e), 0.14),
  lampWarmNight: withAlpha(hex(0xf4c878), 0.15),
  gold: SALON.mark,
  goldDim: withAlpha(SALON.mark, 0.55),
  goldSoft: withAlpha(SALON.mark, 0.22),
  goldPreviewRim: withAlpha(hex(0xe8cf8e), 0.78),
  slotOuterDay: hex(0x112a1f),
  slotInnerDay: hex(0x163628),
  slotOuterNight: hex(0x0c1e16),
  slotInnerNight: hex(0x11291e),
  zeroEdge: hex(0x3a2d1b),
  zeroFace: hex(0x2a241c),
  zeroInk: hex(0xd4c2a2),
  brassLight: hex(0xe8c775),
  brassMid: hex(0xc99c41),
  brassDark: hex(0x8e6722),
  brassEdge: hex(0x4a310a),
  brassShine: withAlpha(hex(0xfff4d4), 0.58),
  brassInk: hex(0x1c1208),
  pinDark: hex(0x4a3a22),
  pinBright: hex(0x785316),
  pinGlint: hex(0xf6e6b8),
  previewInk: hex(0xebd49c),
  previewMuted: hex(0xcbb27b),
  paper: SALON.card.paper,
  paperShade: mix(SALON.card.paper, hex(0x1a120a), 0.12),
  linen: withAlpha(mix(SALON.card.paper, hex(0x1a120a), 0.12), 0.24),
  ivoryInk: hex(0x1b120b),
  ivoryMuted: hex(0x5a4531),
  focusLine: hex(0xfff4d4),
  focusHalo: withAlpha(hex(0x120b05), 0.7),
  hintGlow: hex(0x54d39c),
  hintBg: withAlpha(hex(0x54d39c), 0.22),
  shadow: withAlpha(hex(0x040907), 0.4),
  shadowSoft: withAlpha(hex(0x040907), 0.24),
  labelLight: hex(0xf6ecda),
  winBadge: hex(0x1f6e44),
  endBadge: hex(0x5f4321),
  veilEnd: withAlpha(hex(0x140d08), 0.48),
  summaryRule: withAlpha(hex(0xc99c41), 0.35),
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
const OPT_R3: RectOptions = { radius: 3 };
const OPT_R4: RectOptions = { radius: 4 };
const OPT_R5: RectOptions = { radius: 5 };
const OPT_R6: RectOptions = { radius: 6 };
const OPT_R8: RectOptions = { radius: 8 };
const OPT_R10: RectOptions = { radius: 10 };
const OPT_HALO: CircleOptions = { halo: true };
const OPT_GOLD_STROKE: RectOptions = { radius: 5, stroke: 1.2 };
const OPT_GOLD_BOLD: RectOptions = { radius: 5, stroke: 2.6 };
const OPT_HINT_STROKE: RectOptions = { radius: 6, stroke: 3.2 };
const OPT_HINT_HALO: RectOptions = { radius: 7, stroke: 5.5 };
const OPT_FOCUS_LINE: RectOptions = { radius: 6, stroke: 2.8 };
const OPT_FOCUS_HALO: RectOptions = { radius: 7, stroke: 5.2 };
const OPT_PLATE_STROKE: RectOptions = { radius: 4, stroke: 1.4 };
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

// Reusable polygon coordinate buffers reset each frame so freshObjects stays empty.
const polyPool: number[][] = [];
let polyCursor = 0;
function allocPoly(length: number): number[] {
  const existing = polyPool[polyCursor];
  if (existing && existing.length === length) {
    polyCursor++;
    return existing;
  }
  const fresh = new Array<number>(length);
  polyPool[polyCursor++] = fresh;
  return fresh;
}

/** Resets reusable polygon buffers at the start of every 2D frame or 3D overlay frame. */
export function beginFrame2D(): void {
  polyCursor = 0;
}

// Reused pen object aimed at each card before drawing (zero closure allocation per card).
let penR: Renderer | null = null;
let penCx = 0;
let penCy = 0;
let penSx = 1;
let penSy = 1;
let penS = 1;
const sharedPen: Pick<Print<null>, 'circle' | 'rect' | 'line' | 'poly' | 'word' | 'measure'> & { readonly theme: null } = {
  theme: null,
  circle(x, y, radius, color, options) {
    if (options?.stroke) {
      penR!.circle(penCx + x * penS, penCy + y * penS, radius * penS, color, getCircleOpt(Math.max(0.5, options.stroke * penS)));
    } else {
      penR!.circle(penCx + x * penS, penCy + y * penS, radius * penS, color);
    }
  },
  rect(x, y, w, h, color, options) {
    const rr = options?.radius ? options.radius * penS : 0;
    const st = options?.stroke ? Math.max(0.4, options.stroke * penS) : 0;
    const rot = options?.rotation ?? 0;
    if (rr || st || rot) {
      penR!.rect(penCx + x * penSx, penCy + y * penSy, w * penSx, h * penSy, color, getRectOpt(rr, rot, st));
    } else {
      penR!.rect(penCx + x * penSx, penCy + y * penSy, w * penSx, h * penSy, color);
    }
  },
  line(x1, y1, x2, y2, width, color) {
    penR!.line(penCx + x1 * penS, penCy + y1 * penS, penCx + x2 * penS, penCy + y2 * penS, Math.max(0.45, width * penS), color);
  },
  poly(points, color) {
    const out = allocPoly(points.length);
    for (let i = 0; i < points.length; i += 2) {
      out[i] = penCx + points[i] * penS;
      out[i + 1] = penCy + points[i + 1] * penS;
    }
    penR!.poly(out, color);
  },
  measure(word, size) {
    return penR!.measureText(word, size * penS, TXT_CARD_MEASURE) / penS;
  },
  word(word, x, y, size, color) {
    penR!.text(word, penCx + x * penS, penCy + y * penS, size * penS, color, TXT_CENTER_TITLE);
  },
};

function aimPen(r: Renderer, cx: number, cy: number, sx: number, sy: number): typeof sharedPen {
  penR = r;
  penCx = cx;
  penCy = cy;
  penSx = sx;
  penSy = sy;
  penS = Math.min(sx, sy);
  return sharedPen;
}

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
  if (w >= 60 && h >= 72 && tilt === 0) {
    drawLinen(aimPen(r, cx, cy, sx, sy), C.linen);
  }

  // Crisp readable rank + suit index at the top, always >= 12 CSS px.
  const idxSize = Math.max(readable(r, 12.2), Math.min(h * 0.28, w * 0.34));
  const topY = y + idxSize * 0.56 + 2;
  r.text(label, x + w * 0.1, topY, idxSize, ink, TXT_LEFT_BOLD);
  const pipHeight = Math.min(w * 0.34, h * 0.25);
  drawPip(aimPen(r, x + w - pipHeight * 0.72 - 2, topY, s, s), suit, 0, 0, pipHeight / s, ink);

  // Lower body: court figure or pips on full cards, single bold suit pip on small previews.
  if (w >= 46 && h >= 54) {
    if (rank > 10) {
      const figScale = Math.min(s * 0.8 * (h / (w * 1.15)), s * 0.92);
      const fPen = aimPen(r, cx, y + h - 4, figScale, figScale);
      drawFrame(fPen);
      drawFigure(fPen, rank, suit);
      drawBelt(fPen);
    } else if (rank === 1) {
      const bPen = aimPen(r, cx, cy + h * 0.11, s * 0.9, s * 0.9);
      drawPip(bPen, suit, 0, 2, 28, ink);
      drawPip(bPen, suit, 0, 2.5, 11, C.paper);
      drawPip(bPen, suit, 0, 2.5, 7.8, ink);
    } else {
      const bPen = aimPen(r, cx, cy + h * 0.11, s * 0.9, s * 0.9);
      const pips = pipsOf(rank, suit);
      for (let i = 0; i < pips.length; i++) {
        const p = pips[i];
        drawPip(bPen, suit, p.x * 0.9, (p.y - PICTURE.y) * 0.7 + 2, p.size * 0.92, p.paper ? C.paper : ink, p.turned);
      }
    }
  } else {
    drawPip(aimPen(r, cx, cy + h * 0.15, s, s), suit, 0, 0, Math.min(w * 0.56, h * 0.4) / s, ink);
  }
}

/** The print of the back, worked out once: its trellis has some two hundred shapes. */
let backPrint: ((pen: typeof sharedPen) => void)[] | undefined;
function recordBack(): ((pen: typeof sharedPen) => void)[] {
  const parts: ((pen: typeof sharedPen) => void)[] = [];
  drawBackPrint({
    ...sharedPen,
    circle: (...args) => { parts.push((pen) => pen.circle(...args)); },
    rect: (...args) => { parts.push((pen) => pen.rect(...args)); },
    poly: (...args) => { parts.push((pen) => pen.poly(...args)); },
  });
  return parts;
}

/** Draws a real salon navy compass-rose card back. */
function drawCardBack2D(r: Renderer, x: number, y: number, w: number, h: number): void {
  const pen = aimPen(r, x + w / 2, y + h / 2, w / 48, h / 70);
  r.rect(x + 2, y + 3, w, h, C.shadow, OPT_R5);
  drawPaper(pen);
  backPrint ??= recordBack();
  for (const part of backPrint) part(pen);
}

/** Draws a crisp diamond suit emblem for one-suit and suit-straight signs. */
function drawDiamond(r: Renderer, cx: number, cy: number, rx: number, ry: number, color: Color): void {
  const pts = allocPoly(8);
  pts[0] = cx;
  pts[1] = cy - ry;
  pts[2] = cx + rx;
  pts[3] = cy;
  pts[4] = cx;
  pts[5] = cy + ry;
  pts[6] = cx - rx;
  pts[7] = cy;
  r.poly(pts, color);
}

/** Draws our own compact pip sign for a figure when its full name does not fit at >= 12 px. */
export function drawFigureSign(r: Renderer, figure: FigureId, cx: number, cy: number, size: number, color: Color): void {
  const dot = Math.max(1.8, size * 0.22);
  switch (figure) {
    case 'pair':
      r.circle(cx - size * 0.34, cy, dot, color);
      r.circle(cx + size * 0.34, cy, dot, color);
      return;
    case 'twoPairs':
      r.circle(cx - size * 0.86, cy, dot * 0.85, color);
      r.circle(cx - size * 0.42, cy, dot * 0.85, color);
      r.circle(cx + size * 0.42, cy, dot * 0.85, color);
      r.circle(cx + size * 0.86, cy, dot * 0.85, color);
      return;
    case 'three':
      r.circle(cx - size * 0.56, cy, dot * 0.92, color);
      r.circle(cx, cy, dot * 0.92, color);
      r.circle(cx + size * 0.56, cy, dot * 0.92, color);
      return;
    case 'straight': {
      const stepW = Math.max(2.6, size * 0.28);
      const gap = Math.max(1.2, size * 0.12);
      const totalW = 4 * stepW + 3 * gap;
      const base = cy + size * 0.44;
      const startX = cx - totalW / 2;
      for (let i = 0; i < 4; i++) {
        const sh = size * (0.28 + i * 0.2);
        r.rect(startX + i * (stepW + gap), base - sh, stepW, sh, color);
      }
      return;
    }
    case 'flush':
      drawDiamond(r, cx, cy, size * 0.42, size * 0.52, color);
      return;
    case 'full': {
      const d = dot * 0.8;
      const rowOff = size * 0.26;
      r.circle(cx - size * 0.48, cy - rowOff, d, color);
      r.circle(cx, cy - rowOff, d, color);
      r.circle(cx + size * 0.48, cy - rowOff, d, color);
      r.circle(cx - size * 0.26, cy + rowOff, d, color);
      r.circle(cx + size * 0.26, cy + rowOff, d, color);
      return;
    }
    case 'four': {
      const d = dot * 0.85;
      r.circle(cx - size * 0.3, cy - size * 0.26, d, color);
      r.circle(cx + size * 0.3, cy - size * 0.26, d, color);
      r.circle(cx - size * 0.3, cy + size * 0.26, d, color);
      r.circle(cx + size * 0.3, cy + size * 0.26, d, color);
      return;
    }
    case 'straightFlush': {
      const stepW = Math.max(2.4, size * 0.25);
      const gap = Math.max(1.2, size * 0.1);
      const base = cy + size * 0.44;
      const startX = cx - size * 0.78;
      for (let i = 0; i < 3; i++) {
        const sh = size * (0.3 + i * 0.24);
        r.rect(startX + i * (stepW + gap), base - sh, stepW, sh, color);
      }
      drawDiamond(r, cx + size * 0.52, cy, size * 0.32, size * 0.42, color);
      return;
    }
    default:
      return;
  }
}

/** Draws a small bevelled brass plate (or quiet inlaid cloth slot) with two metallic pins. */
function drawPlateBody(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: 'empty' | 'preview' | 'zero' | 'brass' | 'brassActive',
): void {
  const cy = y + h / 2;
  const dark = r.theme.dark;
  const pinOff = Math.max(3.6, Math.min(5, w * 0.085));

  if (kind === 'empty' || kind === 'preview') {
    r.rect(x, y, w, h, dark ? C.slotOuterNight : C.slotOuterDay, OPT_R4);
    r.rect(x + 1.5, y + 1.5, w - 3, h - 3, dark ? C.slotInnerNight : C.slotInnerDay, OPT_R3);
    if (kind === 'preview') r.rect(x + 0.5, y + 0.5, w - 1, h - 1, C.goldPreviewRim, OPT_PLATE_STROKE);
    r.circle(x + pinOff, cy, 1.35, C.pinDark);
    r.circle(x + w - pinOff, cy, 1.35, C.pinDark);
    return;
  }

  if (kind === 'zero') {
    r.rect(x + 0.5, y + 1.2, w, h, C.shadowSoft, OPT_R4);
    r.rect(x, y, w, h, C.zeroEdge, OPT_R4);
    r.rect(x + 1.4, y + 1.4, w - 2.8, h - 2.8, C.zeroFace, OPT_R3);
    r.circle(x + pinOff, cy, 1.4, C.pinDark);
    r.circle(x + w - pinOff, cy, 1.4, C.pinDark);
    return;
  }

  const active = kind === 'brassActive';
  r.rect(x + 1, y + 2, w, h, C.shadowSoft, OPT_R4);
  r.rect(x, y, w, h, C.brassEdge, OPT_R4);
  r.rect(x + 1.4, y + 1.4, w - 2.8, h - 2.8, active ? C.brassLight : C.brassMid, OPT_R3);
  r.rect(x + 3, y + 2.2, w - 6, 1.8, C.brassShine, OPT_R2);
  r.rect(x + 3, y + h - 3.6, w - 6, 1.4, C.brassDark, OPT_R2);
  if (active) r.rect(x, y, w, h, C.focusLine, OPT_PLATE_STROKE);
  r.circle(x + pinOff, cy, 1.6, C.pinBright);
  r.circle(x + pinOff - 0.4, cy - 0.4, 0.55, C.pinGlint);
  r.circle(x + w - pinOff, cy, 1.6, C.pinBright);
  r.circle(x + w - pinOff - 0.4, cy - 0.4, 0.55, C.pinGlint);
}

/** Draws a figure as its full word if it fits at >= 12 CSS px, else as our compact pip sign. */
function drawWordOrSign(
  r: Renderer,
  figure: FigureId,
  cx: number,
  cy: number,
  maxW: number,
  color: Color,
  signSize: number,
): void {
  const minSize = readable(r, 12);
  const word = texts.figures[figure];
  if (r.measureText(word, minSize, TXT_CENTER_LABEL) <= maxW) {
    r.text(word, cx, cy, minSize, color, TXT_CENTER_LABEL);
    return;
  }
  drawFigureSign(r, figure, cx, cy, signSize, color);
}

/** Draws a plate's face (and optionally its 2D background body) inside x, y, w, h. Never shrinks text under 12 px. */
export function drawPlateFaceContent(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  score: LineScore,
  preview: LinePreview | null,
  drawBg: boolean,
): void {
  const cx = x + w / 2;
  const maxW = Math.max(20, w - 12);
  const minSize = readable(r, 12);
  const signSize = Math.min(12.5, Math.max(8, h * 0.28, w * 0.22));
  const twoLineTop = y + h * 0.3;
  const twoLineBot = y + h * 0.72;
  const midY = y + h * 0.5;

  // Completed line: polished brass when scoring, quiet dark bronze with 0 when empty.
  if (score.complete) {
    if (drawBg) drawPlateBody(r, x, y, w, h, score.points > 0 ? 'brass' : 'zero');
    if (score.points <= 0) {
      r.text('0', cx, midY, minSize, C.zeroInk, TXT_CENTER_BOLD);
      return;
    }
    drawWordOrSign(r, score.figure, cx, twoLineTop, maxW, C.brassInk, signSize);
    r.text(`+${score.points}`, cx, twoLineBot, Math.max(minSize, readable(r, 12.6)), C.brassInk, TXT_CENTER_BOLD);
    return;
  }

  // Incomplete line currently under hover or cursor: lighter sign shows what it can still become.
  if (preview && !preview.complete) {
    const hasNow = score.figure !== 'none';
    if (drawBg) drawPlateBody(r, x, y, w, h, hasNow ? 'brassActive' : 'preview');
    if (hasNow) {
      drawWordOrSign(r, score.figure, cx, preview.best !== score.figure ? twoLineTop : midY, maxW, C.brassInk, signSize);
      if (preview.best !== score.figure && preview.best !== 'none') {
        drawFigureSign(r, preview.best, cx, twoLineBot, signSize * 0.9, C.brassDark);
      }
      return;
    }
    if (preview.best === 'none') {
      r.text('0', cx, midY, minSize, C.previewMuted, TXT_CENTER_BOLD);
      return;
    }
    drawWordOrSign(r, preview.best, cx, twoLineTop, maxW, C.previewInk, signSize);
    r.text(String(FIGURE_POINTS[preview.best]), cx, twoLineBot, minSize, C.previewMuted, TXT_CENTER_LABEL);
    return;
  }

  // Idle incomplete line: polished brass if it already holds a scoring figure, else a quiet dark cloth slot.
  if (score.figure !== 'none') {
    if (drawBg) drawPlateBody(r, x, y, w, h, 'brass');
    drawWordOrSign(r, score.figure, cx, midY, maxW, C.brassInk, signSize);
    return;
  }
  if (drawBg) drawPlateBody(r, x, y, w, h, 'empty');
}

/** Draws the total score plaque using the exact ivory-and-brass styling of the page buttons. */
export function drawIvoryPlaque(r: Renderer, rect: Rect, score: number, target: number): void {
  const look = score >= target ? 'strong' : 'ready';
  const cy = drawButton(r, rect, look, false, false, 10);
  const ink = inkOf(r.theme, look);
  const softInk = faceOf(r.theme, look).ink;
  const cx = rect.x + rect.width / 2;
  const minSize = readable(r, 12);
  const labelY = cy - rect.height * 0.17;
  const valueY = cy + rect.height * 0.18;

  const value = texts.scoreLabel(score, target);
  const wantedVal = Math.max(minSize, 13.5);
  const maxW = Math.max(20, rect.width - 10);
  const measured = r.measureText(value, wantedVal, TXT_CENTER_BOLD);
  const valSize = measured > maxW ? Math.max(minSize, (wantedVal * maxW) / measured) : wantedVal;

  r.text(texts.totalLabel, cx, labelY, minSize, softInk, TXT_CENTER_LABEL);
  r.text(value, cx, valueY, valSize, ink, TXT_CENTER_BOLD);
}

/** Draws the walnut desk, framed green baize mat, warm lamp pool and 25 thin gold squares. */
function drawTable2D(r: Renderer, layout: Layout): void {
  const dark = r.theme.dark;
  r.clear(dark ? C.roomNight : C.roomDay);

  // Subtle horizontal walnut grain bands across the desk behind the board.
  const step = 44;
  for (let y = step; y < layout.height; y += step) {
    r.line(0, y, layout.width, y, 1, C.plankLine);
  }

  const tb = layout.tableBox;
  r.rect(tb.x + 3, tb.y + 4, tb.width, tb.height, C.shadow, OPT_R10);
  r.rect(tb.x, tb.y, tb.width, tb.height, C.woodDark, OPT_R10);
  r.rect(tb.x + 2, tb.y + 2, tb.width - 4, tb.height - 4, C.wood, OPT_R8);
  r.rect(tb.x + 4, tb.y + 3, tb.width - 8, 3, C.woodLight, OPT_R2);

  // Brass corner pins on the walnut frame.
  const cOff = 6;
  r.circle(tb.x + cOff, tb.y + cOff, 1.5, C.brassMid);
  r.circle(tb.x + tb.width - cOff, tb.y + cOff, 1.5, C.brassMid);
  r.circle(tb.x + cOff, tb.y + tb.height - cOff, 1.5, C.brassMid);
  r.circle(tb.x + tb.width - cOff, tb.y + tb.height - cOff, 1.5, C.brassMid);

  const pad = layout.wide ? 4 : 5;
  const fx = tb.x + pad;
  const fy = tb.y + pad;
  const fw = tb.width - 2 * pad;
  const fh = tb.height - 2 * pad;
  r.rect(fx, fy, fw, fh, dark ? C.feltNight : C.feltDay, OPT_R6);
  r.circle(fx + fw * 0.44, fy + fh * 0.4, Math.max(fw, fh) * 0.72, dark ? C.lampWarmNight : C.lampWarm, OPT_HALO);
  r.rect(fx + 2, fy + 2, fw - 4, fh - 4, C.goldSoft, OPT_GOLD_STROKE);

  for (let sq = 0; sq < CELLS; sq++) {
    const rect = layout.squares[sq];
    r.rect(rect.x, rect.y, rect.width, rect.height, C.goldDim, OPT_GOLD_STROKE);
    r.line(rect.x + 4, rect.y + 4, rect.x + 9, rect.y + 4, 1, C.goldSoft);
    r.line(rect.x + rect.width - 9, rect.y + rect.height - 4, rect.x + rect.width - 4, rect.y + rect.height - 4, 1, C.goldSoft);
  }
}

export function drawButtons2D(r: Renderer, layout: Layout, view: View2DState): void {
  const minSize = readable(r, 12);
  const most = readable(r, 15.5);
  const undoLook = view.undoEnabled ? 'ready' : 'flat';
  const hintLook = view.hintEnabled ? 'ready' : 'flat';

  const ub = layout.buttons.undo;
  const undoRatio = r.measureText(view.undoLabel, 1, TXT_CENTER_BOLD) + 1.35;
  const undoSize = Math.max(minSize, Math.min(most, (ub.width - 18) / Math.max(1, undoRatio)));
  drawUndo(r, ub, undoLook, view.undoPressed, view.keyboard && view.cursorButton === 'undo', undoSize, undefined, view.undoLabel);

  const hb = layout.buttons.hint;
  const cy = drawButton(r, hb, hintLook, view.hintPressed, view.keyboard && view.cursorButton === 'hint');
  const ink = inkOf(r.theme, hintLook);
  const size = Math.max(
    minSize,
    Math.min(most, (most * (hb.width - 34)) / Math.max(1, r.measureText(view.hintLabel, most, TXT_CENTER_BOLD))),
  );
  const k = size / 15.5;
  const icon = 20 * k;
  const tw = r.measureText(view.hintLabel, size, TXT_CENTER_BOLD);
  const left = hb.x + (hb.width - icon - tw) / 2;
  r.text(view.hintLabel, left + icon, cy, size, ink, TXT_LEFT_BOLD);
  const cx = left + 8 * k;
  r.circle(cx, cy - 2 * k, 5.5 * k, ink, OPT_ICON_STROKE);
  r.line(cx, cy + 3.5 * k, cx, cy + 5 * k, 4 * k, ink);
  r.line(cx - 2 * k, cy + 8 * k, cx + 2 * k, cy + 8 * k, 1.8 * k, ink);
}

/** Draws the brass plates, hover/cursor line previews and ivory total plaque. */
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
    drawPlateFaceContent(r, p.x, p.y, p.width, p.height, scores[row], row === activeRow ? rowPrev : null, true);
  }
  for (let col = 0; col < GRID; col++) {
    const p = layout.colPlates[col];
    drawPlateFaceContent(r, p.x, p.y, p.width, p.height, scores[GRID + col], col === activeCol ? colPrev : null, true);
  }
  drawIvoryPlaque(r, layout.scoreBox, score, target);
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

  r.rect(0, 0, layout.width, layout.height, C.veilEnd);
  r.rect(px + 3, py + 4, pw, ph, C.shadow, OPT_R10);
  r.rect(px, py, pw, ph, C.paper, OPT_R10);
  r.rect(px, py, pw, ph, C.brassMid, OPT_PANEL_STROKE);

  const fTitle = Math.max(readable(r, 14), 16);
  const fRow = readable(r, 12.2);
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
      r.line(leftX, ry + rowStep * 0.5, leftX + colW, ry + rowStep * 0.5, 0.8, C.summaryRule);
      r.line(rightX, ry + rowStep * 0.5, rightX + colW, ry + rowStep * 0.5, 0.8, C.summaryRule);
    }
  }

  const footY = py + ph - 36;
  r.rect(px + 14, footY - 14, pw - 28, 34, won ? C.winBadge : C.endBadge, OPT_R6);
  const summary = `${texts.totalLabel} : ${total}  ·  ${texts.targetShort} ${target}`;
  r.text(summary, px + pw / 2, footY + 3, Math.max(readable(r, 13), 14), C.labelLight, TXT_CENTER_BOLD);
}

/** Full 2D frame. */
export function drawScene2D(r: Renderer, layout: Layout, view: View2DState): void {
  beginFrame2D();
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

  // Pack stack with ivory-and-brass count badge.
  const left = remainingCount(state);
  const pack = layout.pack;
  if (left > 0) {
    const layers = Math.min(3, Math.ceil(left / 8));
    for (let i = layers - 1; i >= 1; i--) r.rect(pack.x - i * 1.5, pack.y - i * 1.5, pack.width, pack.height, C.paperShade, OPT_R4);
    drawCardBack2D(r, pack.x, pack.y, pack.width, pack.height);
    const badgeR = Math.max(12, readable(r, 12.2) * 0.9);
    r.circle(pack.x + pack.width / 2, pack.y + pack.height / 2, badgeR, C.paper);
    r.circle(pack.x + pack.width / 2, pack.y + pack.height / 2, badgeR, C.brassMid, OPT_ICON_STROKE);
    r.text(String(left), pack.x + pack.width / 2, pack.y + pack.height / 2, readable(r, 12.6), C.ivoryInk, TXT_CENTER_BOLD);
  } else {
    r.rect(pack.x, pack.y, pack.width, pack.height, C.goldSoft, OPT_GOLD_STROKE);
  }

  const previews = previewCards(state);
  for (let i = 0; i < previews.length && i < layout.previews.length; i++) {
    const pr = layout.previews[i];
    drawCardFace2D(r, previews[i], pr.x, pr.y, pr.width, pr.height, 0, true);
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
