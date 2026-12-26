/** Box for the shelf: green baize, a brass plate, and two crisp salon cards. */
import type { BoxKit } from '../../core/box';

const [BAIZE, BRASS, PAPER, RED, INK] = [
  '#1f4937',
  '#c99c41',
  '#f6efdf',
  [0.62, 0.06, 0.09, 1],
  [0.12, 0.09, 0.07, 1],
] as const;

export function box({ room, block, group }: BoxKit): void {
  room({ ground: '#3b2416', far: '#1b110b', eye: [0.2, 2.1, 5.4], at: [0, 0.72, 0] });
  block([0, 0.06, 0], [2.4, 0.12, 2.0], BAIZE, 0.04);
  block([0.85, 0.16, 0.55], [0.58, 0.08, 0.36], { color: BRASS, metal: true, gloss: 0.7 }, 0.02);
  const card = (x: number, z: number, turn: number, rank: string, red: boolean) =>
    group({ at: [x, 0.62, z], turn: [-12, turn, turn * -0.35] }, () =>
      block([0, 0, 0], [0.76, 1.06, 0.05], {
        color: PAPER,
        on: 'front',
        print(r, w, h) {
          const c = red ? RED : INK;
          r.text(rank, w * 0.5, h * 0.36, 60, c, { weight: 'bold' });
          r.poly([w * 0.5, h * 0.6, w * 0.66, h * 0.75, w * 0.5, h * 0.9, w * 0.34, h * 0.75], c);
        },
      }, 0.02),
    );
  card(-0.56, 0.2, 12, 'A', true);
  card(0.14, 0.34, -8, '7', false);
}
