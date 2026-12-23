/** The customers: animals turned in wood, with a coloured coat. They stand on their origin and are 2.6 metres tall. */
import type { Paint } from '../../gl3d/toys/paints';
import { ball, block, cone, createToy, eye, type Part, rod, type Toy } from '../../gl3d/toys/toy';

const body = (coat: Paint): readonly Part[] => [
  rod('walnut', 0, 0.07, 0, 1.02, 0.14),
  ball(coat, 0, 0.72, 0, 1.12, 1.4, 1),
  rod('brass', 0, 1.27, 0, 0.72, 0.09),
  ball('brass', 0, 0.96, 0.47, 0.11),
  ball('brass', 0, 0.68, 0.5, 0.11),
];
const paws = (fur: Paint): readonly Part[] => [ball(fur, -0.52, 0.86, 0.26, 0.3), ball(fur, 0.52, 0.86, 0.26, 0.3)];
const look = (muzzle: Paint, nose: Paint): readonly Part[] => [
  ...eye(-0.22, 1.9, 0.44, 0.24),
  ...eye(0.22, 1.9, 0.44, 0.24),
  ball(muzzle, 0, 1.66, 0.42, 0.42, 0.3, 0.3),
  ball(nose, 0, 1.76, 0.57, 0.15, 0.11, 0.1),
  ball('ink', 0, 1.6, 0.56, 0.2, 0.035, 0.05),
  ball('pink', -0.36, 1.68, 0.38, 0.15, 0.1, 0.1),
  ball('pink', 0.36, 1.68, 0.38, 0.15, 0.1, 0.1),
];
const head = (fur: Paint): Part => ball(fur, 0, 1.8, 0, 1.1, 1, 1);

const bear = createToy(body('blue'), paws('wood'), head('wood'), look('cream', 'ink'),
  ball('wood', -0.43, 2.22, 0, 0.4), ball('wood', 0.43, 2.22, 0, 0.4), ball('cream', -0.43, 2.22, 0.12, 0.22), ball('cream', 0.43, 2.22, 0.12, 0.22));
const rabbit = createToy(body('red'), paws('white'), head('white'), look('cream', 'red'),
  ball('white', -0.24, 2.5, 0, 0.28, 0.86, 0.24, 0.12), ball('white', 0.24, 2.5, 0, 0.28, 0.86, 0.24, -0.12),
  ball('pink', -0.24, 2.5, 0.09, 0.14, 0.6, 0.12, 0.12), ball('pink', 0.24, 2.5, 0.09, 0.14, 0.6, 0.12, -0.12));
const cat = createToy(body('green'), paws('orange'), head('orange'), look('white', 'pink'),
  cone('orange', -0.36, 2.3, 0, 0.42, 0.46, 0.2), cone('orange', 0.36, 2.3, 0, 0.42, 0.46, -0.2),
  block('walnut', 0, 2.24, 0.24, 0.08, 0.16, 0.12), block('walnut', -0.14, 2.21, 0.24, 0.07, 0.13, 0.12), block('walnut', 0.14, 2.21, 0.24, 0.07, 0.13, 0.12));
const mouse = createToy(body('yellow'), paws('grey'), head('grey'), look('cream', 'red'),
  ball('grey', -0.52, 2.24, 0, 0.62, 0.62, 0.2), ball('grey', 0.52, 2.24, 0, 0.62, 0.62, 0.2), ball('pink', -0.52, 2.24, 0.08, 0.4, 0.4, 0.14), ball('pink', 0.52, 2.24, 0.08, 0.4, 0.4, 0.14));
const owl = createToy(body('teal'), paws('purple'), head('purple'), ball('cream', -0.24, 1.88, 0.32, 0.54, 0.54, 0.4), ball('cream', 0.24, 1.88, 0.32, 0.54, 0.54, 0.4),
  eye(-0.23, 1.9, 0.5, 0.3), eye(0.23, 1.9, 0.5, 0.3), cone('orange', 0, 1.64, 0.52, 0.2, 0.24, Math.PI),
  cone('purple', -0.38, 2.28, 0, 0.28, 0.4, 0.35), cone('purple', 0.38, 2.28, 0, 0.28, 0.4, -0.35));

export const CUSTOMERS: readonly Toy[] = [bear, rabbit, cat, mouse, owl];
