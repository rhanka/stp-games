import type { BoxKit } from '../../core/box';
const [K, S, P, R] = ['#d4a671', '#8f3216', '#fbf3e0', [0.68, 0.13, 0.09, 1]] as const;
export function box({ room, block, group }: BoxKit): void {
  room({ ground: '#6e4f38', far: '#3e2b1d', eye: [0.5, 1.85, 5.2], at: [0, 0.7, 0] });
  group({ at: [-0.15, 0, -0.15], turn: [0, 18, 0] }, () => {
    block([0, 0.68, 0], [1.7, 1.36, 1.36], K, 0.05);
    block([0, 1.38, 0], [1.74, 0.06, 0.28], P, 0.01);
    for (const x of [-0.52, 0.52]) block([x, 0.69, 0], [0.16, 1.44, 1.44], S, 0.02);
  });
  for (const [x, z, a, t] of [[0.76, 0.62, -16, '2'], [0.28, 0.78, -4, 'A']] as const)
    group({ at: [x, 0.48, z], turn: [-12, a, -a * 0.35] }, () => block([0, 0, 0], [0.62, 0.86, 0.05], {
      color: P, on: 'front', print(r, w, h) {
        r.text(t, w / 2, h * 0.36, 66, R, { weight: 'bold' });
        r.poly([w / 2, h * 0.62, w * 0.68, h * 0.76, w / 2, h * 0.9, w * 0.32, h * 0.76], R);
      },
    }, 0.02));
}
