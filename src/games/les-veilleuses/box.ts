import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, turned, rod }: BoxKit) {
  const stone = '#dfd3be', bronze = '#4a351e', amber = { color: '#ffd97a', glow: 0.9 };
  room({ ground: '#1f283d', far: '#111827', eye: [0.3, 2.3, 4.9], at: [0, 0.35, 0], night: true });
  block([-0.92, 0.38, -0.35], [0.72, 0.76, 0.72], stone, 0.05);
  block([0.92, 0.38, -0.35], [0.72, 0.76, 0.72], stone, 0.05);
  turned([0, 0, 0.22], [[0.42, 0], [0.46, 0.08], [0.34, 0.16], [0, 0.16]], bronze);
  turned([0, 0.16, 0.22], [[0.24, 0], [0.24, 0.56], [0, 0.56]], amber);
  turned([0, 0.72, 0.22], [[0.44, 0], [0.22, 0.26], [0.1, 0.36], [0, 0.36]], bronze);
  for (const x of [-0.28, 0.28]) rod([x, 0.16, 0.22], [x, 0.74, 0.22], 0.035, '#c9963e');
}
