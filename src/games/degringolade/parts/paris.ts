/** The streets around the opera, in the afternoon. */
import { PARIS } from '../../../cities/places/paris';
import { TODAY } from '../../../cities/themes/today';
import { PARIS_ROAD } from '../parisRoad';
import { paint } from '../solid';
import type { Part } from '../world';

const part: Part = {
  place: PARIS,
  theme: TODAY,
  mood: TODAY.mood,
  circuit: PARIS_ROAD,
  ink: {
    rd: paint(0x54565a, 'matte'), rg: paint(0xd0b897, 'earth'), ln: paint(0xfff7e5), ds: paint(0xe9e8e2),
    kb: [paint(0xe23a30, 'satin'), paint(0xfff7e5)], wl: paint(0xc98e58), rl: paint(0x416e78), un: paint(0x7d8791, 'stone'),
    ac: paint(0xff6b26), bd: paint(0x293951),
  },
  /** A rubbish container that got away. */
  danger(solid) {
    const [steel, light] = [paint(0x2f6d5a, 'enamel'), paint(0xff4f45, 'matte', 1.8)];
    solid.lo(steel, [0.35, 1.9].map((y, i) => [[-1.2 - i * 0.25, y, -0.8 - i * 0.2], [1.2 + i * 0.25, y, -0.8 - i * 0.2], [1.2 + i * 0.25, y, 0.8 + i * 0.2], [-1.2 - i * 0.25, y, 0.8 + i * 0.2]]));
    solid.bx(paint(0x1c2028), [-1.5, 1.9, -1.05], [1.5, 2.06, 1.05]);
    for (const x of [-1, 1]) for (const z of [-0.6, 0.6]) solid.bx(paint(0x101119, 'rubber'), [x - 0.1, 0, z - 0.18], [x + 0.1, 0.36, z + 0.18]);
    for (const x of [-1, 1]) solid.bx(light, [x - 0.22, 2.06, -0.2], [x + 0.22, 2.3, 0.2]);
    for (let i = 0; i < 5; i++) solid.fa(light, [0, 1, 0], [-1.2 + i * 0.5, 0.8, 0.95], [-1 + i * 0.5, 0.8, 0.95], [-0.8 + i * 0.5, 1.4, 1], [-1 + i * 0.5, 1.4, 1]);
  },
};
export default part;
