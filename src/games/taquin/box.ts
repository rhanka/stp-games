import type { BoxKit } from '../../core/box';

export function drawBox({ room, block }: BoxKit) {
  room({ ground: '#e8d8be', eye: [0.4, 2.7, 4.4], at: [0, 0.2, 0] });
  block([0, 0.08, 0], [2.16, 0.16, 2.16], '#4f2e1c', 0.05);
  for (let i = 0; i < 8; i++) {
    const r = Math.floor(i / 3), c = i % 3;
    const x = (c - 1) * 0.64, z = (r - 1) * 0.64;
    const color = i % 3 === 0 ? '#d64538' : i % 3 === 1 ? '#f5efe2' : '#2a6f9e';
    block([x, 0.23, z], [0.58, 0.18, 0.58], color, 0.04);
  }
}
