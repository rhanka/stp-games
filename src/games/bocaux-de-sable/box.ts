import type { BoxKit } from '../../core/box';

export function box({ room, group, rod, turned }: BoxKit) {
  room({ ground: '#24616c', far: '#143441' });
  const glass = { color: '#cdf5f6', gloss: 1 };
  const gold = '#ffbb38';
  function jar() {
    for (const y of [0, 1.1]) turned([0, y, 0], [[0.36, 0], [0.44, 0], [0.44, 0.08], [0.36, 0.08], [0.36, 0]], glass);
    for (const x of [-0.39, 0.39]) rod([x, 0.04, 0.1], [x, 1.13, 0.1], 0.035, glass);
    rod([0, 0.03, 0], [0, 0.45, 0], 0.38, '#fa705c');
    rod([0, 0.46, 0], [0, 0.86, 0], 0.38, gold);
  }
  group({ at: [0.4, 0, 0] }, jar);
  group({ at: [-0.85, 1.93, 0], turn: [0, 0, -94] }, jar);
  rod([0.34, 1.45, 0], [0.4, 0.85, 0], 0.055, gold);
}
