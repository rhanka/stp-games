/** The toys of the pond, in metres: one stone is 0.8 wide. */
import { ball, block, cone, createToy, eye, rod, wheel } from '../../gl3d/toys/toy';

const face = [
  ball('green', 0, 0.55, 0.08, 0.6, 0.42, 0.5),
  ball('green', -0.17, 0.74, 0.12, 0.24),
  ball('green', 0.17, 0.74, 0.12, 0.24),
  ball('ink', 0, 0.5, 0.32, 0.27, 0.035, 0.04),
  ball('pink', -0.22, 0.52, 0.25, 0.11, 0.07, 0.08),
  ball('pink', 0.22, 0.52, 0.25, 0.11, 0.07, 0.08),
];
const eyes = [...eye(-0.17, 0.77, 0.2, 0.17), ...eye(0.17, 0.77, 0.2, 0.17)];
const closed = [ball('ink', -0.17, 0.75, 0.24, 0.15, 0.03, 0.04), ball('ink', 0.17, 0.75, 0.24, 0.15, 0.03, 0.04)];
const sitting = [
  ball('green', 0, 0.26, 0, 0.56, 0.46, 0.48),
  ball('cream', 0, 0.25, 0.14, 0.36, 0.34, 0.24),
  ball('leaf', -0.27, 0.15, -0.02, 0.24, 0.28, 0.36),
  ball('leaf', 0.27, 0.15, -0.02, 0.24, 0.28, 0.36),
  ball('orange', -0.2, 0.04, 0.2, 0.2, 0.08, 0.22),
  ball('orange', 0.2, 0.04, 0.2, 0.2, 0.08, 0.22),
];
export const frog = createToy(sitting, face, eyes);
export const frogBlinks = createToy(sitting, face, closed);
/** In the air: long legs behind, arms in front. */
export const frogHops = createToy(
  ball('green', 0, 0.3, 0, 0.5, 0.5, 0.44),
  ball('cream', 0.02, 0.28, 0.14, 0.32, 0.36, 0.22),
  rod('leaf', -0.26, 0.06, 0, 0.11, 0.42, -0.75),
  rod('leaf', -0.12, 0.02, 0, 0.11, 0.42, -0.45),
  ball('orange', -0.42, -0.1, 0.02, 0.2, 0.09, 0.2, 0.5),
  ball('orange', -0.23, -0.16, 0.02, 0.2, 0.09, 0.2, 0.5),
  rod('leaf', 0.28, 0.42, 0.06, 0.09, 0.3, -1.1),
  ball('orange', 0.42, 0.49, 0.06, 0.13),
  face, eyes,
);

/** A berry on its stem: the origin is in its middle. */
export const berry = createToy(
  ball('red', 0, 0, 0, 0.44, 0.42, 0.44),
  ball('white', -0.09, 0.09, 0.17, 0.09, 0.07, 0.05),
  ball('leaf', -0.11, 0.21, 0, 0.24, 0.07, 0.16, -0.35),
  ball('leaf', 0.11, 0.21, 0, 0.24, 0.07, 0.16, 0.35),
);
/** The brass hook that holds it over a stone, from the water behind. */
export const hook = createToy(
  rod('brass', 0, 1.12, 0, 0.055, 2.24),
  ball('brass', 0, 2.26, 0, 0.12),
  ball('brass', 0, 0.05, 0, 0.22, 0.12, 0.22),
);

export const lily = createToy(
  rod('green', 0, 0.02, 0, 0.62, 0.05),
  ball('pink', 0.05, 0.1, 0, 0.2, 0.14, 0.2),
  ball('white', 0.05, 0.16, 0, 0.1, 0.08, 0.1),
);
export const reed = createToy(
  rod('leaf', -0.12, 0.5, 0, 0.05, 1, 0.12),
  rod('leaf', 0.02, 0.62, 0.02, 0.05, 1.25),
  rod('leaf', 0.17, 0.42, 0, 0.05, 0.85, -0.16),
  ball('walnut', 0.02, 1.2, 0.02, 0.15, 0.42, 0.15),
  ball('walnut', -0.18, 0.98, 0, 0.13, 0.34, 0.13, 0.12),
);
export const daisy = createToy(
  rod('leaf', 0, 0.12, 0, 0.04, 0.24),
  ball('white', 0, 0.26, 0, 0.26, 0.08, 0.26),
  ball('yellow', 0, 0.3, 0, 0.12, 0.08, 0.12),
);
export const duck = createToy(
  ball('yellow', 0, 0.16, 0, 0.62, 0.36, 0.4),
  ball('yellow', -0.3, 0.27, 0, 0.2, 0.14, 0.18, 0.6),
  ball('yellow', 0.2, 0.44, 0, 0.32),
  ball('orange', 0.4, 0.42, 0, 0.18, 0.08, 0.14),
  ball('ink', 0.26, 0.5, 0.13, 0.06),
  ball('orange', -0.03, 0.2, 0.17, 0.3, 0.17, 0.1),
);
export const flagPole = createToy(rod('brass', 0, 1.05, 0, 0.07, 2.1), ball('brass', 0, 2.14, 0, 0.15));

/** Bricks, a pencil pot and a ball, left on the table behind the pond. */
export const bricks = createToy(
  block('red', -0.5, 0.3, 0, 0.9, 0.6, 0.6, 0.05),
  block('yellow', 0.5, 0.3, 0, 0.9, 0.6, 0.6, 0.05),
  block('blue', 0.02, 0.9, 0, 0.9, 0.6, 0.6, 0.05),
  cone('green', 0.02, 1.5, 0, 0.8, 0.6),
);
export const pot = createToy(
  rod('teal', 0, 0.45, 0, 0.8, 0.9),
  rod('brass', 0, 0.82, 0, 0.84, 0.08),
  rod('yellow', -0.18, 1.1, 0, 0.1, 1, 0.16),
  rod('red', 0.05, 1.2, -0.1, 0.1, 1.1, -0.04),
  rod('blue', 0.22, 1.05, 0.05, 0.1, 0.9, -0.22),
  cone('pine', -0.27, 1.64, 0, 0.1, 0.16, 0.16),
  cone('pine', 0.07, 1.82, -0.1, 0.1, 0.16, -0.04),
  cone('pine', 0.33, 1.55, 0.05, 0.1, 0.16, -0.22),
);
export const cart = createToy(
  block('orange', 0, 0.5, 0, 1.5, 0.45, 0.8, 0.06),
  wheel('walnut', -0.45, 0.25, 0.42, 0.5, 0.1),
  wheel('walnut', 0.45, 0.25, 0.42, 0.5, 0.1),
  wheel('brass', -0.45, 0.25, 0.48, 0.18, 0.05),
  wheel('brass', 0.45, 0.25, 0.48, 0.18, 0.05),
  ball('red', -0.35, 0.86, 0, 0.42),
  ball('blue', 0.08, 0.86, 0.05, 0.42),
  ball('yellow', 0.45, 0.84, 0, 0.38),
);
