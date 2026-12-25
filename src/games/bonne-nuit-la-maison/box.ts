import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, cut, ball, behind }: BoxKit) {
  const slate = '#262447', brick = '#de7964';
  const amber = { color: '#ffda82', glow: 0.85 };
  room({ ground: slate, eye: [1.1, 1.8, 5.3], night: true });
  block([0, 0.62, 0], [2, 1.24, 1.22], brick, 0.05);
  block([-0.61, 1.55, 0], [0.28, 0.68, 0.34], brick);
  cut([0, 1.21, 0], [[-1.15, 0], [1.15, 0], [0, 0.78]], 1.5, slate, 0.035);
  for (const i of [-1, 0, 1]) {
    block([i*0.61, 0.68, 0.63], [0.48, 0.74, 0.09], i ? slate : amber);
    block([i*0.61, 0.68, 0.695], [0.04, 0.72, 0.04], i ? brick : slate);
  }
  behind(() => ball([0.8, 1.68, -0.6], 0.24, amber));
}
