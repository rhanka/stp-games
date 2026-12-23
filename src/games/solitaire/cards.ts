/** The card design: large rank and suit on the top strip, so that an overlapped card still shows both. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import { CARD } from './layout';
import { rankLabel } from './names';
import { type Card, isRed, rankOf, type Suit, suitOf } from './rules';

export const RADIUS = 7;
const CORNER = { radius: RADIUS };
const RANK_SIZE = 18;
/** Widest rank, so that "10" leaves room for its suit. */
const RANK_WIDTH = 18;
const INSET = 5.5;
/** Centre of the strip that stays visible in a run. */
const STRIP = 12.5;

const RED: Color = [0.68, 0.13, 0.09, 1];
const GOLD: Color = [0.72, 0.47, 0.09, 1];
/** The back: lacquer, with a line and a sun of brass. */
const LACQUER: Color = [0.47, 0.13, 0.12, 1];
const LACQUER_EDGE: Color = [0.93, 0.8, 0.52, 1];
const PATTERN: Color = withAlpha(LACQUER_EDGE, 0.6);

/** A card is of ivory, by day and in the evening. */
export const paperOf = (theme: Theme): Color => woodsOf(theme).ivory.face;
/** Both stay above 4.5:1 on the ivory. */
export const inkOf = (theme: Theme, card: Card): Color => (isRed(card) ? RED : woodsOf(theme).ivory.mark);

/** `size` is the height of the symbol. Each suit has its own outline. */
export function drawSuit(r: Pick<Renderer, 'circle' | 'poly'>, suit: Suit, cx: number, cy: number, size: number, color: Color): void {
  const at = (...points: number[]) => points.map((value, i) => (i % 2 === 0 ? cx : cy) + value * size);
  const dot = (x: number, y: number, radius: number) => r.circle(cx + x * size, cy + y * size, radius * size, color);
  if (suit === 3) {
    r.poly(at(0, -0.52, 0.38, 0, 0, 0.52, -0.38, 0), color);
  } else if (suit === 1) {
    for (const side of [-1, 1]) dot(side * 0.235, -0.2, 0.255);
    r.poly(at(-0.434, -0.04, 0, -0.2, 0.434, -0.04, 0, 0.5), color);
  } else {
    if (suit === 0) {
      for (const side of [-1, 1]) dot(side * 0.215, 0.09, 0.225);
      r.poly(at(-0.395, -0.045, 0, -0.52, 0.395, -0.045, 0, 0.12), color);
    } else {
      dot(0, -0.27, 0.23);
      for (const side of [-1, 1]) dot(side * 0.25, 0.1, 0.23);
      r.poly(at(-0.12, -0.12, 0.12, -0.12, 0.12, 0.15, -0.12, 0.15), color);
    }
    r.poly(at(0, 0, 0.19, 0.5, -0.19, 0.5), color);
  }
}

/** What draws in the 2D view, and on the cards of the 3D one. */
export type Pen = Pick<Renderer, 'circle' | 'poly' | 'line'>;

/** The jack, the queen and the king are their own suit with a face: two eyes and a smile, on a suit 25 units high. */
export function drawEyes(r: Pen, suit: Suit, cx: number, cy: number, paper: Color): void {
  const eyes = suit === 1 ? cy - 3 : cy;
  for (const side of [-1, 1]) {
    r.circle(cx + side * 3.4, eyes, 1.5, paper);
    r.line(cx + side * 2.2, eyes + 4, cx, eyes + 5, 1.2, paper);
  }
}
/** A feathered cap, a flower or a crown, with its foot at `top`. */
export function drawHat(r: Pen, rank: number, cx: number, top: number, paper: Color): void {
  if (rank === 13) {
    r.poly([cx - 9, top, cx + 9, top, cx + 9, top - 4, cx - 9, top - 4], GOLD);
    for (const dx of [-6, 0, 6]) r.poly([cx + dx - 3.4, top - 3, cx + dx + 3.4, top - 3, cx + dx, top - 12], GOLD);
  } else if (rank === 12) {
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      r.circle(cx + Math.cos(angle) * 3.8, top - 5 + Math.sin(angle) * 3.8, 2.7, GOLD);
    }
    r.circle(cx, top - 5, 2.2, paper);
  } else {
    r.poly([cx - 9, top, cx + 9, top, cx + 5, top - 6, cx - 5, top - 6], GOLD);
    r.line(cx + 5, top - 4, cx + 11, top - 12, 2.4, GOLD);
  }
}

/** The way round: the cards that are drawn become the stock again. */
export function drawAgain(r: Pen, cx: number, cy: number, color: Color): void {
  const at = (i: number) => [cx + Math.cos(i * 0.47 - 0.3) * 11, cy + Math.sin(i * 0.47 - 0.3) * 11] as const;
  for (let i = 0; i < 10; i++) r.line(...at(i), ...at(i + 1), 3, color);
  r.poly([cx + 5, cy - 11, cx - 5, cy - 17, cx - 5, cy - 5], color);
}

export interface Frame {
  color: Color;
  width: number;
}

function outline(r: Renderer, x: number, y: number, width: number, frame: Frame | null, color: Color): void {
  r.rect(x, y, width, CARD.height, frame?.color ?? color, { radius: RADIUS, stroke: frame?.width ?? 1.2 });
}

export interface FaceOptions {
  frame: Frame | null;
  /**
   * 'strip': a card of the column covers all but the top. 'side': a card of the fan covers all but the left,
   * so the suit goes under the rank.
   */
  part: 'full' | 'strip' | 'side';
}

export function drawFace(r: Renderer, card: Card, x: number, y: number, { frame, part }: FaceOptions): void {
  const { theme } = r;
  const ink = inkOf(theme, card);
  const label = rankLabel(rankOf(card));
  const wide = r.measureText(label, RANK_SIZE, { weight: 'bold' });
  const size = wide > RANK_WIDTH ? Math.max(13, (RANK_SIZE * RANK_WIDTH) / wide) : RANK_SIZE;
  const { ivory, shades } = woodsOf(theme);
  // The card throws a thin shade on the one that it covers.
  r.rect(x - 0.5, y - 1.5, CARD.width + 1, CARD.height + 3, shades[1], CORNER);
  r.rect(x, y, CARD.width, CARD.height, ivory.face, CORNER);
  outline(r, x, y, CARD.width, frame, ivory.edge);
  r.text(label, x + INSET, y + STRIP, size, ink, { align: 'left', weight: 'bold' });
  if (part === 'side') {
    drawSuit(r, suitOf(card), x + INSET + 7, y + 33, 15, ink);
    return;
  }
  drawSuit(r, suitOf(card), x + CARD.width - 11.5, y + STRIP, 14, ink);
  if (part === 'strip') return;
  const [suit, rank, middle] = [suitOf(card), rankOf(card), x + CARD.width / 2];
  if (rank > 10) {
    drawSuit(r, suit, middle, y + 50, 25, ink);
    drawEyes(r, suit, middle, y + 50, ivory.face);
    drawHat(r, rank, middle, y + 38, ivory.face);
  } else drawSuit(r, suit, middle, y + 44, rank === 1 ? 34 : 28, ink);
}

export function drawBack(r: Renderer, x: number, y: number, frame: Frame | null): void {
  const pattern = PATTERN;
  const cx = x + CARD.width / 2;
  const cy = y + CARD.height / 2;
  r.rect(x - 0.5, y - 1.5, CARD.width + 1, CARD.height + 3, woodsOf(r.theme).shades[1], CORNER);
  r.rect(x, y, CARD.width, CARD.height, LACQUER, CORNER);
  outline(r, x, y, CARD.width, frame, LACQUER_EDGE);
  r.rect(x + 5, y + 5, CARD.width - 10, CARD.height - 10, pattern, { radius: 4, stroke: 1 });
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    r.line(cx + Math.cos(angle) * 8, cy + Math.sin(angle) * 8, cx + Math.cos(angle) * 14, cy + Math.sin(angle) * 14, 2.5, pattern);
  }
  r.circle(cx, cy, 5, pattern);
}

/** A card half turned over: its plain side, `share` of its width. */
export function drawTurning(r: Renderer, x: number, y: number, share: number, faceUp: boolean): void {
  const width = Math.max(2, CARD.width * share);
  const left = x + (CARD.width - width) / 2;
  r.rect(left, y, width, CARD.height, faceUp ? paperOf(r.theme) : LACQUER, CORNER);
  outline(r, left, y, width, null, faceUp ? woodsOf(r.theme).ivory.edge : LACQUER_EDGE);
}
