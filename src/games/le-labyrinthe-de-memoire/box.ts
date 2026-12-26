import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, ball, turned, group }: BoxKit) {
  const slate = '#1f334a';
  const stone = '#c9beaa';
  const brass = '#d9a74a';
  room({ ground: '#2a415b', far: '#132133', eye: [2.2, 2.5, 4.9], at: [0, 0.72, 0] });
  turned([0, 0, 0], [[0, 0], [1.26, 0], [1.22, 0.14], [1.08, 0.22], [0, 0.22]], { color: brass, metal: true, gloss: 0.72 });
  block([0, 0.25, 0], [1.62, 0.1, 1.62], slate, 0.03);
  group({ at: [0, 0.3, 0] }, () => {
    block([-0.52, 0.42, -0.52], [0.18, 0.84, 1.04], stone, 0.03);
    block([0.22, 0.42, 0.52], [1.02, 0.84, 0.18], stone, 0.03);
    block([0.52, 0.42, -0.22], [0.18, 0.84, 1.04], stone, 0.03);
    ball([0, 0.62, 0], 0.24, { color: brass, glow: 0.85, gloss: 0.7 });
    block([0, 0.14, 0], [0.46, 0.28, 0.46], { color: brass, metal: true, gloss: 0.6 }, 0.04);
  });
}
