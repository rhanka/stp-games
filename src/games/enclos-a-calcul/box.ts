import type { BoxKit } from '../../core/box';

export function drawBox({ room, block, group }: BoxKit): void {
  room({ ground: '#3b4d5e', far: '#1e2832', eye: [0.35, 2.25, 4.7], at: [0, 0.25, 0] });
  // Three bevelled slate tiles arranged in an L-shape
  block([-0.55, 0.08, -0.45], [0.96, 0.16, 0.96], { color: '#2b3846', gloss: 0.25 }, 0.04);
  block([0.45, 0.08, -0.45], [0.96, 0.16, 0.96], { color: '#32404f', gloss: 0.25 }, 0.04);
  block([-0.55, 0.08, 0.55], [0.96, 0.16, 0.96], { color: '#32404f', gloss: 0.25 }, 0.04);
  // Low pale limestone dry-stone pen border framing the L-shape
  block([-0.05, 0.24, -0.96], [2.08, 0.2, 0.14], '#c8c0ae', 0.03);
  block([-1.06, 0.24, 0.05], [0.14, 0.2, 2.08], '#b8b09d', 0.03);
  block([0.96, 0.24, -0.45], [0.14, 0.2, 1.08], '#c8c0ae', 0.03);
  block([-0.55, 0.24, 1.06], [1.08, 0.2, 0.14], '#b8b09d', 0.03);
  block([0.45, 0.24, 0.06], [1.04, 0.2, 0.14], '#c8c0ae', 0.03);
  block([-0.04, 0.24, 0.56], [0.14, 0.2, 1.08], '#b8b09d', 0.03);
  // Engraved brass clue tag "12×" on the top-left tile
  group({ at: [-0.55, 0.2, -0.62] }, () => {
    block([0, 0, 0], [0.72, 0.08, 0.36], {
      color: '#d8b264',
      metal: true,
      gloss: 0.7,
      print: (r, w, h) => r.text('12×', w / 2, h / 2, h * 0.68, [0.12, 0.09, 0.05, 1], { weight: 'bold' }),
    }, 0.02);
  });
}
