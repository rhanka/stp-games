/** The light of the sitting room, in the theme games-salon: numbers only. What things are made of is in src/gl3d/stuffs.ts, by the name of the stuff. */
import type { Mood } from '../../gl3d/moods';

/** A wide light: soft shadows, which stay dark under the feet, no coloured edge, and a tall window that shines along what is turned. */
const SOFT: Partial<Mood> = {
  window: { direction: [-0.75, 0.5, -0.3], outer: 0.86, inner: 0.97, color: [6.5, 6, 5.2] },
  occlusion: { radius: 0.32, strength: 1 },
  saturation: 1,
};
/** In the evening. */
export const LAMPLIGHT: Partial<Mood> = {
  ...SOFT,
  key: { direction: [-0.52, 0.74, -0.42], color: [2.2, 1.66, 1.12], soft: 0.26 },
  sky: [0.25, 0.25, 0.29],
  bounce: [0.32, 0.22, 0.15],
  rim: { direction: [0.66, 0.3, -0.68], color: [0.7, 0.8, 1.05] },
};
/** By day. */
export const WINDOW: Partial<Mood> = {
  ...SOFT,
  key: { direction: [-0.56, 0.7, -0.44], color: [2.3, 2.14, 1.88], soft: 0.3 },
  rim: { direction: [0.66, 0.3, -0.68], color: [0.75, 0.75, 0.72] },
};
