/** The things to put in their place, and the furniture. A thing stands on its origin, looks at the player, and is about one metre wide and tall. */
import { mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import { type Paint, PAINTED } from '../../gl3d/toys/paints';
import { ball, block, cone, createToy, eye, type Part, rod, smile, type Toy, wheel } from '../../gl3d/toys/toy';
import { ROOM, TRAY } from './room';
import type { Spot, Thing } from './words';

const range = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));
/** A bar from one point to another, in the plane of the picture. */
const bar = (paint: Paint, x1: number, y1: number, x2: number, y2: number, z: number, thick: number): Part =>
  block(paint, (x1 + x2) / 2, (y1 + y2) / 2, z, Math.hypot(x2 - x1, y2 - y1) + thick, thick, thick, thick / 2.5, Math.atan2(y2 - y1, x2 - x1));
const sized = ({ parts }: Toy, by: number): Toy =>
  createToy(parts.map((part) => ({ ...part, x: part.x * by, y: part.y * by, z: part.z * by, width: part.width * by, height: part.height * by, depth: part.depth * by, round: part.round * by })));

const RADIUS = 0.45;
const sphere = (paint: Paint): Part => ball(paint, 0, RADIUS, 0, 2 * RADIUS);
const TILT = 0.42;

/** A stripe painted on a ball, across its tilted axis: thin slices that follow its curve, a little out of it. */
const stripe = (paint: Paint, away: number, height: number, slices = away === 0 ? 3 : 8): Part[] => range(slices, (i) => {
  const at = away + ((i + 0.5) / slices - 0.5) * height;
  return rod(paint, -Math.sin(TILT) * at, RADIUS + Math.cos(TILT) * at, 0, 2 * Math.sqrt(RADIUS ** 2 - at ** 2) + 0.018, height / slices + 0.002, TILT);
});
const striped = (ground: Paint, stripes: readonly (readonly [Paint, number, number])[], ...more: Part[]): Toy => {
  const parts = [sphere(ground), ...stripes.flatMap(([paint, away, height]) => stripe(paint, away, height)), ...more];
  // In the flat view, stripes are over their ball.
  return { parts, layers: parts };
};
/** On the front of a ball: to the right, and up. */
const dot = (paint: Paint, right: number, up: number, size: number): Part => {
  const reach = RADIUS - 0.035;
  return ball(paint, reach * Math.sin(right) * Math.cos(up), RADIUS + reach * Math.sin(up), reach * Math.cos(right) * Math.cos(up), size);
};

const gift = (box: Paint, ribbon: Paint): Toy => createToy(
  block(box, 0, 0.33, 0, 0.78, 0.66, 0.7, 0.05), block(box, 0, 0.64, 0, 0.88, 0.16, 0.8, 0.04), block(ribbon, 0, 0.36, 0, 0.17, 0.74, 0.83, 0.02), block(ribbon, 0, 0.36, 0, 0.91, 0.735, 0.15, 0.02),
  ball(ribbon, -0.18, 0.83, 0, 0.34, 0.2, 0.17, 0.4), ball(ribbon, 0.18, 0.83, 0, 0.34, 0.2, 0.17, -0.4), ball(ribbon, 0, 0.77, 0.03, 0.16),
);
const tyres = [-0.3, 0.3].flatMap((x) => [0.25, -0.25].flatMap((z) => [wheel('ink', x, 0.15, z, 0.3, 0.13), wheel('cream', x, 0.15, z * 1.06, 0.14, 0.14)]));
const car = (paint: Paint, roof: Paint): Toy => createToy(
  block(paint, 0, 0.29, 0, 1.02, 0.27, 0.54, 0.11), block('white', -0.05, 0.5, 0, 0.56, 0.24, 0.47, 0.07), block(roof, -0.05, 0.62, 0, 0.56, 0.09, 0.5, 0.04),
  block(roof, -0.05, 0.5, 0, 0.07, 0.24, 0.5, 0.02), ball('yellow', 0.48, 0.32, 0.16, 0.13), ball('yellow', 0.48, 0.32, -0.16, 0.13), tyres,
);
const ears = (paint: Paint, inner: Paint): readonly Part[] => [-1, 1].flatMap((side) => [ball(paint, side * 0.12, 0.8, -0.04, 0.15, 0.46, 0.13, side * -0.16), ball(inner, side * 0.12, 0.8, 0.02, 0.08, 0.32, 0.07, side * -0.16)]);

export const TOYS: Readonly<Record<Thing, Toy>> = {
  ballon: striped('red', [['yellow', 0, 0.16]], ball('white', -0.17, 0.68, 0.3, 0.13, 0.09, 0.06, 0.6)),
  'ballon-raye': striped('white', [['blue', 0.27, 0.13], ['blue', 0, 0.15], ['blue', -0.27, 0.13]]),
  'ballon-pois': createToy(sphere('yellow'), [[0, 0.1], [-0.75, 0.3], [0.75, 0.28], [-0.42, -0.5], [0.45, -0.48], [0, 0.85], [-1.2, -0.25], [1.2, -0.28], [-1.1, 0.9], [1.1, 0.9]].map(([right, up]) => dot('red', right, up, 0.2))),
  livre: createToy(
    block('leaf', 0, 0.46, 0.13, 0.7, 0.9, 0.06, 0.025), block('leaf', 0, 0.46, -0.13, 0.7, 0.9, 0.06, 0.025), block('leaf', -0.33, 0.46, 0, 0.07, 0.9, 0.3, 0.03), block('white', 0.02, 0.46, 0, 0.62, 0.83, 0.2, 0.01),
    wheel('yellow', 0.03, 0.58, 0.165, 0.34, 0.03), ball('white', 0.03, 0.58, 0.18, 0.16, 0.16, 0.03), block('yellow', 0.03, 0.24, 0.165, 0.4, 0.07, 0.02, 0.01), block('yellow', -0.27, 0.46, 0.165, 0.04, 0.8, 0.015, 0.005),
  ),
  chapeau: createToy(rod('pine', 0, 0.06, 0, 1.08, 0.07), ball('pine', 0, 0.26, 0, 0.66, 0.6, 0.66), rod('red', 0, 0.19, 0, 0.68, 0.16), ball('red', 0.3, 0.2, 0.2, 0.2, 0.14, 0.1, 0.4), ball('red', 0.22, 0.2, 0.28, 0.12)),
  parapluie: createToy(
    rod('walnut', 0, 0.38, 0, 0.06, 0.7), bar('walnut', 0, 0.05, 0.12, 0.05, 0, 0.07), bar('walnut', 0.13, 0.06, 0.13, 0.12, 0, 0.06), cone('red', 0, 0.74, 0, 1.04, 0.36), cone('white', 0, 0.745, 0.03, 0.42, 0.37), ball('brass', 0, 0.93, 0, 0.08),
    range(8, (i) => ball(i % 2 ? 'white' : 'red', Math.sin((i / 8) * 2 * Math.PI) * 0.42, 0.57, Math.cos((i / 8) * 2 * Math.PI) * 0.42, 0.25, 0.1, 0.22)),
  ),
  cadeau: gift('blue', 'yellow'),
  'cadeau-grand': gift('blue', 'yellow'),
  'cadeau-petit': sized(gift('blue', 'yellow'), 0.56),
  chat: createToy(
    ball('orange', 0, 0.28, -0.02, 0.56, 0.56, 0.5), ball('white', 0, 0.26, 0.17, 0.32, 0.38, 0.2), ball('orange', 0, 0.67, 0.05, 0.54, 0.46, 0.44), cone('orange', -0.18, 0.9, 0.03, 0.2, 0.22, 0.2), cone('orange', 0.18, 0.9, 0.03, 0.2, 0.22, -0.2),
    eye(-0.12, 0.71, 0.22, 0.13), eye(0.12, 0.71, 0.22, 0.13), ball('white', 0, 0.58, 0.24, 0.22, 0.14, 0.12), ball('pink', 0, 0.63, 0.3, 0.07, 0.05, 0.05), smile(0, 0.565, 0.3, 0.11, 0.14, 0.02),
    bar('orange', 0.26, 0.12, 0.44, 0.34, -0.08, 0.1), ball('white', 0.45, 0.4, -0.08, 0.13), ball('orange', -0.15, 0.06, 0.22, 0.19, 0.12, 0.24), ball('orange', 0.15, 0.06, 0.22, 0.19, 0.12, 0.24), [-0.1, 0, 0.1].map((x) => block('walnut', x, 0.86, 0.15, 0.04, 0.09, 0.06, 0.01)),
  ),
  lapin: createToy(
    ball('white', 0, 0.23, -0.02, 0.54, 0.48, 0.48), ball('cream', 0, 0.22, 0.16, 0.32, 0.34, 0.2), ball('white', 0, 0.54, 0.05, 0.46, 0.4, 0.4), ears('white', 'pink'), eye(-0.11, 0.58, 0.2, 0.12), eye(0.11, 0.58, 0.2, 0.12),
    ball('cream', 0, 0.47, 0.21, 0.2, 0.13, 0.12), ball('pink', 0, 0.51, 0.27, 0.07, 0.05, 0.05), block('white', 0, 0.41, 0.26, 0.07, 0.07, 0.03, 0.01), ball('white', -0.15, 0.05, 0.22, 0.18, 0.1, 0.26), ball('white', 0.15, 0.05, 0.22, 0.18, 0.1, 0.26), ball('white', 0.24, 0.16, -0.18, 0.18),
  ),
  cle: createToy(
    range(20, (i) => ball('brass', Math.sin((i / 20) * 2 * Math.PI) * 0.21, 0.7 + Math.cos((i / 20) * 2 * Math.PI) * 0.21, 0, 0.13)), block('brass', 0, 0.26, 0, 0.13, 0.52, 0.12, 0.04), block('brass', 0, 0.47, 0, 0.24, 0.07, 0.16, 0.02),
    block('brass', 0.16, 0.08, 0, 0.26, 0.11, 0.11, 0.02), block('brass', 0.13, 0.25, 0, 0.2, 0.1, 0.11, 0.02),
  ),
  pomme: createToy(ball('red', 0, 0.38, 0, 0.9, 0.76, 0.86), ball('red', -0.17, 0.5, 0, 0.52, 0.5, 0.62), ball('red', 0.17, 0.5, 0, 0.52, 0.5, 0.62), bar('walnut', 0, 0.7, 0.05, 0.88, 0, 0.07), ball('green', 0.2, 0.85, 0, 0.32, 0.14, 0.12, 0.35), ball('white', -0.23, 0.56, 0.27, 0.13, 0.09, 0.06, 0.6)),
  fleur: createToy(
    ball('leaf', 0, 0.03, 0, 0.4, 0.1, 0.3), rod('leaf', 0, 0.26, 0, 0.07, 0.5), ball('green', -0.17, 0.2, 0.02, 0.32, 0.13, 0.08, -0.5), ball('green', 0.17, 0.28, 0.02, 0.32, 0.13, 0.08, 0.5),
    range(6, (i) => ball('pink', Math.sin(i * (Math.PI / 3)) * 0.2, 0.66 + Math.cos(i * (Math.PI / 3)) * 0.2, 0, 0.25, 0.25, 0.13)), ball('yellow', 0, 0.66, 0.04, 0.24, 0.24, 0.18),
  ),
  voiture: car('red', 'cream'),
  'voiture-grande': car('red', 'cream'),
  'voiture-petite': sized(car('red', 'cream'), 0.56),
  toupie: createToy(
    cone('orange', 0, 0.27, 0, 0.8, 0.5, Math.PI), rod('yellow', 0, 0.54, 0, 0.86, 0.1), rod('blue', 0, 0.61, 0, 0.72, 0.06), rod('yellow', 0, 0.66, 0, 0.5, 0.06), rod('walnut', 0, 0.8, 0, 0.1, 0.24), ball('red', 0, 0.92, 0, 0.16), ball('ink', 0, 0.03, 0, 0.07),
  ),
};

/** A block of the furniture. `layer`: when it is drawn in the flat view, from the back to the front. Things under a piece of furniture come between. */
export interface Block {
  readonly layer: number;
  readonly paint: Paint;
  readonly matter: Material;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly round: number;
  /** Instead of the face of its paint. */
  readonly tone?: Color;
}
const of = (matter: Material, layer: number, paint: Paint, x: number, y: number, z: number, width: number, height: number, depth: number, round = 0.04): Block =>
  ({ layer, paint, matter, x, y, z, width, height, depth, round });
/** Four legs around a middle: those at the back, then those in front of what lies under. */
const legs = (behind: number, before: number, paint: Paint, x: number, z: number, wide: number, deep: number, tall: number, thick: number): Block[] =>
  [-1, 1].flatMap((back) => [-1, 1].map((side) => of('varnish', back < 0 ? behind : before, paint, x + side * wide, tall / 2, z + back * deep, thick, tall, thick)));

const WALL = ROOM.back + 0.02;
export const FURNITURE: readonly Block[] = [
  // The shelf, on its two brackets.
  of('varnish', 0, 'walnut', -0.35, 1.84, WALL + 0.26, 0.1, 0.24, 0.5), of('varnish', 0, 'walnut', 0.75, 1.84, WALL + 0.26, 0.1, 0.24, 0.5),
  of('varnish', 1, 'wood', 0.2, 1.97, WALL + 0.44, 1.6, 0.1, 0.92),
  // The bed: its two ends, its mattress, its cover and its pillow.
  ...legs(2, 4, 'walnut', -1.95, -4.86, 1.32, 0.72, 0.94, 0.17),
  of('varnish', 2, 'walnut', -3.33, 1.0, -4.86, 0.14, 1.9, 1.72, 0.07),
  of('varnish', 4, 'wood', -1.95, 0.93, -4.06, 2.78, 0.2, 0.1), of('cloth', 4, 'white', -1.95, 1.05, -4.86, 2.7, 0.2, 1.6, 0.08), { ...of('cloth', 5, 'teal', -1.62, 1.07, -4.86, 2.02, 0.23, 1.7, 0.08), tone: mix(mix(PAINTED.teal.face, PAINTED.ink.face, 0.3), PAINTED.white.face, 0.16) },
  of('cloth', 5, 'cream', -2.58, 1.12, -4.86, 0.14, 0.17, 1.69, 0.05), of('cloth', 5, 'white', -2.98, 1.23, -4.86, 0.5, 0.2, 1.1, 0.09),
  of('varnish', 5, 'walnut', -0.57, 0.8, -4.86, 0.14, 1.36, 1.72, 0.07),
  // The table.
  ...legs(2, 4, 'wood', 2.25, -4.86, 0.92, 0.6, 1.06, 0.17), of('varnish', 4, 'wood', 2.25, 0.97, -4.2, 1.84, 0.16, 0.08), of('enamel', 5, 'cream', 2.25, 1.13, -4.86, 2.24, 0.14, 1.66, 0.05),
  // The box, open: its far side, its bottom and its ends, then its front.
  of('enamel', 6, 'purple', -2.62, 0.4, -0.53, 1.46, 0.8, 0.1), of('enamel', 6, 'purple', -2.62, 0.17, 0, 1.4, 0.34, 1.04), of('enamel', 6, 'purple', -3.3, 0.4, 0, 0.1, 0.8, 1.16), of('enamel', 6, 'purple', -1.94, 0.4, 0, 0.1, 0.8, 1.16),
  of('enamel', 8, 'purple', -2.62, 0.4, 0.53, 1.46, 0.8, 0.1), of('enamel', 8, 'yellow', -2.62, 0.4, 0.59, 1.47, 0.16, 0.02, 0.01), of('brass', 8, 'brass', -2.62, 0.46, 0.62, 0.22, 0.26, 0.05, 0.02),
  // The chair: its back is behind what sits on it.
  ...legs(6, 8, 'wood', 1.95, 0, 0.54, 0.44, 0.92, 0.14),
  of('varnish', 6, 'wood', 1.41, 1.42, -0.46, 0.13, 1.0, 0.12), of('varnish', 6, 'wood', 2.49, 1.42, -0.46, 0.13, 1.0, 0.12), of('enamel', 6, 'yellow', 1.95, 1.8, -0.46, 1.0, 0.26, 0.09), of('enamel', 6, 'yellow', 1.95, 1.42, -0.46, 1.0, 0.16, 0.09),
  of('enamel', 8, 'yellow', 1.95, 0.97, 0, 1.28, 0.14, 1.08, 0.06),
];
/** After which of these layers a thing is drawn. */
export const LAYER_OF: Readonly<Record<Spot, number>> = { 'etagere:sur': 1, 'lit:sous': 3, 'table:sous': 3, 'lit:sur': 5, 'table:sur': 5, 'boite:dans': 7, 'chaise:sous': 7, 'boite:cote': 8, 'chaise:sur': 8 };
export const LAYERS = 9;
/** The rug: its middle and its size. Then its bands, from the left: how far, and how wide. */
export const RUG = { x: -0.12, z: -1.8, wide: 2.7, deep: 1.7 };
export const BANDS = [[-1.12, 0.12], [-0.86, 0.12], [0.86, 0.12], [1.12, 0.12]] as const;
/** The flags along the lid. */
export const FLAGS = range(9, (i) => ({ x: (i - 4) * 0.8, y: ROOM.wall - 0.06 - 0.16 * (1 - ((i - 4) / 4.6) ** 2), paint: (['red', 'yellow', 'green', 'blue', 'orange'] as const)[i % 5] }));
export const FLAP = { z: (TRAY.back + TRAY.front) / 2, deep: TRAY.front - TRAY.back };
