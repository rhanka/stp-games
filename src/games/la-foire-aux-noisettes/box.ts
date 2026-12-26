/** Shelf box: autumn market baize, central +9 harvest crate, brass-acorn 11 and slate-leaf 8 cards. */
import type { BoxKit } from '../../core/box';

const [WOOD, IVORY, INK, BRASS, SLATE, CREAM] = [
  '#7e4c23', '#f6eedb', [0.11, 0.07, 0.04, 1], [0.76, 0.56, 0.19, 1], [0.24, 0.39, 0.49, 1], [0.97, 0.94, 0.85, 1],
] as const;

export function box({ room, block, group }: BoxKit): void {
  room({ ground: '#3d5234', far: '#1c2b1b', eye: [0.15, 2.2, 5.2], at: [0, 0.72, 0] });
  block([0, 0.48, -0.08], [1.05, 0.86, 0.44], {
    color: WOOD,
    on: 'front',
    print(r, w, h) {
      r.text('+9', w * 0.5, h * 0.52, 46, CREAM, { weight: 'bold' });
    },
  }, 0.04);
  const card = (x: number, turn: number, num: string, acorn: boolean) =>
    group({ at: [x, 0.82, 0.34], turn: [-10, turn, turn * -0.25] }, () =>
      block([0, 0, 0], [0.68, 0.96, 0.05], {
        color: IVORY,
        on: 'front',
        print(r, w, h) {
          r.text(num, w * 0.5, h * 0.36, 48, INK, { weight: 'bold' });
          if (acorn) r.circle(w * 0.5, h * 0.72, 16, BRASS);
          else r.poly([w * 0.5, h * 0.58, w * 0.68, h * 0.74, w * 0.5, h * 0.9, w * 0.32, h * 0.74], SLATE);
        },
      }, 0.02),
    );
  card(-0.82, 16, '11', true);
  card(0.82, -16, '8', false);
}
