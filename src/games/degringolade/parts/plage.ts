/** A sea front, a broken pier, a port, a tunnel, and the wet sand: in full sun. */
import { BEACH, BEACH_GAP, BEACH_ZONES } from '../../../cities/places/beach';
import { hex, paint } from '../solid';
import { SUNNY } from '../../../cities/themes/seaside';
import { wrap } from '../track';
import type { Part } from '../world';

/** Metres of the lap, for the shares of the circuit. */
const LAP = 2149;
const RAMP = { long: 14, up: 2.2 };

const SPRAY = hex(0xe8fbff);
const SAND = hex(0xf6dda6);

const part: Part = {
  place: BEACH,
  theme: SUNNY,
  mood: SUNNY.mood,
  circuit: {
    id: 'plage',
    knots: BEACH.knots,
    published: true,
    line: 0,
    ramps: [],
    fork: { at: (BEACH_GAP.from - 2 - RAMP.long) / LAP, ...RAMP, from: BEACH_GAP.right, water: [RAMP.long + 2, BEACH_GAP.to - BEACH_GAP.from], back: -4.4 },
    sand: [BEACH_ZONES.wet / LAP, BEACH_ZONES.dry / LAP],
    cuts: [],
    // One just before the ramp: who takes it flies over the water at any speed.
    pads: [[0.07, 0.5], [0.186, -0.4], [0.2615, 0.55], [0.304, 0], [0.586, 0.5], [0.668, -0.5], [0.786, 0], [0.857, 0.5], [0.925, 0]],
    boxes: [0.0465, 0.2, 0.4, 0.6515, 0.8655],
    // Before each hard bend, from its outside to its inside.
    nuts: [[0.136, 0.6, -0.5], [0.22, -0.6, 0.6], [0.306, -0.6, 0.6], [0.413, -0.6, 0.6], [0.468, -0.6, 0.6], [0.53, 0.6, -0.5], [0.596, -0.6, 0.6], [0.672, 0.6, -0.5], [0.742, -0.6, 0.6], [0.81, -0.6, 0.6], [0.961, 0.6, -0.5]],
    danger: 0.45,
    lessons: { route: 0.02, virage: 0.105, cube: 0.36 },
  },
  ink: {
    road: paint(0x646b78, 'felt'), rough: paint(0xeed8a8, 'felt'), line: paint(0xffffff, 'matte', 0.15), dash: paint(0xffffff, 'matte', 0.1),
    kerbs: [paint(0xe0402e, 'satin'), paint(0xf8f4ea, 'satin')], wall: paint(0x1f6f96), rail: paint(0xf8f4ea, 'satin'), under: paint(0x4f4336, 'wood'),
    accent: paint(0xff3f2a, 'satin', 0.35), board: paint(0x14263a, 'satin'),
  },
  trail(track, s, d) {
    const at = wrap(track, s);
    if (at >= BEACH_ZONES.wet && at < BEACH_ZONES.dry && d < 0) return SPRAY;
    return (at >= BEACH_ZONES.dunes && at < BEACH_ZONES.tunnel) || at >= BEACH_ZONES.wet ? SAND : null;
  },
  /** The trailer of a boat that got away. */
  danger(solid) {
    const [hull, white, dark] = [paint(0xe0402e, 'enamel'), paint(0xf8f4ea, 'enamel'), paint(0x171c26, 'rubber')];
    const ring = (z: number, wide: number, low: number): [number, number, number][] => [[-wide, 1.75, z], [wide, 1.75, z], [wide * 0.45, low, z], [-wide * 0.45, low, z]];
    solid.loft(hull, [ring(-2.1, 0.2, 1.3), ring(-1, 1, 0.75), ring(1.7, 1.15, 0.7)]);
    solid.loft(white, [[-1.35, 1.75], [1.75, 1.75]].map(([z, y]) => [[-0.75, y, z], [0.75, y, z], [0.75, y + 0.16, z], [-0.75, y + 0.16, z]]));
    solid.box(white, [-0.6, 1.9, -0.1], [0.6, 2.6, 1]);
    for (const x of [-1.15, 1.15]) solid.loft(dark, [-0.12, 0.12].map((out) => Array.from({ length: 8 }, (_, i): [number, number, number] => [x + out, 0.42 + Math.cos((i / 8) * Math.PI * 2) * 0.42, 0.5 + Math.sin((i / 8) * Math.PI * 2) * 0.42])));
    solid.box(dark, [-1.1, 0.5, 0.4], [1.1, 0.66, 0.6]);
    solid.box(dark, [-0.08, 0.5, -2.9], [0.08, 0.64, 1.6]);
  },
};
export default part;
