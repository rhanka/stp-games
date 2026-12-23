/** What the cards of the 3D view lie on: a tray of green cloth with the place of each pile, and a shelf that shows the four families to the eye. */
import type { Color } from '../../gl/types';
import { mix } from '../../gl/color';
import type { BoardSize } from '../../gl3d/board/board';
import { drawTray } from '../../gl3d/cards/around';
import { type CardPose, pushCard } from '../../gl3d/cards/card';
import { WOODS } from '../../gl3d/places/table';
import { type Point2, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { SHAPE, drawArrowPrint, drawRing, drawSign } from './cards3d';
import { SUITS } from './rules';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const CLOTH = hex(0x2c6a4a);
const DARK = hex(0x1f5138);
/** The outline of an empty place, and the sign of a family: ivory, half way into the cloth. */
const LINE = mix(CLOTH, WOODS.boxwood, 0.36);
const SIGN = mix(DARK, WOODS.boxwood, 0.62);

/** The slope of the shelf, in radians, and the height of its foot. */
export const SHELF = { tilt: 0.42, foot: 0.12 } as const;

type Slots = readonly { pose: Readonly<CardPose> }[];

/** Stock and waste, then the seven columns. */
export function drawMat(r3: Renderer3D, rim: number, size: BoardSize, slots: Slots): void {
  drawTray(r3, rim, size, CLOTH);
  slots.forEach(({ pose }, i) => {
    if (i >= 2 && i < 6) return;
    pushCard(r3, pose);
    r3.material('felt', 3);
    drawRing(r3, LINE, 1);
    r3.pop();
  });
}

let section: ReturnType<typeof plate> | null = null;

/** The four families: a wedge of the wood of the frame, with a lip that holds the cards, and cloth on its slope. */
export function drawShelf(r3: Renderer3D, slots: Slots): void {
  const families = SUITS.map((suit) => slots[2 + suit].pose);
  const [first, last] = [families[0], families[3]];
  const wide = last.x - first.x + SHAPE.width + 0.2;
  const cos = Math.cos(SHELF.tilt);
  const front = first.z + (SHAPE.length / 2) * cos;
  const deep = SHAPE.length * cos + 0.06;
  // Across the shelf: x goes back, y up. The slope is the plane under the cards.
  const foot = SHELF.foot - 0.015;
  const points: Point2[] = [[-0.09, 0], [deep + 0.09, 0], [deep + 0.09, foot + deep * Math.tan(SHELF.tilt) + 0.03], [deep, foot + deep * Math.tan(SHELF.tilt) + 0.03], [deep, foot + deep * Math.tan(SHELF.tilt)],
    [0, foot], [-0.01, foot + 0.075], [-0.09, foot + 0.05]];
  section ??= plate(points, wide, 0.012);
  r3.push();
  r3.translate((first.x + last.x) / 2, 0, front);
  // x of the section goes to -z.
  r3.rotateY(Math.PI / 2);
  r3.material('varnish', 11);
  r3.mesh(section, 0, 0, 0, WOODS.frame);
  r3.pop();
  families.forEach((pose, suit) => {
    r3.push();
    r3.translate(pose.x, pose.y, pose.z);
    r3.rotateX(SHELF.tilt);
    r3.material('felt', 4);
    r3.box(0, -0.006, 0, SHAPE.width + 0.02, 0.02, SHAPE.length, DARK, 0);
    r3.translate(0, 0.006, 0);
    drawSign(r3, SUITS[suit], 30, SIGN);
    r3.pop();
  });
  // A line of brass on the lip.
  r3.material('brass');
  r3.box((first.x + last.x) / 2, foot + 0.066, front + 0.045, wide - 0.05, 0.012, 0.03, WOODS.brass);
}

/** On the place of the stock when it is empty: a touch makes it again. */
export function drawArrow(r3: Renderer3D, pose: Readonly<CardPose>): void {
  pushCard(r3, pose);
  r3.material('matte');
  drawArrowPrint(r3, WOODS.boxwood);
  r3.pop();
}
