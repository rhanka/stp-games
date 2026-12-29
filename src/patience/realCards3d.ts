/** The cards of realFaces.ts in 3D: thin, of paper, on a table covered with green cloth under a lamp. */
import { mix } from '../gl/color';
import type { Color } from '../gl/types';
import { bake } from '../gl3d/bake';
import { type CardShape, drawBody, pushSide } from '../gl3d/cards/card';
import { type Print, type Printed, prints } from '../gl3d/cards/print';
import type { Mood } from '../gl3d/moods';
import type { Renderer3D } from '../gl3d/types';
import type { Suit } from './cards';
import { drawAgain, type Mark } from './figures';
import { drawBackPrint, drawBelt, drawFigure, drawFrame, drawLinen, drawPaper, drawPip, drawRank, FRAME, INDEX, indexPip, inkOf, PICTURE, type Pip, pipsOf, RANKS } from './realFaces';
import { type LIGHTS, SALON } from './salon';

const { back: NAVY, card: { paper: PAPER, side: EDGE, shaded: SHADED }, ink: { red: RED, red3d: DEEP }, mark: BRASS, table: { felt: CLOTH, line: SEAM, edge: WOOD, night: NIGHT, slate: SLATE } } = SALON;

/** In metres, for a card of 48 units by 70. */
export const REAL_SHAPE: CardShape = { width: 1, length: 70 / 48, thickness: 0.022, radius: 3.6 / 48, steps: 5 };
/** The inks of a figure lie on many layers: pressed together, they stay under the card that covers them. */
const PRESS = 0.16;

const kept = <Value>(make: (...key: [number, number, string]) => Value) => {
  const known = new Map<string, Value>();
  return (a = 0, b = 0, c = ''): Value => {
    const key = `${a} ${b} ${c}`;
    let value = known.get(key);
    if (value === undefined) known.set(key, (value = make(a, b, c)));
    return value;
  };
};
const printed = (draw: (pen: Print<null>) => void) => prints(null, RANKS, 48, 1, draw).map((part) => (part.color.join() === RED.join() ? { ...part, color: DEEP } : part));
const paper = kept(() => printed(drawPaper));
const linen = kept(() => printed(drawLinen));
const back = kept(() => printed(drawBackPrint));
const frame = kept(() => printed(drawFrame));
const belt = kept(() => printed(drawBelt));
/** One for all the cards of this rank, whatever their ink: a whole pack takes a few calls. */
const letter = kept((_, __, label) => {
  let squeeze = 1;
  const parts = printed((pen) => { squeeze = drawRank(pen, label, PAPER); });
  return { parts, squeeze };
});
const figure = kept((rank, suit) => printed((pen) => drawFigure(pen, rank, suit as Suit)));
const sign = kept((_, suit) => printed((pen) => drawPip(pen, suit as Suit, 0, 0, 24, PAPER)));
const slot = kept((wide) => printed((pen) => pen.rect(-24, -35, wide, 70, PAPER, { radius: 3.6, stroke: 0.7 })));

function lay(r3: Renderer3D, parts: readonly Printed[], height: number, press = PRESS, color?: Color, turned = false): void {
  r3.push();
  r3.translate(0, height, 0);
  if (turned) r3.rotateY(Math.PI);
  r3.scale(1, press, 1);
  for (const { mesh, color: own } of parts) r3.mesh(mesh, 0, 0, 0, color ?? own);
  r3.pop();
}

export function drawBlank(r3: Renderer3D): void {
  r3.material('matte');
  drawBody(r3, REAL_SHAPE, EDGE);
}
function drawSide(r3: Renderer3D, side: 'face' | 'back', print = side === 'face' ? linen() : back()): void {
  pushSide(r3, REAL_SHAPE, side);
  r3.material('satin');
  lay(r3, paper(), 0);
  lay(r3, print, 0.0008);
  r3.pop();
}
/** Every hidden card is the same one. */
export function drawHidden(r3: Renderer3D): void {
  drawBlank(r3);
  drawSide(r3, 'back');
}
/** Of a card that another one covers, where it cannot be taken: in the shade. */
export function drawShaded(r3: Renderer3D): void {
  drawBlank(r3);
  pushSide(r3, REAL_SHAPE, 'face');
  r3.material('matte');
  lay(r3, paper(), 0, PRESS, SHADED);
  r3.pop();
}
export function drawOpen(r3: Renderer3D): void {
  drawBlank(r3);
  drawSide(r3, 'face');
}
/** For less than a second, and up to twenty at once in a deal: without the threads of its linen. */
export function drawTurning(r3: Renderer3D): void {
  drawHidden(r3);
  drawSide(r3, 'face', []);
}
const SIGN = 24;
/** One of the shapes above, in this ink, from the middle of the face. */
function stamp(r3: Renderer3D, parts: readonly Printed[], x: number, y: number, height: number, size: number, color: Color, turned = false, wide = size): void {
  r3.push();
  r3.translate(x / 48, 0, y / 48);
  r3.scale(wide, 1, size);
  lay(r3, parts, height, PRESS, color, turned);
  r3.pop();
}
/** All that is printed on an open card, without a shine: the ink stays dark under the lamp. The group is that of the card. `strip`: the units that another card leaves of it; `isSide`: that card leaves its left side. */
export function drawInk(r3: Renderer3D, rank: number, suit: Suit, label: string, strip = 99, isSide = false, size = 1): void {
  const own = inkOf(suit);
  const ink = own === RED ? DEEP : own;
  const pip = ({ x, y, size, turned, paper: isPaper }: Pip, height = 0.002) => {
    if (y - size / 2 + 35 < strip) stamp(r3, sign(0, suit), x, y, height, size / SIGN, isPaper ? PAPER : ink, turned);
  };
  pushSide(r3, REAL_SHAPE, 'face');
  r3.material('matte');
  const { parts, squeeze } = letter(0, 0, label);
  const index = indexPip(isSide);
  const from = (y: number) => (y + 35) * size - 35;
  stamp(r3, parts, INDEX.left, from(INDEX.y), 0.002, size, ink, false, squeeze * size);
  pip({ ...index, y: from(index.y), size: index.size * size });
  if (!isSide) {
    if (rank < 11) pipsOf(rank, suit).forEach((one, i) => pip(one, 0.002 + 0.0012 * (rank === 1 ? i : 0)));
    else if (strip > PICTURE.person.foot - FRAME.y * PICTURE.person.size + 35) r3.still(`figure ${rank} ${suit}`, bake, (model) => drawPerson(model, rank, suit));
  }
  r3.pop();
}
/** A figure, whole: one model for its many inks. */
function drawPerson(r3: Renderer3D, rank: number, suit: Suit): void {
  const { foot, size } = PICTURE.person;
  r3.material('matte');
  r3.push();
  r3.translate(0, 0, foot / 48);
  r3.scale(size, 1, size);
  lay(r3, figure(rank, suit), 0.002);
  lay(r3, frame(), 0.002);
  lay(r3, belt(), 0.0105);
  r3.pop();
}

// The table --------------------------------------------------------------------------------------------------------

/** The cloth goes on to a rail of dark wood, far around the cards. */
export function drawCloth(r3: Renderer3D, wide: number, deep: number): void {
  r3.material('felt', 3);
  r3.box(0, -0.15, 0, wide, 0.3, deep, CLOTH, 0);
  r3.material('varnish', 7);
  for (const end of [-1, 1]) {
    r3.box(0, 0, end * (deep / 2 + 0.3), wide + 1.2, 0.5, 0.6, WOOD, 0.2);
    r3.box(end * (wide / 2 + 0.3), 0, 0, 0.6, 0.5, deep + 1.2, WOOD, 0.2);
  }
}
/** The soft edge of the shadow of a card, on the cloth only: what lies on it hides the rest. `lit` cloth goes darker towards the card. */
const shade = kept(() => printed((pen) => {
  for (let i = 0; i < 6; i++) {
    const out = 3.6 - 0.72 * i;
    pen.rect(-24 - out + 0.9, -35 - out + 1.3, 48 + 2 * out, 70 + 2 * out, mix(CLOTH, NIGHT, 0.1 + 0.11 * i), { radius: 3.6 + out });
  }
}));
/** The group stands on the cloth, turned as the card is. */
export function drawShade(r3: Renderer3D): void {
  r3.still('shade', bake, (model) => {
    model.material('felt', 3);
    lay(model, shade(), 0.0006, 0.3);
  });
}

/** The pack in its box, closed: the only thing beside the cards. */
export function drawPack(r3: Renderer3D): void {
  r3.material('satin');
  r3.box(0, 0.17, 0, 1.1, 0.34, 1.56, mix(NAVY, NIGHT, 0.15), 0.025);
  r3.box(0, 0.17, 0.02, 1.02, 0.3, 1.56, EDGE, 0.01);
  r3.translate(0, 0.341, 0);
  lay(r3, back(), 0, 0.3);
}

/** The place of a pile, sewn in the cloth from its left edge, with the sign of its family in the middle. `wide`: less than a card when the next one covers a part of it. */
export function drawPlace(r3: Renderer3D, suit: Suit | null, wide = 48): void {
  r3.material('felt', 3);
  lay(r3, slot(wide), 0, 1, SEAM);
  if (suit === null) return;
  r3.translate((wide / 2 - 24) / 48, 0, 0);
  lay(r3, sign(0, suit), 0, 1, SEAM);
}

/** Chalk or thread, on a place that says what it is for. Part of a model: it is made once. */
export function drawPlaceMark(r3: Renderer3D, mark: Mark, slate = false): void {
  lay(r3, printed((pen) => mark(pen, 0, 0, slate ? mix(SLATE, PAPER, 0.62) : SEAM)), 0);
}
/** A slab of slate let into the cloth, for a card that is kept aside. The group is that of the place. */
export function drawSlate(r3: Renderer3D): void {
  // The finest grain there is: that of `stone` is for a wall, too coarse so near.
  r3.material('fur', 6);
  r3.box(0, -0.052, 0, 1.09, 0.1, 1.55, mix(SLATE, NIGHT, 0.55), 0.03);
  r3.box(0, -0.0505, 0, 1.05, 0.1, 1.51, SLATE, 0.02);
}

const again = kept(() => printed((pen) => drawAgain(pen, 0, 0, PAPER)));
/** On the place of the stock once it is empty: it can begin again. The group is that of the place. */
export function drawAgainSign(r3: Renderer3D): void {
  r3.material('matte');
  lay(r3, again(), 0.004);
}

const ring = (pen: Print<null>, out: number, stroke: number, color: Color) => pen.rect(-24 - out, -35 - out, 48 + 2 * out, 70 + 2 * out, color, { radius: 3.6 + out, stroke });
/** Around a card, over a dark band: one line of brass for the cards that are meant; two white ones for a place that can take them, and the outer one larger for the best. */
const marks = kept((target, strong) => [
  printed((pen) => ring(pen, target ? 4.6 : 3.4, target ? 4.6 : 3.4, NIGHT)),
  printed((pen) => {
    ring(pen, target ? 4.2 : 2.9, target ? (strong ? 2 : 1) : 1.8, target ? PAPER : BRASS);
    if (target) ring(pen, 1.6, 0.9, PAPER);
  }),
]);
export function drawMark(r3: Renderer3D, target: boolean, strong: boolean): void {
  const [band, lines] = marks(+target, +strong);
  r3.material('matte');
  lay(r3, band, 0.002);
  r3.glow(strong ? 0.7 : 0.4);
  lay(r3, lines, 0.005);
}

const refusedMark = kept(() => printed((pen) => {
  ring(pen, 2.4, 2.2, PAPER);
  ring(pen, 1.7, 1.1, DEEP);
}));
/** Around a refused card: a thin line of ink red on ivory, never lifted. */
export function drawRefused(r3: Renderer3D): void {
  r3.material('matte');
  lay(r3, refusedMark(), 0.003);
}

/** One large warm lamp over the table, a room in the dark around it. */
export const underLamp = ({ key, sky, bounce, around }: (typeof LIGHTS)['day']): Mood => ({
  key: { direction: [-0.34, 0.86, -0.38], color: key, soft: 0.13 },
  shadow: 1,
  pool: { full: 2.2, end: 9.5, rest: around },
  sky,
  bounce,
  rim: { direction: [0.66, 0.3, -0.68], color: [0.2, 0.2, 0.24] },
  window: { direction: [-0.3, 0.8, -0.52], outer: 0.9, inner: 0.985, color: [1.9, 1.5, 1] },
  occlusion: { radius: 0.35, strength: 0.8 },
  exposure: 1,
  saturation: 0.94,
  vignette: 0.42,
  shine: 0,
  backdrop: { top: [0.012, 0.01, 0.01], middle: [0.05, 0.034, 0.024], bottom: [0.03, 0.02, 0.015], horizon: 0.36 },
});
