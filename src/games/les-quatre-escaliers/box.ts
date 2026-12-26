import type { BoxKit } from '../../core/box';
const [S, T, P, R] = ['#e8dec8', '#b85a38', '#fbf3e0', [0.62, 0.11, 0.08, 1]] as const;
export function box({ room, block, group }: BoxKit): void {
  room({ ground: '#264d59', far: '#142c34', eye: [0.4, 1.8, 5.2], at: [0, 0.72, 0] });
  for (let i = 0; i < 4; i++) {
    const [x, h] = [-0.75 + i * 0.5, 0.34 + i * 0.3];
    block([x, h / 2, -0.1], [0.48, h, 0.96], S, 0.03);
    block([x, h + 0.02, -0.1], [0.52, 0.05, 1.0], T, 0.015);
  }
  group({ at: [0.75, 1.56, 0.42], turn: [-12, -16, 4] }, () => block([0, 0, 0], [0.58, 0.82, 0.05], {
    color: P, on: 'front', print(r, w, h) {
      r.text('4', w / 2, h * 0.36, 66, R, { weight: 'bold' });
      r.poly([w / 2, h * 0.62, w * 0.68, h * 0.76, w / 2, h * 0.9, w * 0.32, h * 0.76], R);
    },
  }, 0.02));
}
