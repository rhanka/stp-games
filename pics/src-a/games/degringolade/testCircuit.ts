/** A drawn road that has everything a circuit can have: slopes, ramps, a shortcut. For the tests only. */
import { addCircuit } from './circuits';
import col from './parts/col';
import paris from './parts/paris';
import paris1900 from './parts/paris1900';
import jungle from './parts/jungle';
import plage from './parts/plage';
import { type Circuit, HALF, type Knot, type Line, soften } from './track';

const scaled = (size: number, tall: number, knots: readonly (readonly [number, number, number, number?])[]): Knot[] =>
  knots.map(([x, y, z, half]) => [x * size, y * tall, z * size, half]);

/** The line of a road that we draw: a curve through the knots, cut in whole metres from the finish line, then made round. */
function drawn({ knots, line, ease = 5 }: Pick<Circuit, 'knots' | 'line'> & { ease?: number }): Line {
  const count = knots.length;
  // A curve through the knots, in small steps, then cut in whole metres.
  const fine: number[][] = [];
  const STEPS = 40;
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((step) => knots[(i + step + count) % count]);
    for (let j = 0; j < STEPS; j++) {
      const t = j / STEPS;
      const of = (p: number, q: number, r: number, s: number) => q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
      const share = t * t * (3 - 2 * t);
      fine.push([of(a[0], b[0], c[0], d[0]), b[1] + (c[1] - b[1]) * share * 0.35 + 0.65 * (of(a[1], b[1], c[1], d[1]) - b[1]), of(a[2], b[2], c[2], d[2]),
        (b[3] ?? HALF) + ((c[3] ?? HALF) - (b[3] ?? HALF)) * share]);
    }
  }
  const gaps = fine.map((p, i) => {
    const q = fine[(i + 1) % fine.length];
    return Math.sqrt((q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2);
  });
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  const length = Math.round(total);
  const [x, y, z, half] = [0, 1, 2, 3].map(() => new Float64Array(length));
  for (let i = 0, at = 0, past = 0; i < length; i++) {
    const goal = ((i + line) % length) * (total / length);
    if (goal < past) at = past = 0;
    while (past + gaps[at] < goal) past += gaps[at++];
    const share = (goal - past) / gaps[at];
    const [p, q] = [fine[at], fine[(at + 1) % fine.length]];
    [x, y, z, half].forEach((out, axis) => (out[i] = p[axis] + (q[axis] - p[axis]) * share));
  }
  const [softX, softZ] = [soften(soften(x, ease), ease), soften(soften(z, ease), ease)];
  const [wayX, wayZ] = [new Float64Array(length), new Float64Array(length)];
  for (let i = 0; i < length; i++) {
    const [before, after] = [(i + length - 1) % length, (i + 1) % length];
    const [dx, dz] = [softX[after] - softX[before], softZ[after] - softZ[before]];
    const far = Math.sqrt(dx * dx + dz * dz);
    wayX[i] = dx / far;
    wayZ[i] = dz / far;
  }
  return { length, x: softX, z: softZ, high: soften(y, 10), half, wayX, wayZ };
}

const LINE = { line: 62, knots: scaled(0.62, 0.9, [
    [0, 72, 60, 9], [0, 71, -20, 9], [0, 69, -130], [28, 63, -215], [100, 57, -262], [180, 51, -285], [212, 45, -362], [140, 39, -422], [40, 34, -412], [-52, 30, -440],
    [-92, 26, -510], [-52, 21, -580], [40, 16, -592], [130, 11, -590], [208, 8, -640], [184, 5.5, -722], [84, 4, -745, 9], [-60, 4, -735, 9], [-172, 7, -704], [-222, 13, -620], [-222, 22, -530],
    [-216, 36, -400], [-196, 50, -240], [-168, 62, -90], [-148, 69, 20, 9], [-120, 72, 100, 9], [-55, 73, 128],
  ]) };
const VILLE: Circuit = {
  id: 'ville',
  ...LINE,
  path: drawn(LINE),
  ramps: [{ at: 0.212, long: 14, up: 2.4 }, { at: 0.5, long: 16, up: 3 }],
  cuts: [{ from: 0.142, to: 0.206, side: -1, wide: 11 }],
  pads: [[0.045, 0.5], [0.118, -0.7], [0.243, 0], [0.352, 0.6], [0.352, -0.6], [0.482, 0], [0.56, -0.7], [0.56, 0.7], [0.64, 0], [0.955, -0.5]],
  boxes: [0.09, 0.27, 0.44, 0.585, 0.915],
  nuts: [[0.02, -0.5, -0.5], [0.105, 0.7, -0.2], [0.23, 0.5, 0.8], [0.3, 0.6, 0.8], [0.37, 0.3, -0.6], [0.46, -0.7, 0], [0.53, 0.6, -0.6], [0.61, -0.8, -0.8], [0.9, -0.5, -0.8]],
  danger: 0.23,
};
for (const circuit of [VILLE, paris.circuit, paris1900.circuit, plage.circuit, jungle.circuit, col.circuit]) addCircuit(circuit);
