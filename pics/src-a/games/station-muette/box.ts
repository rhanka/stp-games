/** The box of the shelf: the telephone of the station under its lamp, its handset lifted, and the sea behind. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [NIGHT, OAK, BRASS] = ['#1b1b20', '#6b4626', '#d8a850'];

export function box({ room, block, ball, turned, rod, group, behind }: BoxKit): void {
  room({ ground: '#3a281c', far: '#0c1620', eye: [0.5, 1.5, 4.9], at: [0, 0.8, 0] });
  behind(() => ball([1.05, 2, -2], 0.42, { color: '#eef2ee', glow: 0.9 }));
  block([0, 0.05, 0], [2.3, 0.1, 1.4], OAK);
  block([0, 0.42, 0], [1.4, 0.64, 0.8], { color: NIGHT, gloss: 0.8 }, 0.12);
  block([0, 0.42, 0.41], [0.52, 0.2, 0.03], { color: BRASS, metal: true });
  for (const x of [-0.3, 0.3]) rod([x, 0.72, 0], [x, 0.98, 0], 0.04, { color: BRASS, metal: true });
  group({ at: [0, 1.22, 0], turn: [0, 0, 14] }, () => {
    rod([-0.6, 0.06, 0], [0.6, 0.06, 0], 0.085, { color: NIGHT, gloss: 0.8 });
    for (const x of [-0.62, 0.62]) turned([x, -0.2, 0], [[0, 0], [0.2, 0], [0.2, 0.08], [0.09, 0.28], [0, 0.28]], { color: NIGHT, gloss: 0.8 });
  });
  rod([0.7, 0.45, 0], [0.94, 0.45, 0], 0.05, { color: BRASS, metal: true });
  rod([0.9, 0.45, 0], [0.9, 0.45, 0.42], 0.045, '#c4c8ce');
  rod([0.9, 0.45, 0.42], [1.14, 0.45, 0.42], 0.075, OAK);
}
