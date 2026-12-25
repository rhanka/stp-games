/** The box of the shelf: the toy thrown by a spring over the workbench, a great wheel behind it. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [COPPER, SAND, SCARF, BRASS, STEEL, WHEEL, EYE] = ['#e58f58', '#f4d6a6', '#b48cff', '#e8b04c', '#b7c4dc', '#33437a', '#17203f'];

export function box({ room, block, ball, turned, cut, rod, group }: BoxKit): void {
  room({ ground: '#1b2547', far: '#0d1430', eye: [0.3, 1.5, 5.4], at: [0, 0.95, 0], night: true });
  group({ at: [0.5, 1.5, -1.6], turn: [90, 0, 0] }, () => {
    turned([0, 0, 0], [[0.7, -0.1], [1.1, -0.1], [1.1, 0.1], [0.7, 0.1]], WHEEL);
    for (let i = 0; i < 6; i++) group({ turn: [0, i * 30, 0] }, () => block([0, 0, 0], [2.6, 0.18, 0.24], WHEEL));
  });
  block([0, -0.05, 0.2], [3.4, 0.36, 1.5], '#f0b866', 0.05);
  for (const y of [0.15, 0.27]) turned([-0.8, y, 0.3], [[0.16, 0], [0.24, 0.04], [0.16, 0.08]], STEEL);
  turned([-0.8, 0.4, 0.3], [[0, 0], [0.34, 0], [0.34, 0.1], [0, 0.1]], '#66eab8');
  // Under the marks that the shelf lays on the top of a box.
  // Leaping, seen from the side: long ears laid back, legs like springs, the key in its back.
  group({ at: [0.12, 0.72, 0.3], turn: [0, 0, 22], scale: 0.85 }, () => {
    ball([0, 0.4, 0], [0.8, 0.5, 0.5], COPPER);
    ball([0, 0.34, 0], [0.76, 0.42, 0.48], SAND);
    ball([0.48, 0.64, 0], [0.42, 0.38, 0.36], COPPER);
    ball([0.64, 0.58, 0], [0.24, 0.18, 0.2], SAND);
    ball([0.76, 0.6, 0], [0.08, 0.08, 0.08], EYE);
    ball([0.56, 0.69, 0.14], [0.13, 0.15, 0.1], EYE);
    turned([0.32, 0.46, 0], [[0, 0], [0.2, 0], [0.2, 0.09], [0, 0.09]], SCARF);
    for (const z of [-0.1, 0.1]) group({ at: [0.4, 0.78, z], turn: [0, 0, 48] }, () => { cut([0, 0, 0], [[-0.03, 0], [0.03, 0], [0.12, 0.4], [0, 1], [-0.12, 0.4]], 0.05, COPPER); });
    for (const z of [-0.18, 0.18]) { rod([-0.2, 0.3, z], [-0.42, 0.08, z], 0.07, COPPER); rod([-0.42, 0.08, z], [-0.34, -0.2, z], 0.035, STEEL); rod([-0.34, -0.2, z], [-0.62, -0.42, z], 0.035, STEEL); }
    rod([-0.36, 0.36, 0], [-1, 0.3, 0], 0.025, STEEL);
    rod([-0.1, 0.55, 0], [-0.25, 0.85, 0], 0.05, BRASS);
    for (const x of [-0.47, -0.05]) group({ at: [x, 0.9, 0], turn: [90, 0, 0] }, () => turned([0, 0, 0], [[0.1, -0.05], [0.21, -0.05], [0.21, 0.05], [0.1, 0.05]], BRASS));
  });
}
