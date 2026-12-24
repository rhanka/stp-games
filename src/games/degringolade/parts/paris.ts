/** The streets around the opera, at midnight. */
import { PARIS } from '../../../cities/places/paris';
import { CYBERPUNK } from '../../../cities/themes/cyberpunk';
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
  /** Real streets around an opera. Eleven bends, both ways; an avenue where one flies over a crossing. */
  circuit: {
    id: 'paris',
    knots: PARIS.knots,
    published: true,
    line: 250,
    ramps: [{ at: 0.248, long: 12, up: 1.9 }, { at: 0.87, long: 22, up: 3.6 }],
    cuts: [],
    pads: [[0.03, 0.5], [0.135, 0.6], [0.202, 0], [0.24, 0], [0.348, -0.5], [0.44, -0.6], [0.522, 0], [0.57, 0.6], [0.685, 0.2], [0.75, -0.6], [0.858, 0], [0.965, -0.5]],
    boxes: [0.06, 0.36, 0.59, 0.835],
    // Before each hard bend, from its outside to its inside: the line that a good slide takes.
    nuts: [[0.095, -0.5, -0.5], [0.143, 0.7, -0.6], [0.3, 0.7, -0.6], [0.38, -0.7, 0.6], [0.443, -0.6, 0.6], [0.51, 0.5, -0.5], [0.642, 0.7, -0.6], [0.704, 0.7, -0.6], [0.785, 0.6, -0.5], [0.94, 0.5, 0.5]],
    danger: 0.555,
    lessons: { route: 0.93, virage: 0.14, cube: 0.555 },
  },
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
