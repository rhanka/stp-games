/** The last sun on the snow: orange light, violet shade, and the first lamps. */
import { hex, paints } from '../mason';
import type { Theme } from '../theme';
import { puffs } from './bricksDay';
import { lantern, rails } from './bricksTown';
import { SUNNY } from './seaside';

export const ALPENGLOW: Theme = {
  ...SUNNY,
  id: 'alpenglow',
  mood: {
    ...SUNNY.mood,
    // Low, before who climbs, and behind who comes down.
    key: { direction: [-0.52, 0.34, -0.78], color: [3.5, 1.75, 0.82], soft: 0.2 },
    sky: [0.5, 0.46, 0.8],
    bounce: [0.6, 0.4, 0.46],
    rim: { direction: [-0.5, 0.3, -0.8], color: [1.2, 0.55, 0.3] },
    window: { direction: [-0.4, 0.3, -0.85], outer: 0.86, inner: 0.98, color: [3, 1.6, 0.8] },
    haze: { color: [0.94, 0.56, 0.5], density: 0.0008, start: 120, most: 0.46, sun: [0.2, 0.09, 0.02] },
    exposure: 0.88,
    saturation: 1.2,
    vignette: 0.26,
    backdrop: { top: [0.13, 0.14, 0.42], middle: [0.72, 0.34, 0.5], bottom: [1, 0.66, 0.34], horizon: 0.5, glow: { x: 0.36, y: 0.44, radius: 0.55, color: [0.55, 0.26, 0.06] } },
  },
  road: { coat: [hex(0x6a6078), 'matte'], pavement: [hex(0xf4e6ec), 'matte'], line: hex(0xffd35a), glow: 0, wet: null, kerbs: [hex(0xe0413a), hex(0xfaf2ec)] },
  nature: { snow: hex(0xf7ecf2), rock: hex(0x73607e), grass: hex(0xb08a4a), moss: hex(0x7f8a4c), stone: hex(0x9a8a92), fir: hex(0x2f5a50), wood: hex(0x8a5534), water: hex(0xe89a70), dark: hex(0x2b2438) },
  lamp: lantern(1, hex(0x3a3348), 1.6),
  barrier: rails(hex(0x9a5f38), paints(0xe0413a, 0xffc93c, 0xfaf2ec)),
  crowd: { density: 0.75, paints: paints(0xe0413a, 0x2f7fd0, 0xffc93c, 0x23a08a, 0xfaf2ec, 0xb04a9a) },
  // Long clouds lit from under.
  sky: (m, middle) => puffs(m, middle, hex(0xffae94)),
};
