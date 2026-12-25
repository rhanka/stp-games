/** The box of the shelf: the toy thrown by a spring over the workbench, a great wheel behind it. Runs when the site is built. */
import type { BoxKit, Look } from '../../core/box';

const tin = (color: string): Look => ({ color, gloss: 0.6 });
const [COAT, FACE, BOOT, BRASS, STEEL] = [tin('#3fb6f2'), tin('#fff1d8'), tin('#ff8a4c'), tin('#e8b04c'), tin('#b7c4dc')];
const [WHEEL, EYE] = ['#33437a', '#17203f'];

export function box({ room, block, ball, turned, rod, group }: BoxKit): void {
  room({ ground: '#1b2547', far: '#0d1430', eye: [0.3, 1.5, 5.4], at: [0, 0.95, 0], night: true });
  group({ at: [0.5, 1.5, -1.6], turn: [90, 0, 0] }, () => {
    turned([0, 0, 0], [[0.6, -0.1], [1.15, -0.1], [1.15, 0.1], [0.6, 0.1]], WHEEL);
    for (let i = 0; i < 14; i++) group({ turn: [0, (i * 360) / 14, 0] }, () => block([1.24, 0, 0], [0.26, 0.2, 0.26], WHEEL, 0.04));
    for (let i = 0; i < 3; i++) group({ turn: [0, i * 60, 0] }, () => block([0, 0, 0], [1.3, 0.12, 0.14], WHEEL, 0.02));
  });
  block([0, -0.1, 0.1], [3.4, 0.2, 1.7], tin('#f0b866'), 0.05);
  for (let i = 0; i < 4; i++) turned([-0.8, 0.05 + i * 0.09, 0.2], [[0.16, 0], [0.24, 0.02], [0.16, 0.05]], STEEL);
  turned([-0.8, 0.42, 0.2], [[0, 0], [0.34, 0], [0.34, 0.09], [0, 0.09]], { color: '#66eab8', glow: 0.4 });
  group({ at: [0.05, 0.55, 0.25], turn: [0, 0, 16], scale: 1.25 }, () => {
    ball([0, 0.5, 0], [0.72, 0.64, 0.64], FACE);
    ball([0.22, 0.8, 0], [0.54, 0.52, 0.5], FACE);
    ball([0.46, 0.74, 0], [0.26, 0.2, 0.2], FACE);
    ball([0.59, 0.75, 0], [0.11, 0.11, 0.11], BOOT);
    group({ turn: [0, 0, 14] }, () => turned([0.08, 0.36, 0], [[0, 0], [0.37, 0], [0.37, 0.16], [0, 0.16]], COAT));
    for (const side of [-1, 1]) {
      ball([0.4, 0.88, side * 0.17], [0.13, 0.15, 0.1], EYE);
      group({ at: [0.1, 1, side * 0.15], turn: [side * 16, 0, 24] }, () => { ball([0, 0.3, 0], [0.24, 0.66, 0.36], FACE); ball([0.05, 0.3, 0.05], [0.18, 0.5, 0.28], BOOT); });
      rod([-0.02, 0.28, side * 0.16], [-0.2 * side, 0.02, side * 0.2], 0.045, STEEL);
      block([-0.2 * side + 0.1, 0, side * 0.2], [0.42, 0.11, 0.17], BOOT, 0.05);
    }
    for (let i = 0; i < 5; i++) rod([-0.3 - i * 0.14, 0.42 + i * i * 0.025, 0], [-0.44 - i * 0.14, 0.42 + (i + 1) ** 2 * 0.025, 0], 0.03, STEEL);
    ball([-1.08, 1.1, 0], [0.26, 0.3, 0.2], BOOT);
    rod([-0.15, 0.72, 0], [-0.42, 0.98, 0], 0.05, BRASS);
    for (const [x, y] of [[-0.6, 0.86], [-0.3, 1.16]] as const) group({ at: [x, y, 0], turn: [90, 0, 0] }, () => turned([0, 0, 0], [[0.1, -0.05], [0.23, -0.05], [0.23, 0.05], [0.1, 0.05]], BRASS));
  });
  for (const [x, y] of [[1.05, 1.75], [1.35, 1.2]] as const) group({ at: [x, y, 0.3], turn: [90, 0, 20] }, () => {
    turned([0, 0, 0], [[0.06, -0.04], [0.15, -0.04], [0.15, 0.04], [0.06, 0.04]], { color: '#ffd766', glow: 0.4 });
    for (let i = 0; i < 8; i++) group({ turn: [0, i * 45, 0] }, () => block([0.17, 0, 0], [0.08, 0.08, 0.07], { color: '#ffd766', glow: 0.4 }));
  });
}
