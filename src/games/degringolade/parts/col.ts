/** A village, four hairpins, a tunnel, a pass over the whole valley, then the fastest way down of them all: in the last sun. */
import { PASS, PASS_LAP as LAP, PASS_ZONES } from '../../../cities/places/pass';
import { ALPENGLOW } from '../../../cities/themes/alpenglow';
import { hex, paint } from '../solid';
import { roadAt, wrap } from '../track';
import type { Part } from '../world';

const POWDER = hex(0xfff2f6);
const at = (s: number) => s / LAP;

const part: Part = {
  place: PASS,
  theme: ALPENGLOW,
  mood: ALPENGLOW.mood,
  circuit: {
    id: 'col',
    knots: PASS.knots,
    line: 0,
    ramps: [{ at: at(1500), long: 14, up: 2 }],
    cuts: [],
    pads: ([[110, 0.4], [250, -0.4], [386, 0.3], [530, -0.3], [672, 0.3], [815, -0.3], [960, 0], [1100, 0], [1240, 0.5], [1488, 0], [1710, 0], [1880, 0.4]] as const).map(([s, lane]) => [at(s), lane] as const),
    boxes: [70, 350, 690, 1045, 1330, 1760].map(at),
    nuts: ([[150, 0.6, -0.4], [280, 0.4, -0.5], [420, -0.4, 0.5], [560, 0.4, -0.5], [700, -0.4, 0.5], [845, 0.4, -0.5], [1000, -0.5, 0.4], [1160, 0.5, -0.4], [1370, 0.4, 0.5], [1590, -0.5, 0.4], [1810, 0.5, -0.5]] as const).map(([s, a, b]) => [at(s), a, b] as const),
    rivals: -0.021,
    danger: 0.6,
    lessons: { route: 0.02, virage: 0.12, cube: 0.6 },
  },
  ink: {
    road: paint(0x6a6078, 'matte'), rough: paint(0xf7ecf2, 'matte'), line: paint(0xffd35a, 'matte', 0.2), dash: paint(0xffd35a, 'matte', 0.1),
    kerbs: [paint(0xe0413a, 'satin'), paint(0xfaf2ec, 'satin')], wall: paint(0x9a5f38, 'wood'), rail: paint(0xffc93c, 'satin'), under: paint(0x4a3a4a, 'wood'),
    accent: paint(0xff7a2a, 'satin', 0.5), board: paint(0x2b2438, 'satin'),
  },
  /** Snow under the wheels, above the last meadows. */
  trail(track, s) {
    const at = wrap(track, s);
    return (at <= PASS_ZONES.tunnel || at >= PASS_ZONES.top) && roadAt(track, s) > 30 ? POWDER : null;
  },
  /** A snowball as high as a house door. */
  danger(solid) {
    const ring = (y: number, wide: number): [number, number, number][] => Array.from({ length: 9 }, (_, i) => [Math.cos((i / 9) * Math.PI * 2) * wide, 1.15 + y, Math.sin((i / 9) * Math.PI * 2) * wide]);
    solid.loft(paint(0xf7ecf2, 'matte'), [ring(-1.1, 0.3), ring(-0.75, 0.95), ring(0, 1.22), ring(0.75, 0.95), ring(1.1, 0.3)]);
  },
};
export default part;
