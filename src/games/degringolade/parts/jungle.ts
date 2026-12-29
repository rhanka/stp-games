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
    line: 0,
    ramps: [],
    fork: { at: (JUNGLE_GAP.from - 2 - RAMP.long) / LAP, ...RAMP, from: JUNGLE_GAP.right, water: [RAMP.long + 2, JUNGLE_GAP.to - JUNGLE_GAP.from], back: -4.2, deep: 6.4 },
    sand: [JUNGLE_ZONES.ford / LAP, JUNGLE_ZONES.bank / LAP],
    swings: [JUNGLE_ZONES.bridge / LAP, JUNGLE_ZONES.slope / LAP],
    cuts: [],
    pads: ([[90, 0.4], [330, -0.4], [420, 0.4], [668, 0.55], [866, 0], [1085, 0.4], [1190, 0], [1340, 0.4], [1610, -0.5], [1700, -0.4], [1880, 0.3]] as const).map(([s, lane]) => [s / LAP, lane] as const),
    boxes: [60, 250, 610, 880, 1235, 1460].map((s) => s / LAP),
    nuts: ([[150, 0.6, -0.4], [290, -0.4, 0.5], [390, 0.5, -0.5], [540, -0.4, 0.5], [645, -0.6, -0.6], [770, 0.5, -0.4], [935, -0.5, 0.5], [1130, 0.5, -0.5], [1315, -0.4, 0.4], [1520, 0.5, -0.4], [1745, -0.6, -0.4], [1905, 0.5, -0.5]] as const).map(([s, a, b]) => [s / LAP, a, b] as const),
    rivals: 0.013,
    danger: 0.42,
    lessons: { route: 0.02, virage: 0.075, cube: 0.6 },
  },
  ink: {
    rd: paint(0xb8683c, 'matte'), rg: paint(0x8a5a34, 'matte'), ln: paint(0xfff2c4, 'matte', 0.2), ds: paint(0xfff2c4, 'matte', 0.1),
    kb: [paint(0xf6b722, 'satin'), paint(0x33261c, 'satin')], wl: paint(0x7a4d28, 'wood'), rl: paint(0xf6b722, 'satin'), un: paint(0x4a3422, 'wood'),
    ac: paint(0xffb51f, 'satin', 0.4), bd: paint(0x2a2018, 'satin'),
  },
  trail(track, s, d) {
    const at = wrap(track, s);
    if (at >= JUNGLE_ZONES.ford && at < JUNGLE_ZONES.bank) return d < 0 ? SPRAY : null;
    return (at >= JUNGLE_ZONES.bridge && at < JUNGLE_ZONES.slope) || (at >= JUNGLE_ZONES.temple && at < JUNGLE_ZONES.woods) ? null : EARTH;
  },
  /** A trunk that rolls down. */
  danger(solid) {
    const ring = (x: number, wide: number): [number, number, number][] => Array.from({ length: 8 }, (_, i) => [x, 0.95 + Math.cos((i / 8) * Math.PI * 2) * wide, Math.sin((i / 8) * Math.PI * 2) * wide]);
    solid.lo(paint(0x7a4d28, 'wood'), [ring(-1.7, 0.86), ring(0, 0.95), ring(1.7, 0.88)]);
    for (const x of [-1, 0.9]) solid.lo(paint(0xffb51f, 'satin'), [ring(x - 0.16, 0.99), ring(x + 0.16, 0.99)]);
  },
};
export default part;
