/** The card design, that of Solitaire: large rank and suit on the top strip, so that an overlapped card still shows both. */
import { mix, withAlpha } from '../gl/color';
import type { Color, Renderer, Theme } from '../gl/types';
import { readable } from '../gl/readable';
import { woodsOf } from '../gl/wood';
import { type Card, isRed, rankOf, suitOf } from './cards';
import { rankLabel } from './names';
import { drawEyes, drawHat, drawSuit, type Mark } from './figures';
import { CARD } from './table';

export const RADIUS = 7;
const CORNER = { radius: RADIUS };
const RANK_SIZE = 18;
/** Widest rank, so that "10" leaves room for its suit. */
const RANK_WIDTH = 18;
const INSET = 5.5;
/** Centre of the strip that stays visible in a run. */
const STRIP = 12.5;
/** Middle of what the next family leaves of a card, from its left edge. */
export const SIDE = 17;

const RED: Color = [0.68, 0.13, 0.09, 1];
/** The colours of the back: its ground, then a line and a sun. Each patience has its own. */
export interface Back { readonly ground: Color; readonly line: Color }

/** A card is of ivory, by day and in the evening. */
export const paperOf = (theme: Theme): Color => woodsOf(theme).ivory.face;
/** Both stay above 4.5:1 on the ivory. */
export const inkOf = (theme: Theme, card: Card): Color => (isRed(card) ? RED : woodsOf(theme).ivory.mark);

export interface Frame {
  color: Color;
  width: number;
  /** Inside the card edge instead of on it: a refused card. */
  inset?: number;
}

function outline(r: Renderer, x: number, y: number, width: number, frame: Frame | null, color: Color): void {
  const inset = frame?.inset ?? 0;
  r.rect(x + inset, y + inset, width - 2 * inset, CARD.height - 2 * inset, frame?.color ?? color, { radius: Math.max(1, RADIUS - inset), stroke: frame?.width ?? 1.2 });
}

export interface FaceOptions {
  frame: Frame | null;
  /** 'strip': a card of the column covers all but the top. 'side': the family beside it covers its right edge. */
  part: 'full' | 'strip' | 'side';
  /** What is seen of a strip, in units: the signs get smaller under 23, down to 12 CSS px. Where they would be cut, only the edge of the card is drawn. */
  strip?: number;
  /** Under another card: it cannot be taken, and it is not as bright. */
  dim?: boolean;
}

export function drawFace(r: Renderer, card: Card, x: number, y: number, { frame, part, strip = 30, dim = false }: FaceOptions): void {
  const { theme } = r;
  const ink = inkOf(theme, card);
  const label = rankLabel(rankOf(card));
  const wide = r.measureText(label, RANK_SIZE, { weight: 'bold' });
  const small = part === 'strip' ? Math.min(1, strip / 23) : 1;
  const size = Math.max(readable(r, 13), RANK_SIZE * Math.min(small, RANK_WIDTH / wide));
  const middleOfStrip = part === 'strip' ? Math.min(STRIP * small, strip / 2 - 0.5) : STRIP;
  const { ivory, shades } = woodsOf(theme);
  // The card throws a thin shade on the one that it covers.
  r.rect(x - 0.5, y - 1.5, CARD.width + 1, CARD.height + 3, shades[1], CORNER);
  r.rect(x, y, CARD.width, CARD.height, dim ? mix(ivory.face, ivory.edge, 0.4) : ivory.face, CORNER);
  outline(r, x, y, CARD.width, frame, ivory.edge);
  if (part === 'strip' && strip < readable(r, 12) - 0.7) return;
  r.text(label, x + INSET, y + middleOfStrip, size, ink, { align: 'left', weight: 'bold' });
  if (part !== 'side') drawSuit(r, suitOf(card), x + CARD.width - 11.5, y + middleOfStrip, Math.max(14 * small, Math.min(readable(r, 12), strip)), ink);
  if (part === 'strip') return;
  const [suit, rank, middle] = [suitOf(card), rankOf(card), x + (part === 'side' ? SIDE : CARD.width / 2)];
  if (rank > 10) {
    drawSuit(r, suit, middle, y + 50, 25, ink);
    drawEyes(r, suit, middle, y + 50, ivory.face);
    drawHat(r, rank, middle, y + 38, ivory.face);
  } else drawSuit(r, suit, middle, y + 44, rank === 1 ? 34 : 28, ink);
}

/** Of the back of the cards. */
export const drawSun: Mark = (pen, cx, cy, color) => {
  for (let i = 0; i < 8; i++) {
    const [cos, sin] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    pen.line(cx + cos * 8, cy + sin * 8, cx + cos * 14, cy + sin * 14, 2.5, color);
  }
  pen.circle(cx, cy, 5, color);
};

export function drawBack(r: Renderer, x: number, y: number, frame: Frame | null, { ground, line }: Back): void {
  const pattern = withAlpha(line, 0.6);
  r.rect(x - 0.5, y - 1.5, CARD.width + 1, CARD.height + 3, woodsOf(r.theme).shades[1], CORNER);
  r.rect(x, y, CARD.width, CARD.height, ground, CORNER);
  outline(r, x, y, CARD.width, frame, line);
  r.rect(x + 5, y + 5, CARD.width - 10, CARD.height - 10, pattern, { radius: 4, stroke: 1 });
  drawSun(r, x + CARD.width / 2, y + CARD.height / 2, pattern);
}
