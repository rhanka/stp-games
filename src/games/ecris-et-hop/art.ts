/** The toys that words make, the snail and what stops it. They stand on their origin, 1.2 to 1.7 metres tall, and look at the player. */
import type { Paint } from '../../gl3d/toys/paints';
import { ball, block, cone, createToy, eye, type Part, rod, type Toy, wheel } from '../../gl3d/toys/toy';
import type { FirstToy } from './words';

export const HALF = Math.PI / 2;
/** A bar from one point to another, in the plane of the picture. */
export const bar = (paint: Paint, x1: number, y1: number, x2: number, y2: number, z: number, thick: number): Part =>
  block(paint, (x1 + x2) / 2, (y1 + y2) / 2, z, Math.hypot(x2 - x1, y2 - y1) + thick, thick, thick, thick / 2.5, Math.atan2(y2 - y1, x2 - x1));
export const range = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));
const tyre = (x: number, size: number, z: number, hub: Paint = 'brass'): readonly Part[] => [wheel('ink', x, size / 2, z, size, 0.2), wheel(hub, x, size / 2, z, size * 0.46, 0.26)];
export const tyres = (xs: readonly number[], size: number, z: number, hub?: Paint): readonly Part[] => xs.flatMap((x) => [...tyre(x, size, z, hub), ...tyre(x, size, -z, hub)]);
const seat = (paint: Paint, x: number, y: number): Part => block(paint, x, y, 0, 0.36, 0.1, 0.22, 0.05);
const cycle = (paint: Paint): Toy => createToy(
  tyre(-0.55, 0.66, 0), tyre(0.55, 0.66, 0),
  bar(paint, -0.55, 0.34, -0.12, 0.42, 0, 0.09), bar(paint, -0.12, 0.42, 0.38, 0.86, 0, 0.09), bar(paint, -0.28, 0.9, -0.12, 0.42, 0, 0.09),
  bar(paint, -0.24, 0.8, 0.38, 0.86, 0, 0.09), bar('grey', 0.38, 1.02, 0.55, 0.34, 0, 0.08), bar('ink', 0.28, 1.08, 0.56, 1.02, 0, 0.09), seat('ink', -0.3, 0.98),
);
/** One turn of a rope, laid in strands of two colours. */
const coil = (radius: number, z: number, count: number): readonly Part[] => range(count, (i) => {
  const [a, b] = [i, i + 1].map((k) => (k / count) * 2 * Math.PI);
  return bar(i % 2 ? 'pine' : 'wood', Math.cos(a) * radius, 0.58 + Math.sin(a) * radius, Math.cos(b) * radius, 0.58 + Math.sin(b) * radius, z, 0.15);
});
const fourLegs = (fur: Paint, x: number): readonly Part[] => [-1, 1].flatMap((side) => [rod(fur, x * side, 0.24, 0.2, 0.17, 0.48), rod(fur, x * side, 0.24, -0.2, 0.17, 0.48)]);
const fruit = (paint: Paint): readonly Part[] => [bar('walnut', 0, 1.02, 0.08, 1.28, 0, 0.09), ball('green', 0.28, 1.2, 0.02, 0.42, 0.2, 0.14, 0.35), ball(paint, 0, 0.5, 0, 1.04, 1, 0.96)];
const van = (paint: Paint, cab: Paint): readonly Part[] => [
  block(cab, 0.56, 0.62, 0, 0.6, 0.72, 0.8, 0.12), block('blue', 0.66, 0.78, 0, 0.44, 0.3, 0.84, 0.05), block(paint, -0.3, 0.8, 0, 1.12, 1.08, 0.88, 0.07),
  block('brass', 0.84, 0.44, 0.24, 0.08, 0.14, 0.16), ...tyres([-0.5, 0.5], 0.46, 0.38),
];
const tail = (paint: Paint, x: number, y: number): Part => cone(paint, x, y, 0, 0.62, 0.5, -HALF);

/** Made once: seen in the landscape, in the thoughts of the snail and in the last garden. */
const FIRST: Readonly<Record<FirstToy, Toy>> = {
  boat: createToy(
    block('red', 0, 0.3, 0, 1.3, 0.4, 0.7, 0.15), block('cream', 0, 0.5, 0, 1.45, 0.1, 0.8, 0.05), rod('walnut', 0, 1.1, 0, 0.09, 1.2),
    cone('white', 0.3, 1.1, 0, 0.6, 0.9), cone('yellow', -0.3, 1, 0, 0.5, 0.7), ball('brass', 0, 1.7, 0, 0.15),
  ),
  raft: createToy(
    range(5, (i) => block('wood', -0.56 + i * 0.28, 0.18, 0, 0.25, 0.26, 1.1, 0.12)), block('walnut', 0, 0.34, 0.34, 1.44, 0.09, 0.12), block('walnut', 0, 0.34, -0.34, 1.44, 0.09, 0.12),
    rod('walnut', 0.4, 0.95, 0, 0.08, 1.2), block('yellow', 0.16, 1.28, 0, 0.44, 0.34, 0.04, 0.02),
  ),
  canoe: createToy(
    block('orange', 0, 0.3, 0, 1.25, 0.4, 0.5, 0.15), [-1, 1].map((side) => bar('orange', side * 0.5, 0.25, side * 0.75, 0.6, 0, 0.25)), block('yellow', 0, 0.3, 0.02, 1.2, 0.08, 0.55, 0.03),
    bar('walnut', -0.4, 0.3, 0.4, 1.25, 0.35, 0.08), ball('red', 0.5, 1.35, 0.35, 0.3, 0.5, 0.1, -0.75),
  ),
  gift: createToy(
    block('red', 0, 0.42, 0, 0.94, 0.84, 0.86, 0.06), block('red', 0, 0.86, 0, 1.06, 0.2, 0.98, 0.05), block('yellow', 0, 0.49, 0, 0.2, 0.96, 1.02, 0.03),
    ball('yellow', -0.22, 1.12, 0, 0.42, 0.26, 0.2, 0.4), ball('yellow', 0.22, 1.12, 0, 0.42, 0.26, 0.2, -0.4), ball('brass', 0, 1.04, 0, 0.2),
  ),
  hat: createToy(rod('purple', 0, 0.06, 0, 1.3, 0.11), rod('purple', 0, 0.5, 0, 0.78, 0.8), rod('yellow', 0, 0.22, 0, 0.82, 0.2), rod('purple', 0, 0.91, 0, 0.84, 0.07)),
  castle: createToy(
    block('grey', 0, 0.5, 0, 0.9, 1, 0.6, 0.03), range(3, (i) => block('grey', -0.3 + i * 0.3, 1.05, 0.2, 0.2, 0.2, 0.2, 0.02)),
    rod('cream', -0.55, 0.6, 0.1, 0.45, 1.25), rod('cream', 0.55, 0.6, 0.1, 0.45, 1.25), cone('red', -0.55, 1.5, 0.1, 0.6, 0.55), cone('red', 0.55, 1.5, 0.1, 0.6, 0.55),
    block('walnut', 0, 0.3, 0.3, 0.35, 0.6, 0.06, 0.03), block('ink', -0.55, 0.85, 0.3, 0.1, 0.25, 0.03, 0.02), block('ink', 0.55, 0.85, 0.3, 0.1, 0.25, 0.03, 0.02),
  ),
  rake: createToy(bar('wood', 0.3, 1.65, -0.1, 0.35, 0, 0.1), bar('red', -0.5, 0.4, 0.2, 0.25, 0, 0.15), range(5, (i) => bar('red', -0.45 + i * 0.15, 0.35 - i * 0.03, -0.5 + i * 0.15, 0.1 - i * 0.02, 0, 0.07))),
  ladder: createToy(rod('orange', -0.3, 0.95, 0, 0.15, 1.9), rod('orange', 0.3, 0.95, 0, 0.15, 1.9), range(5, (i) => rod('yellow', 0, 0.25 + i * 0.35, 0, 0.1, 0.6, HALF))),
  rope: createToy(
    coil(0.5, 0, 14), coil(0.3, 0.06, 10),
    [[0.45, 0.6], [0.5, 0.85], [0.4, 1.1], [0.3, 1.3], [0.3, 1.5], [0.4, 1.75]].map(([x, y], i, all) => (i ? bar(i % 2 ? 'pine' : 'wood', all[i - 1][0], all[i - 1][1], x, y, 0.02, 0.15) : [])).flat(),
    bar('walnut', 0.35, 1.6, 0.4, 1.7, 0.03, 0.2), bar('walnut', -0.25, 0.6, -0.55, 0.6, 0.08, 0.15),
  ),
  fir: createToy(rod('walnut', 0, 0.15, 0, 0.25, 0.3), cone('leaf', 0, 0.7, 0, 1.25, 0.8), cone('green', 0, 1.1, 0, 1, 0.7), cone('leaf', 0, 1.5, 0, 0.7, 0.6), ball('brass', 0, 1.8, 0, 0.15)),
  rabbit: createToy(
    ball('white', 0, 0.4, 0, 0.85, 0.85, 0.75), ball('white', 0, 1, 0.1, 0.65), ball('white', -0.15, 1.45, 0.02, 0.2, 0.6, 0.15, 0.15), ball('white', 0.15, 1.45, 0.02, 0.2, 0.6, 0.15, -0.15),
    ball('pink', -0.15, 1.45, 0.08, 0.09, 0.4, 0.1, 0.15), ball('pink', 0.15, 1.45, 0.08, 0.09, 0.4, 0.1, -0.15), eye(-0.15, 1.05, 0.35, 0.15), eye(0.15, 1.05, 0.35, 0.15), ball('red', 0, 0.9, 0.4, 0.1),
    ball('white', -0.2, 0.1, 0.3, 0.3, 0.2, 0.4), ball('white', 0.2, 0.1, 0.3, 0.3, 0.2, 0.4),
  ),
  salad: createToy(
    ball('walnut', 0, 0.35, 0, 1.3, 0.7, 1.1), range(6, (i) => ball(i % 2 ? 'leaf' : 'green', -0.5 + i * 0.2, 0.75 + (i % 2) * 0.1, (i % 2) * -0.2, 0.45, 0.55, 0.5, 0.5 - i * 0.2)),
    ball('red', -0.25, 0.7, 0.4, 0.25), ball('red', 0.3, 0.75, 0.4, 0.25), block('wood', 0, 0.55, 0, 1.35, 0.1, 1.15, 0.06),
  ),
  lamp: createToy(rod('walnut', 0, 0.07, 0, 0.7, 0.15), rod('brass', 0, 0.55, 0, 0.15, 0.85), ball('red', 0, 0.3, 0, 0.4), cone('yellow', 0, 1.2, 0, 1.1, 0.85), rod('orange', 0, 0.8, 0, 1.15, 0.08)),
  // A piece of the night: only a disc over another one cuts a clean crescent.
  moon: createToy(
    wheel('blue', 0, 0.8, 0, 1.55, 0.2), wheel('yellow', -0.06, 0.8, 0.04, 1.25, 0.2), wheel('blue', 0.25, 0.9, 0.08, 1, 0.2), ball('yellow', 0.25, 1.1, 0.2, 0.15, 0.15, 0.06), ball('yellow', 0.45, 0.8, 0.2, 0.1, 0.1, 0.06),
    ball('ink', -0.4, 0.9, 0.15, 0.09, 0.15, 0.06), ball('red', -0.4, 0.6, 0.15, 0.15, 0.06, 0.06), ball('pink', -0.5, 0.7, 0.15, 0.1, 0.09, 0.06),
  ),
  star: createToy(
    ball('yellow', 0, 0.75, 0, 0.7, 0.7, 0.4), range(5, (i) => cone('yellow', -Math.sin((i * Math.PI * 2) / 5) * 0.45, 0.75 + Math.cos((i * Math.PI * 2) / 5) * 0.45, 0, 0.45, 0.55, (i * Math.PI * 2) / 5)),
    ball('ink', -0.1, 0.8, 0.2, 0.08, 0.1, 0.05), ball('ink', 0.1, 0.8, 0.2, 0.08, 0.1, 0.05), ball('red', 0, 0.65, 0.2, 0.2, 0.06, 0.05),
  ),
  umbrella: createToy(
    rod('walnut', 0, 0.6, 0, 0.09, 1.1), bar('walnut', 0, 0.1, 0.2, 0.1, 0, 0.09), cone('red', 0, 1.3, 0, 1.55, 0.55), cone('yellow', 0, 1.35, 0.05, 0.6, 0.55),
    ball('brass', 0, 1.6, 0, 0.15), range(5, (i) => ball(i === 2 ? 'yellow' : 'red', -0.6 + i * 0.3, 1.05, 0.6 - Math.abs(i - 2) * 0.25, 0.3, 0.15, 0.2)),
  ),
  house: createToy(
    block('cream', 0, 0.48, 0, 1.12, 0.96, 0.84, 0.04), cone('red', 0, 1.3, 0, 1.66, 0.76), block('walnut', 0.58 - 0.24, 1.42, -0.1, 0.18, 0.5, 0.2, 0.02), block('blue', -0.26, 0.56, 0.42, 0.32, 0.34, 0.05, 0.03),
    block('wood', 0.26, 0.34, 0.42, 0.32, 0.66, 0.05, 0.03), ball('brass', 0.34, 0.34, 0.47, 0.07),
  ),
  apple: createToy(fruit('red'), ball('white', -0.25, 0.75, 0.35, 0.2, 0.15, 0.1, 0.5)),
  pear: createToy(bar('walnut', 0, 1.25, 0.08, 1.5, 0, 0.09), ball('leaf', 0.25, 1.4, 0, 0.4, 0.2, 0.15, 0.35), ball('green', 0, 0.45, 0, 1, 0.9, 0.9), ball('green', 0, 0.95, 0, 0.6, 0.7, 0.6), ball('white', -0.25, 0.6, 0.35, 0.15, 0.25, 0.1)),
  grapes: createToy(
    [[-0.35, 1], [0, 1.05], [0.35, 1], [-0.2, 0.75], [0.2, 0.75], [0, 0.45], [0, 0.2]].map(([x, y], i) => ball('purple', x, y, (i % 2) * 0.1, 0.4)),
    bar('walnut', 0, 1.2, 0, 1.5, 0, 0.09), ball('green', 0.25, 1.35, 0.08, 0.5, 0.3, 0.1, 0.3),
  ),
  bike: cycle('red'),
  moto: createToy(
    tyre(-0.55, 0.6, 0), tyre(0.55, 0.6, 0), block('blue', -0.02, 0.55, 0, 0.8, 0.35, 0.35, 0.1), ball('blue', 0.2, 0.8, 0, 0.5, 0.35, 0.35), block('ink', -0.35, 0.8, 0, 0.55, 0.15, 0.3, 0.06),
    bar('grey', 0.4, 1, 0.55, 0.3, 0, 0.1), bar('ink', 0.25, 1.1, 0.45, 1.05, 0, 0.1), ball('yellow', 0.55, 0.9, 0, 0.25), bar('brass', -0.7, 0.35, -0.1, 0.35, 0.2, 0.1),
  ),
  truck: createToy(van('yellow', 'red')),
  car: createToy(block('green', 0, 0.42, 0, 1.5, 0.38, 0.8, 0.14), block('green', -0.04, 0.72, 0, 0.84, 0.42, 0.7, 0.14), block('white', -0.04, 0.74, 0, 0.7, 0.26, 0.74, 0.05), ball('yellow', 0.7, 0.44, 0.24, 0.17), tyres([-0.45, 0.45], 0.44, 0.34)),
  bridge: createToy(
    range(5, (i) => block(i % 2 ? 'wood' : 'pine', -0.92 + i * 0.46, 0.34 + (i === 2 ? 0.2 : i % 2 ? 0.14 : 0), 0, 0.5, 0.16, 1, 0.04, (2 - i) * 0.17)), [-0.98, 0.98].map((x) => block('grey', x, 0.14, 0, 0.3, 0.28, 1, 0.04)),
    block('water', 0, 0.05, 0, 1.68, 0.1, 0.96, 0.03),
    [0.46, -0.46].flatMap((z) => [
      range(5, (i) => rod('red', -0.92 + i * 0.46, (i === 2 ? 0.2 : i % 2 ? 0.14 : 0) + 0.68, z, 0.11, 0.62)),
      [bar('red', -0.92, 0.98, 0, 1.2, z, 0.13), bar('red', 0, 1.2, 0.92, 0.98, z, 0.13)],
    ]).flat(),
  ),
  coat: createToy(
    block('blue', 0, 0.75, 0, 0.8, 1.05, 0.45, 0.1), block('blue', 0, 0.3, 0, 1, 0.35, 0.5, 0.1), bar('blue', -0.4, 1.15, -0.65, 0.6, 0, 0.25), bar('blue', 0.4, 1.15, 0.65, 0.6, 0, 0.25),
    ball('white', 0, 1.3, 0, 0.6, 0.25, 0.5), range(3, (i) => ball('brass', 0, 1 - i * 0.3, 0.25, 0.1)), ball('white', -0.65, 0.5, 0, 0.3), ball('white', 0.65, 0.5, 0, 0.3),
  ),
  goat: createToy(
    ball('cream', -0.06, 0.75, 0, 1.05, 0.6, 0.6), fourLegs('cream', 0.3), ball('cream', 0.55, 1.15, 0, 0.45, 0.5, 0.4), ball('cream', 0.75, 1.05, 0, 0.3, 0.25, 0.3), cone('white', 0.7, 0.75, 0, 0.2, 0.3, Math.PI),
    bar('walnut', 0.45, 1.35, 0.3, 1.7, 0.1, 0.1), bar('walnut', 0.45, 1.35, 0.3, 1.7, -0.1, 0.1), eye(0.6, 1.2, 0.2, 0.15), ball('cream', -0.6, 0.9, 0, 0.2),
  ),
  ramp: createToy(range(5, (i) => block('wood', -0.75 + i * 0.4, 0.15 + i * 0.2, 0, 0.4, 0.3 + i * 0.4, 0.9, 0.02)), bar('yellow', -0.9, 0.15, 0.9, 2, 0, 0.2), bar('yellow', -0.9, 0.15, 0.9, 2, 0.35, 0.2), bar('yellow', -0.9, 0.15, 0.9, 2, -0.35, 0.2)),
  stair: createToy(range(4, (i) => block(i % 2 ? 'red' : 'yellow', -0.6 + i * 0.4, 0.24 + i * 0.24, 0, 0.41, 0.48 + i * 0.48, 0.9, 0.03))),
  chair: createToy(
    [-0.3, 0.3].flatMap((x) => [rod('wood', x, 0.35, 0.3, 0.1, 0.7), rod('wood', x, 0.35, -0.3, 0.1, 0.7)]), block('red', 0, 0.7, 0, 0.85, 0.15, 0.75, 0.05),
    rod('wood', -0.35, 1.2, -0.3, 0.1, 0.9), rod('wood', 0.35, 1.2, -0.3, 0.1, 0.9), block('red', 0, 1.45, -0.3, 0.7, 0.2, 0.1, 0.04), block('red', 0, 1.1, -0.3, 0.7, 0.15, 0.1, 0.04),
  ),
  light: createToy(ball('yellow', 0, 1.05, 0, 0.95), rod('yellow', 0, 0.55, 0, 0.5, 0.25), rod('grey', 0, 0.35, 0, 0.45, 0.1), rod('grey', 0, 0.2, 0, 0.4, 0.1), rod('ink', 0, 0.1, 0, 0.25, 0.15), ball('white', -0.2, 1.25, 0.35, 0.2)),
  jar: createToy(rod('blue', 0, 0.5, 0, 0.9, 1), rod('cream', 0, 0.5, 0, 0.95, 0.45), rod('red', 0, 1.15, 0, 0.8, 0.2), ball('red', -0.1, 0.5, 0.4, 0.25), ball('red', 0.15, 0.45, 0.4, 0.25)),
  loon: createToy(
    ball('ink', -0.08, 0.42, 0, 1.24, 0.6, 0.7), ball('white', 0.1, 0.32, 0.1, 0.8, 0.36, 0.6), cone('ink', -0.76, 0.54, 0, 0.34, 0.44, HALF * 0.8), rod('white', 0.44, 0.78, 0, 0.24, 0.24), rod('ink', 0.44, 0.92, 0, 0.23, 0.2),
    ball('ink', 0.48, 1.12, 0, 0.42), cone('grey', 0.82, 1.1, 0, 0.16, 0.42, -HALF), ball('red', 0.56, 1.18, 0.18, 0.1), range(4, (i) => ball('white', -0.42 + i * 0.18, 0.62 - (i % 2) * 0.1, 0.28, 0.08)),
  ),
  tent: createToy(cone('orange', 0, 0.7, 0, 1.7, 1.4), cone('walnut', 0, 0.4, 0.6, 0.6, 0.85), rod('pine', 0, 1.45, 0, 0.07, 0.3), block('red', 0.15, 1.55, 0, 0.3, 0.2, 0.04, 0.02)),
  cat: createToy(
    ball('orange', 0, 0.4, 0, 0.8, 0.85, 0.7), ball('orange', 0, 1, 0.08, 0.75, 0.65, 0.6), cone('orange', -0.25, 1.4, 0.06, 0.3, 0.3, 0.2), cone('orange', 0.25, 1.4, 0.06, 0.3, 0.3, -0.2),
    eye(-0.15, 1.1, 0.35, 0.15), eye(0.15, 1.1, 0.35, 0.15), ball('white', 0, 0.9, 0.35, 0.3, 0.2, 0.15), ball('pink', 0, 0.95, 0.45, 0.09, 0.07, 0.06), bar('orange', 0.4, 0.25, 0.6, 0.85, 0, 0.15),
    range(4, (i) => bar('ink', i < 2 ? -0.2 : 0.2, 0.9 - (i % 2) * 0.06, i < 2 ? -0.5 : 0.5, 0.95 - (i % 2) * 0.15, 0.35, 0.025)),
  ),
  mouse: createToy(
    ball('grey', 0, 0.4, 0, 0.9, 0.75, 0.7), ball('grey', 0, 0.85, 0.1, 0.6, 0.55, 0.55), ball('grey', -0.3, 1.2, 0.04, 0.45, 0.45, 0.15), ball('grey', 0.3, 1.2, 0.04, 0.45, 0.45, 0.15),
    ball('pink', -0.3, 1.2, 0.1, 0.3, 0.3, 0.1), ball('pink', 0.3, 1.2, 0.1, 0.3, 0.3, 0.1), eye(-0.15, 0.9, 0.35, 0.15), eye(0.15, 0.9, 0.35, 0.15), ball('red', 0, 0.8, 0.4, 0.1), bar('pink', 0.4, 0.15, 0.85, 0.4, 0, 0.07),
  ),
  cake: createToy(
    rod('white', 0, 0.04, 0, 1.4, 0.08), rod('pink', 0, 0.35, 0, 1.15, 0.5), rod('white', 0, 0.6, 0, 1.2, 0.1), rod('pink', 0, 0.8, 0, 0.75, 0.35), rod('white', 0, 1, 0, 0.8, 0.1),
    range(3, (i) => [rod('blue', -0.2 + i * 0.2, 1.2, 0, 0.07, 0.3), ball('orange', -0.2 + i * 0.2, 1.4, 0, 0.1, 0.2, 0.1)]).flat(), range(5, (i) => ball('red', -0.45 + i * 0.2, 0.65, 0.5 - Math.abs(i - 2) * 0.08, 0.15)),
  ),
  fish: createToy(ball('orange', 0.08, 0.6, 0, 1.15, 0.8, 0.45), tail('orange', -0.6, 0.6), block('white', 0.15, 0.6, 0, 0.15, 0.7, 0.4, 0.06), ball('yellow', 0.02, 1, 0, 0.45, 0.25, 0.1, 0.3), eye(0.4, 0.7, 0.2, 0.2), ball('red', 0.6, 0.5, 0.06, 0.15, 0.07, 0.15)),
  pie: createToy(
    ball('red', 0, 0.5, 0, 1.25, 0.7, 1.2), range(3, (i) => [bar('pine', -0.5 + i * 0.3, 0.4, -0.25 + i * 0.3, 0.8 - (i === 2 ? 0.15 : 0), 0.55, 0.1), bar('pine', 0.5 - i * 0.3, 0.4, 0.25 - i * 0.3, 0.8 - (i === 2 ? 0.15 : 0), 0.6, 0.1)]).flat(),
    rod('grey', 0, 0.1, 0, 1.25, 0.25), range(7, (i) => ball('wood', -0.65 + i * 0.2, 0.3, 0.6 - Math.abs(i - 3) * 0.15, 0.25, 0.2, 0.2)), rod('wood', 0, 0.3, 0, 1.45, 0.15),
  ),
  lake: createToy(
    ball('leaf', 0, 0.2, 0, 1.75, 0.5, 1.3), ball('water', 0, 0.25, 0.1, 1.5, 0.4, 1.25), range(3, (i) => ball('white', -0.35 + i * 0.3, 0.2 + (i % 2) * 0.15, 0.75, 0.3, 0.05, 0.06)),
    range(3, (i) => rod('leaf', 0.5 + i * 0.15, 0.65 + (i % 2) * 0.1, -0.25, 0.06, 0.7 + (i % 2) * 0.2)), range(3, (i) => ball('walnut', 0.5 + i * 0.15, 1 + (i % 2) * 0.2, -0.25, 0.1, 0.3, 0.1)),
  ),
  van: createToy(
    block('blue', -0.18, 0.78, 0, 1.2, 1, 0.8, 0.14), block('blue', 0.5, 0.52, 0, 0.6, 0.46, 0.8, 0.12), bar('blue', 0.3, 1.1, 0.62, 0.66, 0, 0.24), block('white', -0.18, 0.56, 0, 1.18, 0.1, 0.82, 0.04),
    block('cream', -0.42, 0.98, 0, 0.5, 0.32, 0.84, 0.05), bar('cream', 0.16, 0.98, 0.3, 0.92, 0.3, 0.26), block('ink', -0.06, 0.74, 0, 0.03, 0.8, 0.83, 0.01), ball('yellow', 0.74, 0.54, 0.3, 0.17), tyres([-0.46, 0.46], 0.46, 0.34),
  ),
  train: createToy(
    block('red', -0.45, 0.75, 0, 0.6, 0.9, 0.75, 0.05), block('ink', -0.45, 1.2, 0, 0.75, 0.1, 0.85, 0.04), block('yellow', -0.45, 0.85, 0, 0.35, 0.35, 0.8, 0.04), rod('green', 0.25, 0.6, 0, 0.6, 0.9, HALF),
    ball('brass', 0.7, 0.6, 0, 0.35, 0.35, 0.35), rod('ink', 0.5, 1.1, 0, 0.2, 0.45), rod('brass', 0.5, 1.3, 0, 0.3, 0.1), ball('white', 0.35, 1.6, 0, 0.35, 0.25, 0.25), block('ink', 0, 0.3, 0, 1.4, 0.15, 0.6, 0.03),
    tyres([-0.45, 0.06, 0.5], 0.4, 0.35, 'red'),
  ),
  trike: createToy(
    tyre(-0.25, 0.45, 0.35, 'red'), tyre(-0.65, 0.45, -0.35, 'red'), tyre(0.5, 0.85, 0, 'red'), bar('walnut', -0.65, 0.25, -0.25, 0.25, 0, 0.09),
    bar('green', -0.45, 0.3, 0.1, 0.6, 0.1, 0.15), bar('green', 0.1, 0.6, 0.35, 1, 0.1, 0.15), bar('grey', 0.3, 1.15, 0.5, 0.4, 0.15, 0.09), bar('ink', 0.15, 1.2, 0.4, 1.15, 0.15, 0.1),
    bar('green', -0.35, 0.75, -0.3, 0.45, 0.1, 0.1), seat('ink', -0.35, 0.8),
  ),
};
/** Every toy by its name: the stories of the book add theirs. */
export const TOYS: Record<string, Toy> = { ...FIRST };

const SNAIL = (shell: Paint, body: Paint): Toy => createToy(
  ball(body, 0.06, 0.14, 0, 1.5, 0.28, 0.5), ball(body, 0.62, 0.42, 0, 0.34, 0.74, 0.34, -0.12), ball(body, 0.68, 0.8, 0, 0.44, 0.42, 0.42),
  wheel(shell, -0.14, 0.68, 0, 1, 0.5), wheel('cream', -0.14, 0.68, 0, 0.74, 0.55), wheel(shell, -0.12, 0.67, 0, 0.5, 0.6), wheel('cream', -0.1, 0.66, 0, 0.22, 0.64),
  bar(body, 0.6, 0.94, 0.54, 1.22, 0.1, 0.07), bar(body, 0.78, 0.94, 0.88, 1.2, 0.1, 0.07), eye(0.54, 1.28, 0.1, 0.22), eye(0.9, 1.26, 0.1, 0.22),
  ball('ink', 0.76, 0.72, 0.19, 0.16, 0.05, 0.05), ball('pink', 0.56, 0.74, 0.18, 0.11, 0.08, 0.06),
);
export const SNAILS: readonly Toy[] = [SNAIL('red', 'yellow'), SNAIL('purple', 'teal')];

export const BEAR = createToy(
  ball('walnut', 0, 0.66, 0, 1.3, 1.3, 1.1), ball('wood', 0, 0.62, 0.34, 0.86, 0.94, 0.6), ball('walnut', 0, 1.56, 0.04, 1.02, 0.92, 0.9), ball('walnut', -0.42, 1.96, 0, 0.36), ball('walnut', 0.42, 1.96, 0, 0.36),
  ball('wood', -0.42, 1.96, 0.1, 0.2), ball('wood', 0.42, 1.96, 0.1, 0.2), eye(-0.24, 1.7, 0.42, 0.2), eye(0.2, 1.7, 0.42, 0.2), ball('wood', -0.04, 1.42, 0.42, 0.52, 0.42, 0.3), ball('ink', -0.04, 1.56, 0.56, 0.18, 0.13, 0.12),
  ball('red', -0.04, 1.36, 0.54, 0.24, 0.17, 0.1), ball('walnut', -0.62, 0.86, 0.3, 0.38, 0.6, 0.38, -0.6), ball('walnut', 0.62, 0.86, 0.3, 0.38, 0.6, 0.38, 0.6), ball('walnut', -0.42, 0.16, 0.5, 0.44, 0.34, 0.5), ball('walnut', 0.42, 0.16, 0.5, 0.44, 0.34, 0.5),
);
/** In front of the hungry bear. */
export const PLATE = createToy(rod('white', 0, 0.04, 0, 0.9, 0.08), rod('blue', 0, 0.085, 0, 0.7, 0.03), rod('white', 0, 0.1, 0, 0.56, 0.03));

const ROWS = 5;
export const WALL_HEIGHT = 1.96;
export const WALL = createToy(
  block('cream', 0, 0.94, 0, 0.98, 1.84, 2.1, 0.02), block('grey', 0, 1.9, 0, 1.16, 0.14, 2.3, 0.04),
  range(ROWS, (row) => (row % 2 ? [block('red', -0.26, 0.2 + row * 0.37, 0, 0.5, 0.32, 2.2, 0.04), block('orange', 0.28, 0.2 + row * 0.37, 0, 0.46, 0.32, 2.2, 0.04)] : [block('red', 0, 0.2 + row * 0.37, 0, 0.46, 0.32, 2.2, 0.04), block('orange', -0.38, 0.2 + row * 0.37, 0, 0.24, 0.32, 2.2, 0.04), block('red', 0.39, 0.2 + row * 0.37, 0, 0.24, 0.32, 2.2, 0.04)])).flat(),
);
export const CLOUD = createToy(ball('white', 0, 0.42, 0, 1.1, 0.76, 0.5), ball('white', -0.56, 0.3, 0, 0.8, 0.5, 0.44), ball('white', 0.58, 0.32, 0, 0.9, 0.56, 0.44));
export const RAIN_CLOUD = createToy(ball('grey', 0, 0.42, 0, 1.2, 0.8, 0.5), ball('grey', -0.6, 0.3, 0, 0.9, 0.52, 0.44), ball('grey', 0.62, 0.32, 0, 0.96, 0.58, 0.44));
export const DROP = createToy(ball('blue', 0, 0, 0, 0.09, 0.3, 0.09));
export const BUSH = createToy(ball('leaf', -0.3, 0.26, 0, 0.7, 0.6, 0.5), ball('leaf', 0.3, 0.3, 0, 0.8, 0.7, 0.56), ball('leaf', 0, 0.46, 0, 0.7, 0.66, 0.5));
/** Someone in the dark. */
export const EYES = createToy(eye(-0.13, 0.42, 0.3, 0.17), eye(0.17, 0.42, 0.3, 0.17));
export const FLOWER = createToy(rod('leaf', 0, 0.2, 0, 0.05, 0.4), range(5, (i) => ball('pink', Math.sin(i * 1.257) * 0.13, 0.46 + Math.cos(i * 1.257) * 0.13, 0, 0.17, 0.17, 0.1)), ball('yellow', 0, 0.46, 0.05, 0.14));
export const SIGN = createToy(rod('walnut', 0, 0.45, 0, 0.11, 0.9), block('yellow', 0.08, 0.92, 0.04, 0.74, 0.34, 0.09, 0.04), cone('ink', 0.24, 0.92, 0.09, 0.22, 0.24, -HALF), block('ink', -0.06, 0.92, 0.09, 0.36, 0.08, 0.04, 0.01));
/** A shelf of the garden, with its feet: its top is at 0. It is narrow, to hide nothing of the shelf under it. */
export const SHELF = (height: number): Toy => createToy(block('wood', 0, -0.05, 0, 7.4, 0.1, 0.36, 0.03), [-3.6, 3.6].map((x) => rod('walnut', x, -height / 2 - 0.05, 0, 0.12, height - 0.1)));
export const PUFF = createToy(ball('white', 0, 0, 0, 0.5));
