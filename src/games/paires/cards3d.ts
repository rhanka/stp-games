/** The cards of the 3D view: thick board, a lacquered back with a brass figure, and the face drawn by `art.ts` on ivory paper. */
import type { Color, Theme } from '../../gl/types';
import { type CardShape, drawBody, pushSide } from '../../gl3d/cards/card';
import { LAYER, type Print, print } from '../../gl3d/cards/print';
import type { Renderer3D } from '../../gl3d/types';
import { type FaceTheme, drawFace } from './art';
import { LETTERS } from './letters';
import { getFace } from './rules';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];

/** Length of a card, as a share of its width. */
export const LONG = 1.3;
export const shapeOf = (width: number): CardShape => ({ width, length: width * LONG, thickness: width * 0.075, radius: width * 0.1 });

export const PAPER = hex(0xfaf0da);
const EDGE = hex(0xe9d9b8);
/** A fine line around the face. */
const LINE = hex(0xe3cfa2);
const LACQUER = hex(0x133b35);
const BRASS = hex(0xe8bd6a);
export const BACK_COLORS = { lacquer: LACQUER, brass: BRASS } as const;
export const WON = hex(0x23662f);
/** The colours of the theme by day, a little darker, for the light of the table makes them lighter. Paper and ink are the same in the evening. */
export const FACE_THEME: FaceTheme = {
  text: hex(0x2c1a0f),
  background: hex(0xfbf3e3),
  pieces: [hex(0x1b5c96), hex(0x86491f), hex(0xa8321c), hex(0x1a6062), hex(0x286a3a), hex(0xc58a1c), hex(0x6d4a9e), hex(0xa42e60)] as unknown as Theme['pieces'],
};

/** Units of a print: a card is 100 wide and 130 long. */
const WIDTH = 100;
const NAME = 21;
const NAME_WIDTH = 80;

type FacePen = Print<FaceTheme>;
const onSide = (r3: Renderer3D, shape: CardShape, side: 'face' | 'back', draw: (pen: FacePen) => void) => {
  pushSide(r3, shape, side);
  r3.material('matte');
  print(r3, FACE_THEME, LETTERS, WIDTH, shape.width, draw);
  r3.pop();
};

/** The same figure as the back of the 2D cards. */
function drawBack(r3: Renderer3D, shape: CardShape): void {
  pushSide(r3, shape, 'back');
  r3.material('varnish');
  print(r3, FACE_THEME, LETTERS, WIDTH, shape.width, (pen) => pen.rect(-46.5, -61.5, 93, 123, LACQUER, { radius: 7.5 }));
  r3.translate(0, LAYER, 0);
  r3.material('brass');
  print(r3, FACE_THEME, LETTERS, WIDTH, shape.width, (pen) => {
    pen.rect(-41, -56, 82, 112, BRASS, { radius: 5, stroke: 1.8 });
    for (const x of [-25, 0, 25]) {
      for (const y of [-34, 0, 34]) if (x !== 0 || y !== 0) pen.circle(x, y, 2.8, BRASS);
    }
    pen.poly([0, -30, 21, 0, 0, 30, -21, 0], BRASS);
  });
  r3.material('varnish');
  r3.translate(0, 2 * LAYER, 0);
  print(r3, FACE_THEME, LETTERS, WIDTH, shape.width, (pen) => pen.circle(0, 0, 10, LACQUER));
  r3.material('brass');
  r3.translate(0, LAYER, 0);
  print(r3, FACE_THEME, LETTERS, WIDTH, shape.width, (pen) => pen.circle(0, 0, 4.5, BRASS));
  r3.pop();
}

/** The box of the game, closed, with the figure of the cards on its lid. It stands on the table. */
export function drawBox(r3: Renderer3D): void {
  const lid: CardShape = { width: 2.7, length: 2.7 * LONG, thickness: 0.34, radius: 0.12 };
  r3.material('varnish', 9);
  r3.box(0, 0.4, 0, 2.6, 0.8, 2.6 * LONG + 0.02, LACQUER, 0.05);
  r3.material('brass');
  r3.box(0, 0.79, 0, 2.66, 0.05, 2.66 * LONG, BRASS, 0.02);
  r3.push();
  r3.translate(0, 0.97, 0);
  r3.material('varnish', 9);
  r3.box(0, 0, 0, lid.width, lid.thickness, lid.length, LACQUER, 0.06);
  // Its back is up.
  r3.rotateZ(Math.PI);
  drawBack(r3, lid);
  r3.pop();
}

/** A card that nobody has turned: its face is blank, in the scene too. */
export function drawHidden(r3: Renderer3D, shape: CardShape): void {
  r3.material('matte');
  drawBody(r3, shape, EDGE);
  drawBack(r3, shape);
}

export function drawOpen(r3: Renderer3D, shape: CardShape, faceId: string): void {
  drawHidden(r3, shape);
  onSide(r3, shape, 'face', (pen) => {
    const { name } = getFace(faceId);
    pen.rect(-47.5, -62.5, 95, 125, PAPER, { radius: 8.5 });
    pen.rect(-43.5, -58.5, 87, 117, LINE, { radius: 6, stroke: 1 });
    drawFace(pen, faceId, 0, -14, 54);
    pen.word(name, 0, 45, Math.min(NAME, NAME_WIDTH / pen.measure(name, 1)), FACE_THEME.text, PAPER);
  });
}

/** Of a pair that is won: a green line around the face, and a seal with a tick on its corner. */
export function drawWon(r3: Renderer3D, shape: CardShape): void {
  pushSide(r3, shape, 'face');
  r3.material('matte');
  // Over the paper and what is drawn on it.
  r3.translate(0, 10 * LAYER, 0);
  print(r3, FACE_THEME, LETTERS, WIDTH, shape.width, (pen) => pen.rect(-46, -61, 92, 122, WON, { radius: 7.5, stroke: 3.6 }));
  const unit = shape.width / WIDTH;
  r3.translate(40 * unit, 0, -55 * unit);
  r3.material('brass');
  r3.cylinder(0, 2.2 * unit, 0, 14 * unit, 4.4 * unit, BRASS);
  r3.material('matte');
  r3.cylinder(0, 2.8 * unit, 0, 11.8 * unit, 5.6 * unit, WON);
  r3.translate(0, 5.6 * unit, 0);
  print(r3, FACE_THEME, LETTERS, WIDTH, shape.width, (pen) => {
    pen.line(-5.6, 0.4, -1.6, 4.6, 3.2, PAPER);
    pen.line(-1.6, 4.6, 6, -4.2, 3.2, PAPER);
  });
  r3.pop();
}
