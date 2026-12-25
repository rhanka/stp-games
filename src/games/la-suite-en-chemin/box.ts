import type { BoxKit } from '../../core/box';

export function drawBox({ room, rod, turned, ball }: BoxKit) {
  const stone = '#ddd0ba', rope = '#c4833f', frog = '#49a35a';
  room({ ground: '#1f6e78', far: '#134452', eye: [0.3, 2.5, 4.9], at: [0, 0.2, 0] });
  const spots: readonly [number, number, number][] = [[-0.85, 0.14, 0.55], [0, 0.14, -0.15], [0.85, 0.14, -0.55]];
  for (const at of spots) turned([at[0], 0, at[2]], [[0.42, 0], [0.46, 0.08], [0.42, 0.18], [0, 0.18]], stone);
  rod(spots[0], spots[1], 0.065, rope);
  rod(spots[1], spots[2], 0.065, rope);
  ball([-0.85, 0.34, 0.55], [0.28, 0.22, 0.26], frog);
  ball([-0.96, 0.5, 0.42], 0.085, frog);
  ball([-0.74, 0.5, 0.42], 0.085, frog);
}
