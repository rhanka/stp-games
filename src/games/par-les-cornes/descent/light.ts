/** The light of this run: an evening sun from the side, violet shade. Linear light, as in src/gl3d/moods.ts. */
import type { SceneLook, Vec3 } from '../../../gl3d/types';

/** Where the light of the day comes from. */
export const SUN: Vec3 = (([x, y, z]) => { const d = Math.hypot(x, y, z); return [x / d, y / d, z / d] as const; })([.74, .46, .2]);

export const look: SceneLook = {
  whole: true,
  mood: {
    key: { direction: SUN, color: [1.95, 1.34, .84], soft: .1 },
    shadow: .94,
    sky: [.50, .50, .86], bounce: [.52, .40, .56],
    rim: { direction: [-.52, .34, -.78], color: [1.5, .78, .62] },
    window: { direction: [.5, .6, .4], outer: .9, inner: .99, color: [2.2, 1.5, 1.1] },
    occlusion: { radius: .55, strength: .3 },
    haze: { color: [.66, .40, .58], density: .0019, start: 46, most: .82, sun: [.62, .30, .06] },
    exposure: 1.02, saturation: 1.16, vignette: .14, shine: 0,
    backdrop: { top: [.035, .05, .30], middle: [.72, .30, .46], bottom: [1.0, .55, .34], horizon: .36 },
  },
};
