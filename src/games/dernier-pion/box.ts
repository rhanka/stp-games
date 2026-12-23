/** The box: one small wooden person jumps over another, and a crown waits. */
import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, ball, turned, group }: BoxKit) {
  room({ ground: '#8f5330', far: '#d9a878', eye: [0.5, 2.3, 5.6], at: [-0.05, 0.95, 0] });
  for (const x of [-1, 0, 1]) {
    block([x, 0.06, 0.35], [0.94, 0.12, 0.94], '#c58a55', 0.06);
    if (x) turned([x, 0.12, 0.35], [[0, 0], [0.2, 0], [0.2, 0.012], [0, 0.012]], '#33190d');
  }
  const person = (x: number, y: number, lean: number, color: string, dark: string, hat: 'cone' | 'brim') => group({ at: [x, y, 0.35], turn: [0, 14, lean], scale: 1.08 }, () => {
    turned([0, 0, 0], [[0, 0], [0.29, 0], [0.29, 0.09], [0.25, 0.12], [0.27, 0.3], [0.17, 0.52], [0, 0.55]], { color, gloss: 0.6 });
    turned([0, 0, 0], [[0, 0], [0.31, 0], [0.31, 0.08], [0, 0.08]], dark);
    ball([0, 0.66, 0], 0.42, { color: '#f6cfa2', gloss: 0.5 });
    for (const side of [-0.075, 0.075]) {
      ball([side, 0.68, 0.19], 0.055, { color: '#2a1a16', gloss: 0.8 });
      ball([side * 1.7, 0.615, 0.165], [0.07, 0.05, 0.04], '#ee9a7c');
    }
    if (hat === 'cone') turned([0, 0.77, 0], [[0, 0], [0.21, 0], [0.19, 0.04], [0.02, 0.36], [0, 0.37]], { color, gloss: 0.2 });
    else turned([0, 0.79, 0], [[0, 0], [0.27, 0], [0.27, 0.03], [0.16, 0.05], [0.15, 0.22], [0, 0.23]], { color, gloss: 0.2 });
  });
  person(0.12, 0.12, 0, '#3d9a5c', '#1c5733', 'brim');
  person(-0.5, 1.02, 18, '#f0b32e', '#8d5f0a', 'cone');
}
