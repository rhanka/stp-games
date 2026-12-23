/**
 * The cards of the 3D view. The board of a card is a model; its rank, its suits and its figure are flat shapes laid on it, one for all the
 * cards that have it, in the ink of the card: a whole pack takes a few calls. What may not be known is not told to the renderer.
 */
import type { Color } from '../../gl/types';
import { type CardShape, drawBody, pushSide } from '../../gl3d/cards/card';
import { LAYER, type Printed, print, prints } from '../../gl3d/cards/print';
import type { Renderer3D } from '../../gl3d/types';
import { drawSuit } from './cards';
import { LETTERS } from './letters';
import { rankLabel } from './names';
import { type Card, isRed, rankOf, type Suit, suitOf } from './rules';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];

/** In metres: a card of the 2D view is 48 units wide and 66 high. */
export const SHAPE: CardShape = { width: 1, length: 66 / 48, thickness: 0.04, radius: 0.12, steps: 3 };
/** Units of the 2D view in one metre. */
export const UNITS = 48;

/** The same in the evening: the light changes, not the paper. */
export const PAPER = hex(0xfbf3e0);
const EDGE = hex(0xe6d8bb);
const LINE = hex(0x9a8258);
const LACQUER = hex(0x7d1f1d);
const BRASS = hex(0xecc57c);
const GOLD = hex(0xc98a1c);
/** Darker than in 2D, for the light of the table makes them lighter. */
export const INKS = { red: hex(0x7a0c0e), black: hex(0x1f1410) } as const;
export const BACK_COLORS = { lacquer: LACQUER, brass: BRASS } as const;

const inkOf = (card: Card) => (isRed(card) ? INKS.red : INKS.black);

// The board --------------------------------------------------------------------------------------------------------

/** A card between two others of a pile: only its edge is seen. */
export function drawBlank(r3: Renderer3D): void {
  r3.material('matte');
  drawBody(r3, SHAPE, EDGE);
}

/** The same figure as the back of the 2D cards: a line and a sun of brass on lacquer. */
export function drawBack(r3: Renderer3D, shape: CardShape = SHAPE): void {
  pushSide(r3, shape, 'back');
  r3.material('varnish');
  print(r3, null, LETTERS, 48, shape.width, (pen) => pen.rect(-22, -31, 44, 62, LACQUER, { radius: 4 }));
  r3.translate(0, LAYER, 0);
  r3.material('brass');
  print(r3, null, LETTERS, 48, shape.width, (pen) => {
    pen.rect(-19, -28, 38, 56, BRASS, { radius: 3, stroke: 1.1 });
    for (let i = 0; i < 8; i++) {
      const [cos, sin] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      const at = (far: number, side: number) => [cos * far - sin * side, sin * far + cos * side];
      pen.poly([...at(7.5, -1.5), ...at(14.5, -0.7), ...at(14.5, 0.7), ...at(7.5, 1.5)], BRASS);
    }
    pen.poly(Array.from({ length: 24 }, (_, i) => 5 * (i % 2 ? Math.sin : Math.cos)(((i >> 1) * Math.PI) / 6)), BRASS);
  });
  r3.pop();
}

function drawPaper(r3: Renderer3D): void {
  pushSide(r3, SHAPE, 'face');
  r3.material('matte');
  print(r3, null, LETTERS, 48, SHAPE.width, (pen) => {
    pen.rect(-23.2, -32.2, 46.4, 64.4, PAPER, { radius: 5 });
    pen.rect(-23.2, -32.2, 46.4, 64.4, LINE, { radius: 5, stroke: 1 });
  });
  r3.pop();
}

/** Its face is blank, in the scene too. */
export function drawHidden(r3: Renderer3D): void {
  drawBlank(r3);
  drawBack(r3);
}
/** The box of the game, closed: lacquer, with the figure of the cards on its lid. It stands on the table. */
export function drawBox(r3: Renderer3D): void {
  const lid: CardShape = { width: 2.5, length: 2.5 * SHAPE.length, thickness: 0.3, radius: 0.1 };
  r3.material('varnish', 9);
  r3.box(0, 0.4, 0, 2.4, 0.8, 2.4 * SHAPE.length, LACQUER, 0.05);
  r3.material('brass');
  r3.box(0, 0.79, 0, 2.46, 0.05, 2.46 * SHAPE.length, BRASS, 0.02);
  r3.push();
  r3.translate(0, 0.95, 0);
  r3.material('varnish', 9);
  r3.box(0, 0, 0, lid.width, lid.thickness, lid.length, LACQUER, 0.06);
  // Its back is up.
  r3.rotateZ(Math.PI);
  drawBack(r3, lid);
  r3.pop();
}

/** Lying with its face up: nobody sees its back. */
export function drawOpen(r3: Renderer3D): void {
  drawBlank(r3);
  drawPaper(r3);
}
/** While it turns over. */
export function drawTurning(r3: Renderer3D): void {
  drawHidden(r3);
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
/** Eyes and a smile, on a suit 24 units high. */
const facePrint = kept((heart: boolean) => prints(null, LETTERS, 48, 1, (pen) => {
  const eyes = heart ? -3 : 0;
  for (const side of [-1, 1]) {
    pen.circle(side * 3.4, eyes, 1.6, PAPER);
    pen.poly([side * 2.6, eyes + 3.6, 0, eyes + 4.8, 0, eyes + 6.2, side * 3, eyes + 4.8], PAPER);
  }
}));
/** A feathered cap, a flower or a crown. Its foot at 0. */
const hatPrint = kept((rank: number) => prints(null, LETTERS, 48, 1, (pen) => {
  if (rank === 13) {
    pen.poly([-9.5, 0, -9.5, -4, 9.5, -4, 9.5, 0], GOLD);
    for (const x of [-6.2, 0, 6.2]) pen.poly([x - 3.6, -3, x + 3.6, -3, x, -11.5], GOLD);
  } else if (rank === 12) {
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      pen.circle(Math.cos(angle) * 4.3, -5 + Math.sin(angle) * 4.3, 2.8, GOLD);
    }
  } else {
    pen.poly([-9.5, 0, 9.5, 0, 5.5, -6, -5.5, -6], GOLD);
    pen.line(5, -4, 11, -11, 2.6, GOLD);
  }
}));

/** Lays a print on the face: `x`, `y` in units from the middle of the card. */
function lay(r3: Renderer3D, parts: readonly Printed[], x: number, y: number, layer: number, color: Color | null, wide = 1, long = wide): void {
  r3.push();
  r3.translate(x / UNITS, layer * LAYER, y / UNITS);
  r3.scale(wide, 1, long);
  for (const { mesh, color: own } of parts) r3.mesh(mesh, 0, 0, 0, color ?? own);
  r3.pop();
}

/** `strip`: a card of the column covers all but the top. `side`: a card of the fan covers all but the left, so the suit goes under the rank. */
export type Part = 'full' | 'strip' | 'side';

/** Of a card that is open to all. The group is that of the card. */
export function drawInk(r3: Renderer3D, card: Card, part: Part): void {
  const [rank, suit, ink] = [rankOf(card), suitOf(card), inkOf(card)];
  const suits = (x: number, y: number, size: number, layer = 2) => lay(r3, suitPrint(suit), x, y, layer, ink, size / UNITS);
  pushSide(r3, SHAPE, 'face');
  r3.material('matte');
  const { parts, squeeze } = rankPrint(rank);
  lay(r3, parts, RANK_LEFT - 24, INDEX_Y, 2, ink, squeeze, 1);
  if (part === 'side') {
    suits(-12, 1, 17);
  } else {
    suits(12.2, INDEX_Y, 18);
    if (part === 'full') {
      if (rank < 11) suits(0, 13, rank === 1 ? 33 : 27);
      else {
        suits(0, 18, 25);
        lay(r3, facePrint(suit === 1), 0, 18, 5, null);
        lay(r3, hatPrint(rank), 0, suit === 1 ? 10 : 7, 6, null);
      }
    }
  }
  r3.pop();
}

/** Around a place or a card: an outline just outside it, `size` times as large. */
const ringPrint = kept((_: null) => prints(null, LETTERS, 48, 1, (pen) => pen.rect(-24, -33, 48, 66, PAPER, { radius: 6, stroke: 2.6 })));
export const drawRing = (r3: Renderer3D, color: Color, size: number): void => lay(r3, ringPrint(null), 0, 0, 1, color, size, 1 + (size - 1) / SHAPE.length);

/** The way round: the cards that are drawn become the stock again. */
const arrowPrint = kept((_: null) => prints(null, LETTERS, 48, 1, (pen) => {
  const at = (i: number) => -0.3 + (4.7 * i) / 14;
  for (let i = 0; i < 14; i++) pen.line(11 * Math.cos(at(i)), 11 * Math.sin(at(i)), 11 * Math.cos(at(i + 1)), 11 * Math.sin(at(i + 1)), 3.2, PAPER);
  pen.poly([6, -11, -5, -17.5, -5, -4.5], PAPER);
}));
export const drawArrowPrint = (r3: Renderer3D, color: Color): void => lay(r3, arrowPrint(null), 0, 0, 2, color);

/** A suit in relief on the shelf, for the family that starts there. The group lies on the slope. */
export function drawSign(r3: Renderer3D, suit: Suit, size: number, color: Color): void {
  lay(r3, suitPrint(suit), 0, 0, 1, color, size / UNITS);
}
