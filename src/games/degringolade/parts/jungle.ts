/** A camp, a climb under giant trees, a rope bridge over the river, a temple, a ford: in green shade and gold light. */
import { JUNGLE, JUNGLE_GAP, JUNGLE_LAP as LAP, JUNGLE_ZONES } from '../../../cities/places/jungle';
import { CANOPY } from '../../../cities/themes/canopy';
import { hex, paint } from '../solid';
import { wrap } from '../track';
import type { Part } from '../world';

const RAMP = { long: 14, up: 2.2 };
const SPRAY = hex(0xeafff4);
const EARTH = hex(0xc98352);

const part: Part = {
  place: JUNGLE,
  theme: CANOPY,
  mood: CANOPY.mood,
  circuit: {
    id: 'jungle',
    knots: JUNGLE.knots,
    published: true,
    line: 0,
    ramps: [],
    fork: { at: (JUNGLE_GAP.from - 2 - RAMP.long) / LAP, ...RAMP, from: JUNGLE_GAP.right, water: [RAMP.long + 2, JUNGLE_GAP.to - JUNGLE_GAP.from], back: -4.2, deep: 6.4 },
    sand: [JUNGLE_ZONES.ford / LAP, JUNGLE_ZONES.bank / LAP],
    cuts: [],
    pads: [[0.06, 0.4], [0.16, -0.4], [0.3225, 0.55], [0.46, 0], [0.57, 0.4], [0.655, 0], [0.78, -0.5], [0.86, -0.4], [0.965, 0.3]],
    boxes: [0.045, 0.24, 0.43, 0.63, 0.8],
    nuts: [[0.085, 0.6, -0.4], [0.14, -0.4, 0.5], [0.182, 0.5, -0.5], [0.3, -0.6, -0.6], [0.376, 0.5, -0.4], [0.485, -0.5, 0.5], [0.6, 0.5, -0.5], [0.685, -0.4, 0.4], [0.83, -0.6, -0.4], [0.91, 0.5, -0.5]],
    danger: 0.42,
    lessons: { route: 0.02, virage: 0.09, cube: 0.6 },
  },
  ink: {
    road: paint(0xb8683c, 'matte'), rough: paint(0x8a5a34, 'matte'), line: paint(0xfff2c4, 'matte', 0.2), dash: paint(0xfff2c4, 'matte', 0.1),
    kerbs: [paint(0xf6b722, 'satin'), paint(0x33261c, 'satin')], wall: paint(0x7a4d28, 'wood'), rail: paint(0xf6b722, 'satin'), under: paint(0x4a3422, 'wood'),
    accent: paint(0xffb51f, 'satin', 0.4), board: paint(0x2a2018, 'satin'),
  },
  trail(track, s, d) {
    const at = wrap(track, s);
    if (at >= JUNGLE_ZONES.ford && at < JUNGLE_ZONES.bank) return d < 0 ? SPRAY : null;
    return (at >= JUNGLE_ZONES.bridge && at < JUNGLE_ZONES.slope) || (at >= JUNGLE_ZONES.temple && at < JUNGLE_ZONES.woods) ? null : EARTH;
  },
  /** A trunk that rolls down. */
  danger(solid) {
    const ring = (x: number, wide: number): [number, number, number][] => Array.from({ length: 8 }, (_, i) => [x, 0.95 + Math.cos((i / 8) * Math.PI * 2) * wide, Math.sin((i / 8) * Math.PI * 2) * wide]);
    solid.loft(paint(0x7a4d28, 'wood'), [ring(-1.7, 0.86), ring(0, 0.95), ring(1.7, 0.88)]);
    for (const x of [-1, 0.9]) solid.loft(paint(0xffb51f, 'satin'), [ring(x - 0.16, 0.99), ring(x + 0.16, 0.99)]);
  },
};
export default part;
