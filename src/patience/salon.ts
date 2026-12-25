/** The colours, the stuffs and the lights of a card table for grown-ups, by their names in the theme games-salon. The colours of the figures are an illustration: they stay in realFaces.ts. */
import { hex, mix } from '../gl/color';
import type { Vec3 } from '../gl3d/types';

type Light = Readonly<Record<'key' | 'sky' | 'bounce', Vec3>> & { readonly around: number };
const felt = hex(0x1f4937);
const paper = hex(0xf6efdf);

export const SALON = {
  /** Green baize, the same as under the chess set. `line`: what is sewn in it, at 3:1 from it at least in every light. `edge`: varnished wood. `slate`: a slab, where a card is kept aside. */
  table: { felt, line: mix(felt, paper, 0.6), edge: hex(0x4a2413), night: hex(0x050a08), slate: hex(0x3f4851) },
  /** `shaded`: of a card that lies under another one, where it cannot be taken. */
  card: { paper, thread: mix(paper, hex(0xb9a988), 0.26), worn: mix(paper, hex(0x7d6238), 0.72), side: hex(0xe3d8c0), shaded: mix(paper, hex(0x050a08), 0.34) },
  /** One navy blue: the back, the box and the clothes. */
  back: hex(0x1d3a63),
  /** Around the cards that are meant: a line of brass. */
  mark: hex(0xd8a84a),
  /** A lamp makes a red lighter than a screen does: the cards in 3D are printed with a darker one. */
  ink: { black: hex(0x14110f), red: hex(0x9d0f16), red3d: hex(0x7c0a10) },
} as const;

/** `around`: what the lamp leaves far from it. In the evening it is lower and warmer, and the room darker. */
export const LIGHTS: Readonly<Record<'day' | 'evening', Light>> = {
  day: { key: [2.05, 1.82, 1.46], sky: [0.17, 0.18, 0.21], bounce: [0.2, 0.17, 0.12], around: 0.08 },
  evening: { key: [1.72, 1.34, 0.9], sky: [0.12, 0.12, 0.17], bounce: [0.17, 0.12, 0.07], around: 0.18 },
};
