/** The box: slate and light wood, brass goal bar, plain dark pawn and ringed light pawn. */
import type { BoxKit } from '../../core/box';

const [SLATE, WOOD, BRASS] = ['#222830', '#d8cab0', '#c8a355'];
const PAWN: [number, number][] = [[0, 0], [0.3, 0], [0.22, 0.14], [0.16, 0.3], [0.22, 0.44], [0.2, 0.56], [0, 0.56]];

export function drawBox({ room, block, turned, group }: BoxKit) {
  room({ ground: '#4a5a63', far: '#222d33', eye: [0.3, 2.1, 4.7], at: [0, 0.35, 0] });
  group({ turn: [0, 22, 0] }, () => {
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) block([c - 0.5, 0.1, r - 0.5], [1, 0.2, 1], (r + c) % 2 ? SLATE : WOOD, 0.03);
    block([0, 0.23, -0.94], [2.02, 0.08, 0.12], { color: BRASS, metal: true });
    turned([-0.46, 0.2, -0.36], PAWN, { color: SLATE, gloss: 0.45 });
    turned([0.46, 0.2, 0.38], PAWN, { color: WOOD, gloss: 0.3 });
    turned([0.46, 0.5, 0.38], [[0.2, 0], [0.23, 0], [0.23, 0.06], [0.2, 0.06]], SLATE);
  });
}
