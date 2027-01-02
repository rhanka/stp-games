/**
 * The hour of each table, in the fields of `Mood` (src/gl3d/moods.ts): linear light, directions towards the light, heights of the backdrop as
 * shares of the canvas. The first two were read on the pictures. The eight others are proposals: judge them on a picture before the scenery.
 * `lamps`: two at most, no shadow. `trail`: colour of the wake of the ball.
 */
const occlusion = { radius: 0.55, strength: 0.85 };
const mood = (more) => ({ shadow: 1, occlusion, shine: 0, ...more });

export const LIGHTS = {
  'treasure-island': { // the sun is low on the left, behind the sails
    mood: mood({
      key: { direction: [-0.6, 0.58, -0.55], color: [2.5, 1.62, 0.86], soft: 0.1 }, sky: [0.36, 0.41, 0.66], bounce: [0.34, 0.25, 0.16],
      rim: { direction: [0.6, 0.42, -0.68], color: [0.55, 0.42, 0.62] }, window: { direction: [-0.42, 0.6, -0.68], outer: 0.9, inner: 0.99, color: [2.6, 1.7, 0.95] },
      exposure: 1.02, saturation: 1.08, vignette: 0.26,
      backdrop: { top: [0.028, 0.069, 0.296], middle: [0.694, 0.191, 0.323], bottom: [1, 0.693, 0.352], horizon: 0.2, glow: { x: 0.12, y: 0.24, radius: 0.12, color: [1.7, 0.95, 0.35] } },
    }),
    lamps: [{ at: [1.72, 0.7, 6.1], color: [1.5, 0.85, 0.28], reach: 0.75 }], trail: 'ff8a2a',
  },
  'twenty-thousand-leagues': { // under water: light from the surface, and the salon of the submarine
    mood: mood({
      key: { direction: [-0.34, 0.86, -0.3], color: [0.98, 1.3, 1.32], soft: 0.16 }, sky: [0.15, 0.32, 0.46], bounce: [0.1, 0.14, 0.17],
      rim: { direction: [0.1, 0.35, -0.93], color: [0.75, 1, 1.05] }, window: { direction: [-0.2, 0.75, -0.6], outer: 0.84, inner: 0.985, color: [1.7, 2.3, 2.2] },
      haze: { color: [0.012, 0.085, 0.15], density: 0.055, start: 27, most: 0.92, sun: [0, 0, 0] }, exposure: 1.08, saturation: 1.24, vignette: 0.32,
      backdrop: { top: [0.06, 0.3, 0.36], middle: [0.02, 0.14, 0.22], bottom: [0.008, 0.05, 0.09], horizon: 0.2 },
    }),
    lamps: [{ at: [-0.4, 2, 1.4], color: [2.6, 1.35, 0.45], reach: 1.7 }, { at: [-2.9, 0.9, 6.7], color: [1.2, 0.95, 1.05], reach: 0.7 }], trail: '66d9e8',
    /** The first step, before the dive: a lagoon. */
    before: mood({
      key: { direction: [-0.34, 0.86, -0.3], color: [1.9, 2.05, 1.8], soft: 0.14 }, sky: [0.3, 0.5, 0.56], bounce: [0.22, 0.28, 0.24],
      rim: { direction: [0.1, 0.35, -0.93], color: [0.9, 1.1, 1.05] }, window: { direction: [-0.2, 0.75, -0.6], outer: 0.84, inner: 0.985, color: [2.4, 2.8, 2.6] },
      haze: { color: [0.16, 0.42, 0.46], density: 0.022, start: 29, most: 0.7, sun: [0, 0, 0] }, exposure: 0.98, saturation: 1.12, vignette: 0.18,
      backdrop: { top: [0.58, 0.87, 0.79], middle: [0.05, 0.46, 0.53], bottom: [0.014, 0.17, 0.26], horizon: 0.2 },
    }),
  },
  'eighty-days': { // a clear morning of departure
    mood: mood({
      key: { direction: [0.5, 0.72, -0.48], color: [2.55, 2.3, 1.9], soft: 0.12 }, sky: [0.46, 0.56, 0.72], bounce: [0.4, 0.33, 0.24],
      rim: { direction: [-0.6, 0.42, -0.68], color: [0.42, 0.5, 0.62] }, window: { direction: [-0.3, 0.65, -0.7], outer: 0.93, inner: 0.985, color: [2.4, 2.5, 2.6] },
      exposure: 0.94, saturation: 1.1, vignette: 0.16,
      backdrop: { top: [0.16, 0.36, 0.66], middle: [0.62, 0.76, 0.86], bottom: [0.98, 0.9, 0.74], horizon: 0.24 },
    }),
    lamps: [], trail: 'ffb347',
  },
  odyssey: { // noon on white stone, before a blue sea
    mood: mood({
      key: { direction: [0.32, 0.86, -0.4], color: [2.9, 2.7, 2.35], soft: 0.1 }, sky: [0.42, 0.6, 0.86], bounce: [0.5, 0.44, 0.34],
      rim: { direction: [-0.55, 0.45, -0.7], color: [0.5, 0.6, 0.75] }, window: { direction: [0.2, 0.72, -0.66], outer: 0.93, inner: 0.985, color: [2.8, 2.9, 3] },
      exposure: 0.9, saturation: 1.12, vignette: 0.14,
      backdrop: { top: [0.03, 0.2, 0.62], middle: [0.2, 0.52, 0.9], bottom: [0.75, 0.9, 1], horizon: 0.26 },
    }),
    lamps: [{ at: [0.05, 0.7, 4.9], color: [1.8, 0.8, 0.25], reach: 0.8 }], trail: '9fdcff',
  },
  'arabian-nights': { // a night of lamps under the moon
    mood: mood({
      key: { direction: [0.5, 0.7, -0.5], color: [0.62, 0.8, 1.5], soft: 0.16 }, sky: [0.16, 0.18, 0.4], bounce: [0.26, 0.16, 0.1],
      rim: { direction: [-0.6, 0.4, -0.68], color: [1.1, 0.62, 0.28] }, window: { direction: [0.3, 0.7, -0.65], outer: 0.95, inner: 0.99, color: [1.2, 1.5, 2.4] },
      exposure: 1.16, saturation: 1.16, vignette: 0.36,
      backdrop: { top: [0.012, 0.014, 0.07], middle: [0.05, 0.035, 0.16], bottom: [0.24, 0.1, 0.18], horizon: 0.27, glow: { x: 0.74, y: 0.12, radius: 0.07, color: [1.1, 1, 0.8] } },
    }),
    lamps: [{ at: [1.2, 2.4, 0.6], color: [1.6, 0.8, 0.24], reach: 1.8 }, { at: [-1.35, 0.8, 4.4], color: [1.9, 1.1, 0.3], reach: 1 }], trail: 'ffc766',
  },
  tales: { // a reading lamp over the open book
    mood: mood({
      key: { direction: [-0.4, 0.8, -0.42], color: [2.5, 2.05, 1.5], soft: 0.18 }, pool: { full: 7, end: 19, rest: 0.3 }, sky: [0.3, 0.3, 0.34], bounce: [0.42, 0.34, 0.26],
      rim: { direction: [0.6, 0.4, -0.68], color: [0.5, 0.42, 0.4] }, window: { direction: [-0.3, 0.7, -0.66], outer: 0.95, inner: 0.99, color: [1.6, 1.5, 1.3] },
      exposure: 0.98, saturation: 1.06, vignette: 0.34,
      backdrop: { top: [0.05, 0.03, 0.025], middle: [0.12, 0.07, 0.045], bottom: [0.07, 0.04, 0.03], horizon: 0.3 },
    }),
    lamps: [], trail: 'ffd27a',
  },
  'norse-myths': { // a winter night under the northern lights
    mood: mood({
      key: { direction: [-0.3, 0.8, -0.5], color: [0.9, 1.25, 1.5], soft: 0.15 }, sky: [0.16, 0.3, 0.36], bounce: [0.22, 0.26, 0.34],
      rim: { direction: [0.5, 0.4, -0.76], color: [0.4, 1.3, 0.9] }, window: { direction: [0, 0.6, -0.8], outer: 0.8, inner: 0.98, color: [0.5, 2, 1.3] },
      exposure: 1.1, saturation: 1.15, vignette: 0.3,
      backdrop: { top: [0.008, 0.02, 0.06], middle: [0.04, 0.32, 0.26], bottom: [0.16, 0.12, 0.3], horizon: 0.2 },
    }),
    lamps: [{ at: [-4.2, 0.8, 12.2], color: [2, 1, 0.35], reach: 1.1 }, { at: [0.35, 0.5, 5.2], color: [0.3, 0.9, 1.6], reach: 0.9 }], trail: '7fe0ff',
  },
  'earth-to-moon': { // the night of the launch, a great moon behind the gun
    mood: mood({
      key: { direction: [0, 0.72, -0.69], color: [1.1, 1.2, 1.5], soft: 0.12 }, sky: [0.14, 0.18, 0.32], bounce: [0.24, 0.17, 0.12],
      rim: { direction: [0, 0.35, -0.94], color: [1, 1.1, 1.4] }, window: { direction: [0.1, 0.7, -0.7], outer: 0.94, inner: 0.99, color: [1.6, 1.8, 2.4] },
      exposure: 1.12, saturation: 1.1, vignette: 0.34,
      backdrop: { top: [0.004, 0.008, 0.03], middle: [0.02, 0.035, 0.09], bottom: [0.1, 0.08, 0.12], horizon: 0.28 },
    }),
    lamps: [{ at: [-2.1, 0.6, 7], color: [2.4, 1, 0.28], reach: 1 }, { at: [1.3, 0.6, 7], color: [2.4, 1, 0.28], reach: 1 }], trail: 'ffa24a',
  },
  alice: { // a golden afternoon in a garden
    mood: mood({
      key: { direction: [-0.5, 0.72, -0.48], color: [2.6, 2.2, 1.4], soft: 0.14 }, sky: [0.42, 0.56, 0.62], bounce: [0.3, 0.4, 0.2],
      rim: { direction: [0.6, 0.42, -0.68], color: [0.6, 0.6, 0.4] }, window: { direction: [-0.4, 0.66, -0.64], outer: 0.92, inner: 0.985, color: [2.6, 2.5, 2] },
      exposure: 0.95, saturation: 1.12, vignette: 0.16,
      backdrop: { top: [0.2, 0.46, 0.68], middle: [0.62, 0.78, 0.7], bottom: [0.86, 0.86, 0.5], horizon: 0.24 },
    }),
    lamps: [], trail: 'ff8fb0',
  },
  'jungle-book': { // the end of the day, after the rain
    mood: mood({
      key: { direction: [0.55, 0.62, -0.56], color: [2.4, 1.75, 0.85], soft: 0.13 }, sky: [0.24, 0.42, 0.36], bounce: [0.16, 0.24, 0.1],
      rim: { direction: [-0.6, 0.4, -0.7], color: [0.5, 0.7, 0.35] }, window: { direction: [0.4, 0.64, -0.66], outer: 0.9, inner: 0.985, color: [2.2, 2.1, 1.3] },
      haze: { color: [0.42, 0.5, 0.26], density: 0.03, start: 30, most: 0.6, sun: [0.4, 0.3, 0.08] }, exposure: 1.02, saturation: 1.14, vignette: 0.28,
      backdrop: { top: [0.05, 0.16, 0.12], middle: [0.28, 0.42, 0.2], bottom: [0.85, 0.66, 0.28], horizon: 0.24 },
    }),
    lamps: [{ at: [-4.3, 0.8, 12.2], color: [2.4, 0.9, 0.2], reach: 1.1 }], trail: 'ff9a3a',
  },
  'hansel-and-gretel': { // deep pine woods at dusk, warm lantern light from the gingerbread house
    mood: mood({
      key: { direction: [-0.46, 0.72, -0.52], color: [2.05, 1.72, 1.32], soft: 0.13 }, sky: [0.26, 0.42, 0.46], bounce: [0.16, 0.22, 0.18],
      rim: { direction: [0.6, 0.42, -0.68], color: [0.68, 0.86, 1.02] }, window: { direction: [-0.35, 0.68, -0.64], outer: 0.9, inner: 0.985, color: [2.2, 1.9, 1.4] },
      exposure: 1.02, saturation: 1.12, vignette: 0.26,
      backdrop: { top: [0.04, 0.11, 0.13], middle: [0.11, 0.25, 0.24], bottom: [0.46, 0.34, 0.2], horizon: 0.24 },
    }),
    lamps: [{ at: [-1.95, 0.85, 8.2], color: [2.2, 1.25, 0.42], reach: 1.4 }], trail: 'f6cd7a',
  },
  'sleeping-beauty': { // blue century of sleep shifting to rose-lit dawn and golden morning
    mood: mood({
      key: { direction: [-0.46, 0.72, -0.52], color: [1.88, 1.88, 2.02], soft: 0.14 }, sky: [0.28, 0.4, 0.56], bounce: [0.18, 0.24, 0.28],
      rim: { direction: [0.6, 0.42, -0.68], color: [0.82, 0.7, 0.94] }, window: { direction: [-0.32, 0.68, -0.66], outer: 0.9, inner: 0.985, color: [2.0, 2.0, 2.2] },
      exposure: 1.02, saturation: 1.12, vignette: 0.24,
      backdrop: { top: [0.04, 0.08, 0.16], middle: [0.14, 0.22, 0.34], bottom: [0.56, 0.36, 0.34], horizon: 0.24 },
    }),
    lamps: [{ at: [0, 2.1, -1.5], color: [2.2, 1.35, 0.52], reach: 1.8 }], trail: 'f3c689',
  },
  theseus: { // a clear morning on the sea, then a dusk in the maze, a dawn on the way out and the day of the departure
    mood: mood({
      key: { direction: [-0.5, 0.74, -0.34], color: [2.3, 2.06, 1.66], soft: 0.14 }, sky: [0.42, 0.5, 0.56], bounce: [0.34, 0.26, 0.16],
      rim: { direction: [0.6, 0.42, -0.68], color: [0.9, 0.78, 0.56] }, window: { direction: [-0.32, 0.68, -0.66], outer: 0.9, inner: 0.985, color: [2.4, 2.2, 1.8] },
      exposure: 0.96, saturation: 1.12, vignette: 0.16,
      backdrop: { top: [0.03, 0.21, 0.43], middle: [0.24, 0.5, 0.6], bottom: [0.9, 0.69, 0.38], horizon: 0.24 },
    }),
    lamps: [{ at: [-2.15, 2.9, -2.6], color: [0.5, 0.3, 0.12], reach: 2.2 }], trail: 'f4ce84',
  },
  momotaro: {
    mood: mood({
      key: { direction: [-0.48, 0.82, -0.42], color: [2.08, 1.87, 1.57], soft: 0.1 }, sky: [0.48, 0.57, 0.61], bounce: [0.312, 0.2805, 0.2355],
      rim: { direction: [0.48, 0.4, -0.8], color: [0.96, 1.14, 1.22] }, window: { direction: [0.2, 0.75, -0.6], outer: 0.86, inner: 0.985, color: [2.08, 1.87, 1.57] },
      shadow: 0.92, occlusion: { radius: 0.5, strength: 0.85 }, exposure: 0.94, saturation: 1.12, vignette: 0.14, shine: 0.1,
      backdrop: { top: [0.2358, 0.4384, 0.4870], middle: [0.5849, 0.7423, 0.6449], bottom: [0.9603, 0.6843, 0.4290], horizon: 0.24, glow: { x: 0.25, y: 0.24, radius: 0.3, color: [1, 0.78, 0.52] } },
    }),
    lamps: [{ at: [-2.9, 1.7, -0.6], color: [0.42, 0.29, 0.21], reach: 2.2 }, { at: [2.45, 2.21, -0.58], color: [0.58, 0.91, 1.28], reach: 2 }], trail: 'f6c37c',
  },
  'jack-et-le-haricot': {
    mood: mood({
      key: { direction: [-0.51, 0.75, 0.45], color: [2.13, 1.9, 1.59], soft: 0.1 }, sky: [0.47, 0.58, 0.65], bounce: [0.3195, 0.285, 0.2385],
      rim: { direction: [0.51, 0.4, -0.8], color: [0.94, 1.16, 1.3] }, window: { direction: [0.2, 0.75, -0.6], outer: 0.86, inner: 0.985, color: [2.13, 1.9, 1.59] },
      shadow: 0.92, occlusion: { radius: 0.5, strength: 0.85 }, exposure: 1.04, saturation: 1.12, vignette: 0.15, shine: 0.1,
      backdrop: { top: [0.1005, 0.2358, 0.3920], middle: [0.4919, 0.6958, 0.6617], bottom: [0.9669, 0.8206, 0.5584], horizon: 0.24, glow: { x: 0.23, y: 0.53, radius: 0.3, color: [1, 0.8, 0.54] } },
    }),
    lamps: [{ at: [-4.12, 0.18, -1.75], color: [0.38, 0.26, 0.19], reach: 1.75 }], trail: 'ddbf5f',
  },
  'magicien-d-oz': {
    mood: mood({
      key: { direction: [-0.53, 0.74, 0.43], color: [2.05, 1.87, 1.62], soft: 0.1 }, sky: [0.42, 0.56, 0.66], bounce: [0.3075, 0.2805, 0.243],
      rim: { direction: [0.53, 0.4, -0.8], color: [0.84, 1.12, 1.32] }, window: { direction: [0.2, 0.75, -0.6], outer: 0.86, inner: 0.985, color: [2.05, 1.87, 1.62] },
      shadow: 0.92, occlusion: { radius: 0.5, strength: 0.85 }, exposure: 1.06, saturation: 1.12, vignette: 0.15, shine: 0.1,
      backdrop: { top: [0.1453, 0.3017, 0.4528], middle: [0.4384, 0.6560, 0.6673], bottom: [0.9213, 0.7962, 0.5795], horizon: 0.24, glow: { x: 0.23, y: 0.53, radius: 0.3, color: [1, 0.83, 0.58] } },
    }),
    lamps: [{ at: [-4.22, 0.43, -2.08], color: [0.23, 0.16, 0.11], reach: 1.8 }], trail: 'f2d36b',
  },
};
