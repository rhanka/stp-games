/** The light of the grids that are played outside: the end of the afternoon, and the moon. */
import { GOLDEN, type Mood } from '../gl3d/moods';

export const DAYLIGHT: Mood = { ...GOLDEN, haze: undefined, key: { ...GOLDEN.key, direction: [-0.62, 0.7, 0.34], color: [2.3, 1.85, 1.25] }, sky: [0.42, 0.48, 0.66], saturation: 0.98 };
export const NIGHT: Mood = {
  ...GOLDEN, haze: undefined, key: { direction: [-0.55, 0.76, 0.3], color: [0.95, 1.1, 1.75], soft: 0.12 }, sky: [0.3, 0.33, 0.56], bounce: [0.14, 0.13, 0.2],
  window: { direction: [-0.5, 0.78, -0.3], outer: 0.94, inner: 0.99, color: [0.8, 0.95, 1.5] },
  backdrop: { top: [0.02, 0.03, 0.09], middle: [0.07, 0.09, 0.21], bottom: [0.15, 0.13, 0.26], horizon: 0.28, glow: { x: 0.8, y: 0.1, radius: 0.09, color: [0.8, 0.85, 1] } },
};
