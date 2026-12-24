/** The fruits and the weights, turned in wood: one metre tall at most, on their origin. Each fruit has an outline of its own. */
import { ball, block, cone, createToy, rod, type Toy } from '../../gl3d/toys/toy';
import type { FruitName } from './texts';

export const FRUITS: Readonly<Record<FruitName, Toy>> = {
  apple: createToy(ball('red', -0.13, 0.42, 0, 0.66, 0.8, 0.8), ball('red', 0.13, 0.42, 0, 0.66, 0.8, 0.8), rod('walnut', 0.02, 0.86, 0, 0.07, 0.24, -0.15), ball('leaf', 0.19, 0.9, 0.02, 0.32, 0.13, 0.16, 0.4)),
  pear: createToy(ball('green', 0, 0.36, 0, 0.8, 0.72, 0.8), ball('green', 0, 0.68, 0, 0.46, 0.52, 0.46), rod('walnut', 0.03, 0.96, 0, 0.07, 0.2, -0.2)),
  pineapple: createToy(ball('orange', 0, 0.36, 0, 0.62, 0.72, 0.62), [[-0.16, 0.42], [0.16, 0.42], [0, 0.28], [0, 0.55]].map(([x, y]) => ball('brass', x, y, 0.27, 0.11)),
    cone('leaf', -0.15, 0.8, 0, 0.2, 0.34, 0.5), cone('leaf', 0.15, 0.8, 0, 0.2, 0.34, -0.5), cone('leaf', 0, 0.85, 0.02, 0.22, 0.42)),
  grapes: createToy([[-0.27, 0.66], [0, 0.68], [0.27, 0.66], [-0.14, 0.42], [0.14, 0.42], [0, 0.18]].map(([x, y]) => ball('purple', x, y, 0, 0.33)), rod('walnut', 0, 0.9, 0, 0.07, 0.2), ball('leaf', 0.16, 0.88, 0.05, 0.34, 0.16, 0.14, 0.3)),
  lemon: createToy(ball('yellow', 0, 0.38, 0, 0.84, 0.66, 0.66), ball('yellow', -0.41, 0.38, 0, 0.2, 0.2, 0.2), ball('yellow', 0.41, 0.38, 0, 0.2, 0.2, 0.2), ball('leaf', 0.1, 0.75, 0, 0.36, 0.15, 0.16, 0.3)),
};
export const FRUIT_NAMES = Object.keys(FRUITS) as FruitName[];
export const WEIGHT = createToy(rod('blue', 0, 0.36, 0, 0.84, 0.72), rod('blue', 0, 0.76, 0, 0.3, 0.12), ball('brass', 0, 0.88, 0, 0.32, 0.24, 0.32));
/** The pole of the scales, one metre high, and its foot. */
export const POLE = createToy(rod('brass', 0, 0.5, -0.2, 0.09, 1), block('walnut', 0, 0.03, -0.2, 0.7, 0.07, 0.4));
