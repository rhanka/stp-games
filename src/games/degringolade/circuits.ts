/** The circuits, as data. Heights fall from the start to the catapult, which throws everybody back up. */
import { PARIS_KNOTS } from '../../cities/places/parisLine';
import { buildTrack, type Circuit, type Knot, type Track } from './track';

const scaled = (size: number, tall: number, knots: readonly (readonly [number, number, number, number?])[]): Knot[] =>
  knots.map(([x, y, z, half]) => [x * size, y * tall, z * size, half]);

const VILLE: Circuit = {
  id: 'ville',
  knots: scaled(0.62, 0.9, [
    [0, 72, 60, 9], [0, 71, -20, 9], [0, 69, -130], [28, 63, -215], [100, 57, -262], [180, 51, -285], [212, 45, -362], [140, 39, -422], [40, 34, -412], [-52, 30, -440],
    [-92, 26, -510], [-52, 21, -580], [40, 16, -592], [130, 11, -590], [208, 8, -640], [184, 5.5, -722], [84, 4, -745, 9], [-60, 4, -735, 9], [-172, 5, -704], [-222, 7, -620], [-222, 11, -530],
    [-216, 72, -400], [-196, 118, -240], [-168, 112, -90], [-148, 84, 20, 9], [-120, 76, 100, 9], [-55, 74, 128],
  ]),
  line: 62,
  ramps: [{ at: 0.212, long: 14, up: 2.4 }, { at: 0.5, long: 16, up: 3 }],
  throws: [0.655, 0.893],
  tunnel: [0.357, 0.425],
  cuts: [{ from: 0.142, to: 0.206, side: -1, wide: 11 }],
  pads: [[0.045, 0.5], [0.118, -0.7], [0.243, 0], [0.352, 0.6], [0.352, -0.6], [0.482, 0], [0.56, -0.7], [0.56, 0.7], [0.64, 0], [0.955, -0.5]],
  boxes: [0.09, 0.27, 0.44, 0.585, 0.915],
  nuts: [[0.02, -0.5, -0.5], [0.105, 0.7, -0.2], [0.23, 0.5, 0.8], [0.3, 0.6, 0.8], [0.37, 0.3, -0.6], [0.46, -0.7, 0], [0.53, 0.6, -0.6], [0.61, -0.8, -0.8], [0.9, -0.5, -0.8]],
  danger: 0.23,
};

/** Real streets around an opera. Eleven bends, both ways; an avenue where one flies over a crossing. */
const PARIS: Circuit = {
  id: 'paris',
  knots: PARIS_KNOTS,
  published: true,
  line: 250,
  ramps: [{ at: 0.248, long: 12, up: 1.9 }, { at: 0.87, long: 22, up: 3.6 }],
  cuts: [],
  pads: [[0.03, 0.5], [0.135, 0.6], [0.202, 0], [0.24, 0], [0.348, -0.5], [0.44, -0.6], [0.522, 0], [0.57, 0.6], [0.685, 0.2], [0.75, -0.6], [0.858, 0], [0.965, -0.5]],
  boxes: [0.06, 0.36, 0.59, 0.835],
  // Before each hard bend, from its outside to its inside: the line that a good slide takes.
  nuts: [[0.095, -0.5, -0.5], [0.143, 0.7, -0.6], [0.3, 0.7, -0.6], [0.38, -0.7, 0.6], [0.443, -0.6, 0.6], [0.51, 0.5, -0.5], [0.642, 0.7, -0.6], [0.704, 0.7, -0.6], [0.785, 0.6, -0.5], [0.94, 0.5, 0.5]],
  danger: 0.555,
};

const CIRCUITS = { ville: VILLE, paris: PARIS } as const;
export type CircuitId = keyof typeof CIRCUITS;

const built = new Map<CircuitId, Track>();
/** The same for everybody and for every race: it is not a part of the state. */
export function trackOf(id: CircuitId): Track {
  const known = built.get(id);
  if (known) return known;
  const track = buildTrack(CIRCUITS[id]);
  built.set(id, track);
  return track;
}
