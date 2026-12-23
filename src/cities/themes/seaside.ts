/** Two lights for the sea side: the full sun, and the last hour of the day. */
import { ballLamp, folk, puffs, tube } from './bricksDay';
import { dim, hex, paints } from '../mason';
import type { Theme } from '../theme';

const CLOTHS = paints(0xe5402f, 0x1f8fc4, 0xf5b120, 0x21a58c, 0xf26d8f);
export const SUNNY: Theme = {
  id: 'sunny',
  mood: {
    key: { direction: [-0.5, 0.75, 0.35], color: [2.55, 2.25, 1.75], soft: 0.16 },
    shadow: 0.85,
    sky: [0.56, 0.7, 0.86],
    bounce: [0.62, 0.55, 0.42],
    rim: { direction: [0.6, 0.35, -0.7], color: [0.35, 0.42, 0.5] },
    window: { direction: [0.35, 0.5, -0.8], outer: 0.9, inner: 0.97, color: [2, 2.2, 2.4] },
    occlusion: { radius: 1.6, strength: 0.5 },
    haze: { color: [0.66, 0.84, 0.95], density: 0.0011, start: 90, most: 0.5, sun: [0.06, 0.05, 0.02] },
    exposure: 0.86,
    saturation: 1.1,
    vignette: 0.12,
    shine: 0,
    backdrop: { top: [0.03, 0.28, 0.74], middle: [0.28, 0.68, 0.95], bottom: [0.78, 0.93, 0.97], horizon: 0.55 },
  },
  year: 9999,
  night: false,
  road: { coat: [hex(0x646b78), 'felt'], pavement: [hex(0xe9d8b6), 'felt'], line: hex(0xffffff), glow: 0, wet: null, kerbs: [hex(0xe8513c), hex(0xf8f4ea)] },
  nature: {
    sand: hex(0xeed8a8), wet: hex(0xa58a68), foam: hex(0xffffff), shallow: hex(0x35c9c4), sea: hex(0x1593b8), deep: hex(0x0d5f97),
    rock: hex(0xb57a54), stone: hex(0xc9bda6), track: hex(0xc4ab85), wood: hex(0xb09a7c), leaf: hex(0x3f9f3d), pine: hex(0x2c7a45), grass: hex(0x8fa25c), hill: hex(0x6f9f8a),
  },
  walls: paints(0xfbf6ea, 0xfdf9f0, 0xf6e7d0, 0xfff3dc),
  wall: 'matte',
  trim: hex(0xffffff),
  glass: paints(0x2f7f9f, 0x3a8fae, 0x2a6b8c),
  frame: hex(0xffffff),
  rail: hex(0x2f86b0),
  roof: { paints: paints(0xd9694a, 0xc95b40, 0xe07a58), material: 'matte', high: 2, inset: 3 },
  house: { storey: 3.2, ground: 4.2, bay: 3.2, window: [1.4, 2.1], deep: 0.3, added: 0 },
  lit: { share: 0.03, glow: 0.4, paints: paints(0xffe9b0), shops: 0.5 },
  shops: { paints: paints(0x1f8fa8, 0xe0644a, 0x2f9d86, 0xf0a532), awnings: 1, stripes: CLOTHS },
  signs: { paints: paints(0xffffff), glow: 0.2, hanging: false, words: { fr: ['GLACES', 'PLAGE', 'CAFÉ', 'HÔTEL', 'SOLEIL'], en: ['ICES', 'BEACH', 'CAFE', 'HOTEL', 'SUN'] } },
  lamp: ballLamp,
  barrier: tube(hex(0x1f8fc4), hex(0xf8f4ea)),
  person: folk(0.35, 0.45, 1.15),
  crowd: { density: 0.8, paints: paints(0xf2563f, 0x2f9fe0, 0xffc93c, 0x21a58c, 0xffffff, 0xff8fb0) },
  extras: [],
  sky: (m, middle) => puffs(m, middle, hex(0xffffff)),
};

export const SUNSET: Theme = {
  ...SUNNY,
  id: 'sunset',
  mood: {
    ...SUNNY.mood,
    key: { direction: [-0.72, 0.3, -0.62], color: [3.3, 1.65, 0.75], soft: 0.24 },
    sky: [0.5, 0.42, 0.62],
    bounce: [0.56, 0.36, 0.3],
    rim: { direction: [-0.5, 0.3, -0.8], color: [1.1, 0.5, 0.3] },
    window: { direction: [-0.4, 0.3, -0.85], outer: 0.86, inner: 0.98, color: [3, 1.6, 0.8] },
    haze: { color: [0.98, 0.6, 0.42], density: 0.002, start: 60, most: 0.62, sun: [0.16, 0.07, 0.02] },
    exposure: 0.92,
    saturation: 1.16,
    vignette: 0.3,
    backdrop: { top: [0.16, 0.16, 0.42], middle: [0.86, 0.42, 0.4], bottom: [1, 0.72, 0.38], horizon: 0.5, glow: { x: 0.34, y: 0.42, radius: 0.5, color: [0.5, 0.24, 0.06] } },
  },
  lit: { share: 0.5, glow: 0.9, paints: paints(0xffd08a, 0xffbe70), shops: 0.9 },
  nature: { ...SUNNY.nature, shallow: hex(0x5f9fa8), sea: hex(0x3b6f98), deep: hex(0x34447c), hill: hex(0x7a5f86), leaf: dim(hex(0x3f9f3d), 0.85) },
  sky: (m, middle) => puffs(m, middle, hex(0xf0a088)),
};
