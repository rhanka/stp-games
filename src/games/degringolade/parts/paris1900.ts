/** The same streets around the opera, the other way round, on a morning of 1900. */
import { PARIS_BACK } from '../../../cities/places/parisBack';
import { BELLE_EPOQUE } from '../../../cities/themes/belleEpoque';
import { paint } from '../solid';
import type { Part } from '../world';

const LAP = 1998;
const part: Part = {
  place: PARIS_BACK,
  theme: BELLE_EPOQUE,
  mood: BELLE_EPOQUE.mood,
  /** The opera comes into sight a few metres after the start; round it by the longest bend of all, then the avenue downhill, where one flies over a crossing. */
  circuit: {
    id: 'paris1900',
    knots: PARIS_BACK.knots,
    published: true,
    line: 1180,
    ramps: [{ at: 570 / LAP, long: 22, up: 3.6 }, { at: 1330 / LAP, long: 12, up: 1.9 }],
    cuts: [],
    pads: ([[82, 0.4], [330, -0.5], [430, 0.5], [548, 0], [735, -0.6], [865, 0.6], [1010, 0], [1310, 0], [1425, 0.5], [1515, -0.5], [1825, 0], [1965, -0.4]] as const).map(([s, lane]) => [s / LAP, lane] as const),
    boxes: [70, 480, 800, 1070, 1285, 1860].map((s) => s / LAP),
    // Before each hard bend, from its outside to its inside: the line that a good slide takes.
    nuts: ([[158, -0.6, 0.6], [365, 0.5, 0.5], [690, -0.5, 0.5], [900, -0.6, 0.5], [1080, -0.7, 0.6], [1190, -0.7, 0.6], [1435, 0.6, -0.6], [1528, -0.6, 0.6], [1670, -0.6, 0.6], [1868, -0.6, 0.6]] as const).map(([s, a, b]) => [s / LAP, a, b] as const),
    danger: 640 / LAP,
    lessons: { route: 315 / LAP, virage: 1040 / LAP, cube: 440 / LAP },
  },
  ink: {
    road: paint(0xaaa599, 'matte'), rough: paint(0x8a7355, 'earth'), line: paint(0xfff8e6, 'matte', 0.2), dash: paint(0xfff8e6, 'matte', 0.1),
    kerbs: [paint(0xc8302c, 'satin'), paint(0xf7f1e2, 'satin')], wall: paint(0x2c5a44, 'wood'), rail: paint(0xe0b03c, 'satin'), under: paint(0x4a3a2a, 'wood'),
    accent: paint(0xe2342a, 'satin', 0.35), board: paint(0x23352e, 'satin'),
  },
  /** A wine cask that got away. The white marks and the bars of its ends show that it turns. */
  rolls: 1.05,
  danger(solid) {
    const ring = (x: number, wide: number): [number, number, number][] => Array.from({ length: 10 }, (_, i) => [x, 1.05 + Math.cos((i / 10) * Math.PI * 2) * wide, Math.sin((i / 10) * Math.PI * 2) * wide]);
    solid.loft(paint(0x8a3f24, 'wood'), [ring(-1.35, 0.78), ring(-0.6, 1), ring(0.6, 1), ring(1.35, 0.78)]);
    for (const x of [-1, -0.45, 0.45, 1]) solid.loft(paint(0xe9c25a, 'satin', 0.2), [ring(x - 0.08, Math.abs(x) > 0.9 ? 0.93 : 1.05), ring(x + 0.08, Math.abs(x) > 0.9 ? 0.93 : 1.05)]);
    const white = paint(0xfff1d0, 'matte', 0.2);
    for (const y of [0, 2.02]) solid.box(white, [-0.3, y, -0.24], [0.3, y + 0.08, 0.24]);
    for (const x of [-1.38, 1.38]) solid.box(white, [x - 0.04, 0.4, -0.13], [x + 0.04, 1.7, 0.13]);
  },
};
export default part;
