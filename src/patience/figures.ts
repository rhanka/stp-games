/** The suits and the figures of the cards, for every patience, Solitaire too: the same drawing in 2D and on the cards of the 3D view. */
import type { Color, Renderer } from '../gl/types';
import type { Suit } from './cards';

const GOLD: Color = [0.72, 0.47, 0.09, 1];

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
export type Mark = (pen: Pen, cx: number, cy: number, color: Color) => void;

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
