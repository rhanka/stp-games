/** Essorage from behind, for the catalogue's solid cover. */
import type { BoxKit, Look } from '../../core/box';

const ENAMEL: Look = { color: '#eef4f8', gloss: 0.7 };
const CHROME: Look = { color: '#c3c6c3', metal: true, gloss: 0.75 };
const RUBBER: Look = { color: '#151821', gloss: 0.3 };
const NAVY = '#1f2a48';
const TAIL: Look = { color: '#37e0ff', glow: 1.15 };

export function box({ room, block, ball, turned, cut, rod, group }: BoxKit): void {
  room({ ground: '#e7b873', far: '#5bb8ec', eye: [0.2, 1.9, 5.4], at: [0, 0.8, 0] });
  group({ turn: [0, -23, -5] }, () => {
    for (const x of [-0.64, -0.46, 0.46, 0.64]) {
      group({ at: [x, 0.26, 0.78], turn: [0, 0, 90] }, () => {
        turned([0, 0, 0], [[0, -0.07], [0.24, -0.07], [0.26, -0.04], [0.26, 0.04], [0.24, 0.07], [0, 0.07]], RUBBER);
      });
    }
    for (const x of [-0.56, 0.56]) {
      group({ at: [x, 0.16, -0.74], turn: [0, 0, 90] }, () => {
        turned([0, 0, 0], [[0, -0.07], [0.16, -0.07], [0.16, 0.07], [0, 0.07]], RUBBER);
      });
    }
    block([0, 0.56, 0.03], [1.12, 0.84, 1.52], ENAMEL, 0.06);
    block([0, 1, 0.03], [1.16, 0.16, 1.57], ENAMEL, 0.04);
    block([-0.22, 0.99, 0.83], [0.31, 0.09, 0.04], NAVY, 0.02);
    block([0.05, 0.90, 0.83], [0.41, 0.028, 0.04], TAIL, 0.008);
    group({ at: [0.39, 0.99, 0.84], turn: [90, 0, 0] }, () => {
      turned([0, 0, 0], [[0, 0], [0.065, 0], [0.065, 0.035], [0, 0.04]], TAIL);
    });

    group({ at: [0, 0.53, 0.82], turn: [90, 0, 0] }, () => {
      turned([0, 0, 0], [[0.33, 0], [0.42, 0], [0.43, 0.025], [0.41, 0.085], [0.35, 0.085], [0.33, 0.045], [0.33, 0]], CHROME);
      turned([0, 0, 0], [[0, 0], [0.35, 0], [0.35, 0.03], [0, 0.03]], NAVY);
    });
    for (const [x, y, angle, color] of [[-0.14, 0.6, -20, '#f3e9ce'], [0.13, 0.52, 33, '#99dfea'], [-0.06, 0.39, 16, '#cbcfe7']] as const) {
      group({ at: [x, y, 0.87], turn: [0, 0, angle] }, () => block([0, 0, 0], [0.16, 0.08, 0.03], color, 0.02));
    }
    rod([0.46, 0.35, 0.76], [0.58, 0.25, 1.00], 0.072, RUBBER);

    block([0, 1.02, -0.41], [0.45, 0.3, 0.58], NAVY, 0.08);
    ball([0, 1.38, -0.53], [0.48, 0.45, 0.48], ENAMEL);
    block([0, 1.36, -0.28], [0.38, 0.06, 0.03], TAIL, 0.015);
    for (const side of [-1, 1]) {
      cut([side * 0.16, 1.61, -0.53], [[-0.08, -0.09], [0.08, -0.09], [side * 0.06, 0.16]], 0.09, NAVY, 0.015);
    }
  });
}
