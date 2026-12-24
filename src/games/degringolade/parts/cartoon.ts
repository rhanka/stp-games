/** The streets of Paris as a cartoon, at noon. */
import { PARIS } from '../../../cities/places/paris';
import { CARTOON } from '../../../cities/themes/cartoon';
import { PARIS_ROAD } from '../parisRoad';
import { paint } from '../solid';
import type { Part } from '../world';

const RIM = 1.35;
const part: Part = {
  place: PARIS,
  theme: CARTOON,
  mood: CARTOON.mood,
  circuit: PARIS_ROAD,
  ink: {
    road: paint(0x5b6480), rough: paint(0xf0d9a8), line: paint(0xffffff, 'matte', 0.2), dash: paint(0xffffff, 'matte', 0.1),
    kerbs: [paint(0xd8231b, 'satin'), paint(0xf4f4f4, 'satin')], wall: paint(0x34406a), rail: paint(0xffd45e, 'satin'), under: paint(0x34406a),
    accent: paint(0xffb400, 'satin', 0.35), board: paint(0x2a1f5c, 'satin'),
  },
  /** A cheese that got away, with red wax on its edges. Its holes and the slice that is missing show that it turns. */
  rolls: RIM,
  danger(solid) {
    const [wax, cheese, hole] = [paint(0xd8231b, 'satin'), paint(0xffc93c, 'satin', 0.15), paint(0xb8741a)];
    const SIDES = 14;
    const at = (x: number, i: number, r = RIM): [number, number, number] => [x, RIM + Math.cos((i / SIDES) * Math.PI * 2) * r, Math.sin((i / SIDES) * Math.PI * 2) * r];
    // Two sides of the fourteen are the slice.
    const cut = (x: number): [number, number, number][] => [[x, RIM, 0], ...Array.from({ length: SIDES - 1 }, (_, i) => at(x, i + 1))];
    solid.loft(cheese, [cut(-0.85), cut(0.85)]);
    for (let i = 1; i < SIDES - 1; i++) {
      for (const [from, to] of [[-0.9, -0.55], [0.55, 0.9]]) solid.face(wax, [0, RIM, 0], at(from, i, RIM + 0.05), at(to, i, RIM + 0.05), at(to, i + 1, RIM + 0.05), at(from, i + 1, RIM + 0.05));
      // Seen from behind, the holes go round.
      const x = (i % 3) * 0.3 - 0.3;
      if (i % 2) solid.face(hole, [0, RIM, 0], at(x - 0.17, i + 0.25, RIM + 0.03), at(x + 0.17, i + 0.25, RIM + 0.03), at(x + 0.17, i + 0.75, RIM + 0.03), at(x - 0.17, i + 0.75, RIM + 0.03));
    }
    for (const side of [-1, 1]) for (const [a, r, size] of [[2.6, 0.85, 0.24], [5, 0.7, 0.3], [7.4, 0.95, 0.2], [9.6, 0.6, 0.27], [11.6, 0.95, 0.18]]) {
      const [, y, z] = at(0, a, r);
      solid.face(hole, [0, y, z], ...Array.from({ length: 6 }, (_, k): [number, number, number] => [side * 0.87, y + Math.cos((k / 6) * Math.PI * 2) * size, z + Math.sin((k / 6) * Math.PI * 2) * size]));
    }
  },
};
export default part;
