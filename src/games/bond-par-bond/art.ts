/** The toys of the pond, in metres: one stone is 0.8 wide. The frog is the one of the box of the game. */
import { ball, createToy, eye, type Part, rod, smile } from '../../gl3d/toys/toy';

const face: readonly Part[] = [
  ball('green', 0, 0.58, 0.06, 0.76, 0.5, 0.58),
  ball('green', -0.2, 0.82, 0.08, 0.29),
  ball('green', 0.2, 0.82, 0.08, 0.29),
  ...smile(0, 0.49, 0.325, 0.32, 0.36),
  ball('pink', -0.27, 0.57, 0.25, 0.1, 0.09, 0.06),
  ball('pink', 0.27, 0.57, 0.25, 0.1, 0.09, 0.06),
];
const eyes = [...eye(-0.2, 0.85, 0.16, 0.22), ...eye(0.2, 0.85, 0.16, 0.22)];
const closed = [...smile(-0.2, 0.83, 0.24, 0.17, 0.2, 0.03), ...smile(0.2, 0.83, 0.24, 0.17, 0.2, 0.03)];
const toes = (x: number, y: number, z: number): readonly Part[] => [
  ball('orange', x - 0.08, y, z, 0.1), ball('orange', x, y, z + 0.03, 0.1), ball('orange', x + 0.08, y, z, 0.1),
];
const sitting: readonly Part[] = [
  ball('green', 0, 0.3, 0, 0.64, 0.54, 0.54),
  ball('cream', 0, 0.27, 0.12, 0.44, 0.42, 0.34),
  ball('green', -0.32, 0.17, -0.03, 0.27, 0.33, 0.42),
  ball('green', 0.32, 0.17, -0.03, 0.27, 0.33, 0.42),
  rod('green', -0.22, 0.17, 0.22, 0.12, 0.3, -0.1),
  rod('green', 0.22, 0.17, 0.22, 0.12, 0.3, 0.1),
  ...toes(-0.23, 0.04, 0.28), ...toes(0.23, 0.04, 0.28),
];
export const frog = createToy(sitting, face, eyes);
export const frogBlinks = createToy(sitting, face, closed);
/** In the air: long legs behind, arms in front. */
export const frogHops = createToy(
  ball('green', 0, 0.32, 0, 0.56, 0.54, 0.48),
  ball('cream', 0.02, 0.3, 0.12, 0.38, 0.4, 0.28),
  rod('green', -0.28, 0.08, 0, 0.13, 0.42, -0.75),
  rod('green', -0.13, 0.02, 0, 0.13, 0.42, -0.45),
  toes(-0.44, -0.08, 0.02), toes(-0.25, -0.18, 0.02),
  rod('green', 0.33, 0.44, 0.06, 0.11, 0.3, -1.1),
  toes(0.48, 0.5, 0.06),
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
