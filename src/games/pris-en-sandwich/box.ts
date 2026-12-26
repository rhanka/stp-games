import type { BoxKit } from '../../core/box';

const [DARK, LIGHT, PALE, BRASS] = ['#1f2329', '#8f816d', '#ede7db', '#c8a152'];
const DISC: [number, number][] = [[0, 0], [0.32, 0], [0.34, 0.07], [0.3, 0.19], [0.22, 0.22], [0, 0.22]];
const RING: [number, number][] = [[0.14, 0], [0.2, 0], [0.2, 0.05], [0.14, 0.05]];

export function drawBox({ room, block, turned, group }: BoxKit) {
  room({ ground: '#5c3b2e', far: '#2d1c15', eye: [0.25, 2.3, 4.9], at: [0, 0.3, 0] });
  group({ turn: [0, 24, 0] }, () => {
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) block([c - 1, 0.1, r - 0.5], [0.98, 0.2, 0.98], (r + c) % 2 ? DARK : LIGHT, 0.03);
    block([-1.44, 0.14, -0.94], [0.22, 0.28, 0.22], { color: BRASS, metal: true }, 0.02);
    for (const x of [-1, 1]) {
      turned([x, 0.2, 0.5], DISC, { color: DARK, gloss: 0.25 });
      turned([x, 0.405, 0.5], RING, { color: BRASS, metal: true });
    }
    turned([0, 0.2, 0.5], DISC, { color: PALE, gloss: 0.2 });
    group({ at: [0, 0.425, 0.5], turn: [0, 45, 0] }, () => block([0, 0, 0], [0.24, 0.03, 0.24], DARK, 0.01));
  });
}
