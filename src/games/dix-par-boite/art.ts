/** The customers: animals turned in wood, with a coloured coat. They stand on their origin and are 2.6 metres tall. */
import type { Paint } from '../../gl3d/toys/paints';
import { ball, block, cone, createToy, eye, type Part, rod, smile, type Toy } from '../../gl3d/toys/toy';

const body = (coat: Paint): readonly Part[] => [
  rod('walnut', 0, 0.07, 0, 1.02, 0.14),
  ball(coat, 0, 0.72, 0, 1.12, 1.4, 1),
  rod('brass', 0, 1.27, 0, 0.72, 0.09),
  ball('brass', 0, 0.96, 0.47, 0.11),
  ball('brass', 0, 0.68, 0.5, 0.11),
];
const paws = (fur: Paint): readonly Part[] => [ball(fur, -0.52, 0.86, 0.26, 0.3), ball(fur, 0.52, 0.86, 0.26, 0.3)];

/** Middle of the head. */
const HEAD = 1.8;
const head = (fur: Paint): Part => ball(fur, 0, HEAD, 0, 1.12, 1.02, 1.04);
/** What is on the front of a head, from its middle. `up`: how far the head looks up, in radians. */
const onHead = (up: number, ...parts: readonly (Part | readonly Part[])[]): readonly Part[] => {
  const [sin, cos] = [Math.sin(up), Math.cos(up)];
  return parts.flat().map((part) => ({ ...part, y: HEAD + part.y * cos + part.z * sin, z: part.z * cos - part.y * sin }));
};
const cheeks = [ball('pink', -0.37, -0.13, 0.34, 0.17, 0.13, 0.13), ball('pink', 0.37, -0.13, 0.34, 0.17, 0.13, 0.13)];
const face = (up: number, muzzle: Paint, nose: Paint): readonly Part[] => onHead(up,
  eye(-0.2, 0.1, 0.42, 0.25), eye(0.2, 0.1, 0.42, 0.25),
  ball(muzzle, 0, -0.18, 0.4, 0.46, 0.32, 0.3), ball(nose, 0, -0.08, 0.545, 0.15, 0.11, 0.11), smile(0, -0.24, 0.55, 0.23, 0.24, 0.036), cheeks);
const beak = (up: number): readonly Part[] => onHead(up,
  ball('cream', -0.22, 0.08, 0.3, 0.5, 0.5, 0.42), ball('cream', 0.22, 0.08, 0.3, 0.5, 0.5, 0.42),
  eye(-0.21, 0.1, 0.46, 0.28), eye(0.21, 0.1, 0.46, 0.28), ball('orange', 0, -0.1, 0.52, 0.16, 0.24, 0.16), cheeks);
const pair = (part: (side: number) => Part): readonly Part[] => [part(-1), part(1)];

const customers = (up: number): readonly Toy[] => [
  // A bear, a rabbit, a cat, a mouse and an owl.
  createToy(body('blue'), paws('wood'), head('wood'), face(up, 'cream', 'ink'),
    pair((side) => ball('wood', side * 0.43, 2.22, -0.04, 0.42, 0.42, 0.3)), pair((side) => ball('cream', side * 0.43, 2.23, 0.09, 0.25, 0.25, 0.12))),
  createToy(body('red'), paws('white'), head('white'), face(up, 'cream', 'red'),
    pair((side) => ball('white', side * 0.24, 2.55, -0.1, 0.28, 0.86, 0.24, side * -0.12)), pair((side) => ball('pink', side * 0.24, 2.55, 0, 0.14, 0.6, 0.12, side * -0.12))),
  createToy(body('green'), paws('orange'), head('orange'), face(up, 'white', 'pink'),
    pair((side) => cone('orange', side * 0.36, 2.3, -0.08, 0.42, 0.46, side * -0.2)),
    onHead(up, [0, -0.14, 0.14].map((x) => block('walnut', x, 0.37, 0.33, 0.07, x ? 0.12 : 0.17, 0.1)))),
  createToy(body('yellow'), paws('grey'), head('grey'), face(up, 'cream', 'red'),
    pair((side) => ball('grey', side * 0.52, 2.24, -0.06, 0.62, 0.62, 0.2)), pair((side) => ball('pink', side * 0.52, 2.24, 0.03, 0.4, 0.4, 0.14))),
  createToy(body('teal'), paws('purple'), head('purple'), beak(up), pair((side) => cone('purple', side * 0.38, 2.28, -0.04, 0.28, 0.4, side * -0.35))),
];
/** For the flat view, straight ahead. */
export const CUSTOMERS = customers(0);
/** For the scene: they look up at the player, who sees them from above. */
export const LOOKING_UP = customers(0.62);
