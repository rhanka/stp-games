import type { BoxKit } from '../../core/box';
const [S, I, B] = ['#cbc5b6', '#f6eedf', '#d4ae56'];
const K: [number, number][] = [[0, 0], [.44, 0], [.46, .08], [.32, .22], [.25, .56], [.32, .68], [.3, .92], [0, .92]];
const P: [number, number][] = [[0, 0], [.1, 0], [0, .24]];
export function drawBox({ room, block, turned, group }: BoxKit) {
  room({ ground: '#6e2e3b', far: '#2c1017', eye: [.2, 1.9, 4.4], at: [0, .65, 0] });
  group({ turn: [0, 18, 0] }, () => {
    block([0, .14, 0], [1.9, .28, 1.9], S, .04);
    for (const x of [-.64, .64]) block([x, .85, -.56], [.56, 1.24, .42], S, .03);
    block([0, 1.22, -.56], [1.84, .52, .44], S, .03);
    for (const x of [-.7, 0, .7]) block([x, 1.58, -.56], [.34, .24, .44], S, .02);
    turned([0, .28, .16], K, { color: I, gloss: .45 });
    turned([0, 1.16, .16], [[.28, 0], [.34, 0], [.34, .12], [.28, .12]], { color: B, metal: true });
    for (const [x, z] of [[.24, 0], [-.24, 0], [0, .24], [0, -.24]]) turned([x, 1.28, .16 + z], P, { color: B, metal: true });
  });
}
