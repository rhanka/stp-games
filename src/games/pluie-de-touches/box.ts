import type { BoxKit } from '../../core/box';

export function pianoBox({ room, block, ball, group }: BoxKit) {
  room({ ground: '#207e77', far: '#144a52' });
  group({ turn: [0, -14, 0] }, () => {
    block([0, 0.24, 0], [2.12, 0.34, 1.15], '#173347', 0.10);
    for (let i = 0; i < 7; i++) block([(i - 3) * 0.27, 0.44, 0.08], [0.25, 0.12, 0.91], '#fff0cc', 0.025);
    for (const i of [-2.5, -1.5, 0.5, 1.5, 2.5]) block([i * 0.27, 0.52, -0.11], [0.14, 0.12, 0.63], '#173347', 0.03);
    ball([0, 1.03, 0], 0.15, '#fff0cc');
    ball([0.36, 1.48, 0], 0.12, '#fff0cc');
    ball([-0.40, 1.83, 0], 0.1, '#fff0cc');
  });
}
