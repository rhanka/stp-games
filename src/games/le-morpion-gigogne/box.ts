/** The box: a carved obsidian-slate court with brass lines, an ivory ring and an obsidian cross. */
import type { BoxKit } from '../../core/box';

const [OBSIDIAN, BRASS, IVORY] = ['#1a1f26', '#d4ab55', '#f0ede4'];

export function drawBox({ room, block, turned, group }: BoxKit) {
  room({ ground: '#4c5766', far: '#252c36', eye: [0.25, 2.35, 4.9], at: [0, 0.28, 0] });
  group({ turn: [0, 18, 0] }, () => {
    block([0, 0.14, 0], [2.4, 0.28, 2.4], OBSIDIAN, 0.05);
    for (const offset of [-0.42, 0.42]) {
      block([offset, 0.29, 0], [0.07, 0.03, 2.32], BRASS);
      block([0, 0.29, offset], [2.32, 0.03, 0.07], BRASS);
    }
    // Highlighted centre frame with an ivory ring and a raised obsidian cross beside it.
    for (const end of [-0.42, 0.42]) {
      block([0, 0.31, end], [0.84, 0.05, 0.08], { color: BRASS, metal: true });
      block([end, 0.31, 0], [0.08, 0.05, 0.84], { color: BRASS, metal: true });
    }
    turned([0, 0.3, 0], [[0.14, 0], [0.28, 0], [0.3, 0.04], [0.3, 0.12], [0.26, 0.15], [0.16, 0.15], [0.14, 0.12]], { color: IVORY, gloss: 0.35 });
    for (const turn of [45, -45]) {
      group({ at: [-0.82, 0.36, 0.82], turn: [0, turn, 0] }, () => block([0, 0, 0], [0.58, 0.14, 0.16], { color: OBSIDIAN, gloss: 0.5 }, 0.02));
    }
    turned([0.82, 0.3, -0.82], [[0.14, 0], [0.27, 0], [0.28, 0.1], [0.16, 0.12], [0.14, 0.08]], { color: IVORY, gloss: 0.35 });
  });
}
