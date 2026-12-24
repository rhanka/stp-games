/** The streets of Paris as they are, on an afternoon of today. */
import { PARIS } from '../../../cities/places/paris';
import { TODAY } from '../../../cities/themes/today';
import { PARIS_ROAD } from '../parisRoad';
import { paint } from '../solid';
import type { Part } from '../world';

const RIM = 1.3;
const part: Part = {
  place: PARIS,
  theme: TODAY,
  mood: TODAY.mood,
  circuit: PARIS_ROAD,
  ink: {
    road: paint(0x54565a), rough: paint(0xb3aa98), line: paint(0xf2f1ea, 'matte', 0.2), dash: paint(0xf2f1ea, 'matte', 0.1),
    kerbs: [paint(0xc8322c, 'satin'), paint(0xece9e2, 'satin')], wall: paint(0x3a3d42), rail: paint(0xe8e6e0, 'satin'), under: paint(0x3a3d42),
    accent: paint(0xff7a1a, 'satin', 0.35), board: paint(0x1d3f75, 'satin'),
  },
  /** A drum of cable that left its building site. The boards of its ends and the white marks show that it turns. */
  rolls: RIM,
  danger(solid) {
    const ring = (x: number, wide: number, sides = 12): [number, number, number][] => Array.from({ length: sides }, (_, i) => [x, RIM + Math.cos((i / sides) * Math.PI * 2) * wide, Math.sin((i / sides) * Math.PI * 2) * wide]);
    const [wood, dark, cable, white] = [paint(0xc99a5b, 'wood'), paint(0x5a4128, 'wood'), paint(0xff7a1a, 'satin', 0.2), paint(0xffffff, 'matte', 0.2)];
    for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) solid.loft(cable, [ring(x - 0.175, 0.86), ring(x, 0.98), ring(x + 0.175, 0.86)], false);
    for (const side of [-1, 1]) {
      solid.loft(wood, [ring(side * 0.88, RIM), ring(side * 1.05, RIM)]);
      for (const z of [-0.45, 0.45]) solid.box(dark, [side * 1.07 - 0.03, 0.18, z - 0.06], [side * 1.07 + 0.03, RIM * 2 - 0.18, z + 0.06]);
      for (const y of [0, RIM * 2 - 0.06]) solid.box(white, [side * 0.965 - 0.1, y, -0.3], [side * 0.965 + 0.1, y + 0.08, 0.3]);
    }
  },
};
export default part;
