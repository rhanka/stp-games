/**
 * The cards of the 3D view. The board of a card is a model; its rank, its suits and its figure are flat shapes laid on it, one for all the
 * cards that have it, in the ink of the card: a whole pack takes a few calls. What may not be known is not told to the renderer.
 */
import { hex } from '../gl/color';
import type { Color } from '../gl/types';
import { type CardShape, drawBody, pushSide } from '../gl3d/cards/card';
import { LAYER, type Printed, print, prints } from '../gl3d/cards/print';
import type { Renderer3D } from '../gl3d/types';
import { type Back, drawSun, SIDE } from './face';
import { drawEyes, drawHat, drawSuit, type Mark } from './figures';
import { type Card, isRed, rankOf, type Suit, suitOf } from './cards';
import { LETTERS } from './letters';
import { rankLabel } from './names';

/** In metres: a card of the 2D view is 48 units wide and 66 high. */
export const SHAPE: CardShape = { width: 1, length: 66 / 48, thickness: 0.04, radius: 0.12, steps: 3 };
/** Units of the 2D view in one metre. */
export const UNITS = 48;

/** The same in the evening: the light changes, not the paper. */
export const PAPER = hex(0xfbf3e0);
const EDGE = hex(0xe6d8bb);
const LINE = hex(0x9a8258);
/** Darker than in 2D, for the light of the table makes them lighter. */
export const INKS = { red: hex(0x7a0c0e), black: hex(0x1f1410) } as const;

const inkOf = (card: Card) => (isRed(card) ? INKS.red : INKS.black);

// The board --------------------------------------------------------------------------------------------------------

/** A card between two others of a pile: only its edge is seen. */
export function drawBlank(r3: Renderer3D): void {
  r3.material('matte');
  drawBody(r3, SHAPE, EDGE);
}

/** The same figure as the back of the 2D cards: a line and a sun of brass on lacquer. */
function drawBack(r3: Renderer3D, { ground, line }: Back): void {
  pushSide(r3, SHAPE, 'back');
  r3.material('varnish');
  print(r3, null, LETTERS, 48, SHAPE.width, (pen) => pen.rect(-22, -31, 44, 62, ground, { radius: 4 }));
  r3.translate(0, LAYER, 0);
  r3.material('brass');
  print(r3, null, LETTERS, 48, SHAPE.width, (pen) => {
    pen.rect(-19, -28, 38, 56, line, { radius: 3, stroke: 1.1 });
    drawSun(pen, 0, 0, line);
  });
  r3.pop();
}

/** Of a card that lies under another one. */
export const SHADED = hex(0xcbb88e);
function drawPaper(r3: Renderer3D, paper = PAPER): void {
  pushSide(r3, SHAPE, 'face');
  r3.material('matte');
  print(r3, null, LETTERS, 48, SHAPE.width, (pen) => {
    pen.rect(-23.2, -32.2, 46.4, 64.4, paper, { radius: 5 });
    pen.rect(-23.2, -32.2, 46.4, 64.4, LINE, { radius: 5, stroke: 1 });
  });
  r3.pop();
}

/** Its face is blank, in the scene too. */
export function drawHidden(r3: Renderer3D, back: Back): void {
  drawBlank(r3);
  drawBack(r3, back);
}

/** Lying with its face up: nobody sees its back. */
export function drawOpen(r3: Renderer3D): void {
  drawBlank(r3);
  drawPaper(r3);
}
/** The same under another card: it cannot be taken. */
export function drawShaded(r3: Renderer3D): void {
  drawBlank(r3);
  drawPaper(r3, SHADED);
}
/** While it turns over. */
export function drawTurning(r3: Renderer3D, back: Back): void {
  drawHidden(r3, back);
  drawPaper(r3);
}

// The inks ---------------------------------------------------------------------------------------------------------

/** Units of the drawing of a suit: its size. */
const SUIT_UNITS = 30;
const RANK_SIZE = 26;
const RANK_WIDTH = 21;
const RANK_LEFT = 3.6;
const INDEX_Y = -18.6;

const kept = <Key, Value>(make: (key: Key) => Value) => {
  const known = new Map<Key, Value>();
  return (key: Key): Value => {
    let value = known.get(key);
    if (value === undefined) known.set(key, (value = make(key)));
    return value;
  };
};
/** One metre high. */
const suitPrint = kept((suit: Suit) => prints(null, LETTERS, SUIT_UNITS, 1, (pen) => drawSuit(pen, suit, 0, 0, SUIT_UNITS, INKS.black)));
/** Its left side at 0, in units of a card; `width` once it is squeezed. */
const rankPrint = kept((rank: number) => {
  const label = rankLabel(rank);
  let wide = 0;
  const parts = prints(null, LETTERS, 48, 1, (pen) => {
    wide = pen.measure(label, RANK_SIZE);
    pen.word(label, wide / 2, 0, RANK_SIZE, INKS.black);
  });
  return { parts, squeeze: Math.min(1, RANK_WIDTH / wide) };
});
const facePrint = kept((suit: Suit) => prints(null, LETTERS, 48, 1, (pen) => drawEyes(pen, suit, 0, 0, PAPER)));
const hatPrint = kept((rank: number) => prints(null, LETTERS, 48, 1, (pen) => drawHat(pen, rank, 0, 0, PAPER)));

/** Lays a print on the face: `x`, `y` in units from the middle of the card. */
function lay(r3: Renderer3D, parts: readonly Printed[], x: number, y: number, layer: number, color: Color | null, wide = 1, long = wide): void {
  r3.push();
  r3.translate(x / UNITS, layer * LAYER, y / UNITS);
  r3.scale(wide, 1, long);
  for (const { mesh, color: own } of parts) r3.mesh(mesh, 0, 0, 0, color ?? own);
  r3.pop();
}

/** `strip`: a card of the column covers all but the top. `side`: the family beside it covers its right edge. */
export type Part = 'full' | 'strip' | 'side';

/** Of a card that is open to all. The group is that of the card. `size`: of the signs, less than 1 on a narrow strip. */
export function drawInk(r3: Renderer3D, card: Card, part: Part, size = 1): void {
  const [rank, suit, ink] = [rankOf(card), suitOf(card), inkOf(card)];
  const suits = (x: number, y: number, size: number, layer = 2) => lay(r3, suitPrint(suit), x, y, layer, ink, size / UNITS);
  pushSide(r3, SHAPE, 'face');
  r3.material('matte');
  const { parts, squeeze } = rankPrint(rank);
  const [y, middle] = [(33 + INDEX_Y) * size - 33, part === 'side' ? SIDE - 24 : 0];
  lay(r3, parts, RANK_LEFT - 24, y, 2, ink, squeeze * size, size);
  if (part !== 'side') suits(12.2, y, 18 * size);
  if (part !== 'strip') {
    if (rank < 11) suits(middle, 13, rank === 1 ? 33 : 27);
    else {
      suits(middle, 18, 25);
      lay(r3, facePrint(suit), middle, 18, 5, null);
      lay(r3, hatPrint(rank), middle, suit === 1 ? 10 : 7, 6, null);
    }
  }
  r3.pop();
}

/** Around a place or a card: an outline just outside it, `size` times as large, `stroke` thick. */
const ringPrint = kept((stroke: number) => prints(null, LETTERS, 48, 1, (pen) => pen.rect(-24, -33, 48, 66, PAPER, { radius: 6, stroke })));
export const drawRing = (r3: Renderer3D, color: Color, size: number): void => lay(r3, ringPrint(2.6), 0, 0, 1, color, size, 1 + (size - 1) / SHAPE.length);
/** The same, half as thick: around a refused card. */
export const drawThinRing = (r3: Renderer3D, color: Color, size: number): void => lay(r3, ringPrint(1.3), 0, 0, 1, color, size, 1 + (size - 1) / SHAPE.length);

/** What an empty place is for. Part of a model: it is made once. */
export const drawSign = (r3: Renderer3D, mark: Mark, color: Color): void => lay(r3, prints(null, LETTERS, 48, 1, (pen) => mark(pen, 0, 0, color)), 0, 0, 1, null);
