/** The streets around the opera, at midnight. */
import { PARIS } from '../../../cities/places/paris';
import { CYBERPUNK } from '../../../cities/themes/cyberpunk';
import { PARIS_ROAD } from '../parisRoad';
import { paint } from '../solid';
import type { Part } from '../world';

/** The light of the theme, stronger on what moves: a machine must stand out from its road. */
const part: Part = {
  place: PARIS,
  theme: CYBERPUNK,
  mood: {
    ...CYBERPUNK.mood,
    key: { direction: [0.35, 0.75, 0.6], color: [0.5, 0.62, 1.05], soft: 0.25 },
    sky: [0.14, 0.16, 0.34],
    rim: { direction: [0.1, 0.45, -0.85], color: [0.95, 0.45, 1.05] },
  },
  lamps: true,
  circuit: PARIS_ROAD,
  ink: {
    road: paint(0x1b1d2e, 'satin'), rough: paint(0x4a4038, 'earth'), line: paint(0xdce8ff, 'matte', 1.1), dash: paint(0x8f9ad0, 'matte', 0.7),
    kerbs: [paint(0xe23a30, 'satin', 0.4), paint(0xe8edff, 'satin', 0.35)], wall: paint(0x2b2a4c), rail: paint(0x9fc3ff, 'matte', 1.2), under: paint(0x1b1a36, 'stone'),
    accent: paint(0xff4f45, 'matte', 1.5), board: paint(0x14132a),
  },
  /** A rubbish container that got away. */
  danger(solid) {
    const [steel, light] = [paint(0x2f6d5a, 'enamel'), paint(0xff4f45, 'matte', 1.8)];
    solid.loft(steel, [0.35, 1.9].map((y, i) => [[-1.2 - i * 0.25, y, -0.8 - i * 0.2], [1.2 + i * 0.25, y, -0.8 - i * 0.2], [1.2 + i * 0.25, y, 0.8 + i * 0.2], [-1.2 - i * 0.25, y, 0.8 + i * 0.2]]));
    solid.box(paint(0x1c2028), [-1.5, 1.9, -1.05], [1.5, 2.06, 1.05]);
    for (const x of [-1, 1]) for (const z of [-0.6, 0.6]) solid.box(paint(0x101119, 'rubber'), [x - 0.1, 0, z - 0.18], [x + 0.1, 0.36, z + 0.18]);
    for (const x of [-1, 1]) solid.box(light, [x - 0.22, 2.06, -0.2], [x + 0.22, 2.3, 0.2]);
    for (let i = 0; i < 5; i++) solid.face(light, [0, 1, 0], [-1.2 + i * 0.5, 0.8, 0.95], [-1 + i * 0.5, 0.8, 0.95], [-0.8 + i * 0.5, 1.4, 1], [-1 + i * 0.5, 1.4, 1]);
  },
};
export default part;
