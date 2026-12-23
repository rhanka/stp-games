/** Paris around 1900, at the end of a day: inspired by the time, not a record of it. */
import { cabs, flags, folk, kiosks, lantern, rails } from './bricksDay';
import { hex, paints } from '../mason';
import type { Theme } from '../theme';

const TRICOLOUR = paints(0x23408e, 0xf2efe6, 0xc8302c);
export const BELLE_EPOQUE: Theme = {
  id: '1900',
  mood: {
    key: { direction: [0.66, 0.44, 0.5], color: [3.1, 2.1, 1.15], soft: 0.22 },
    shadow: 0.9,
    sky: [0.56, 0.52, 0.5],
    bounce: [0.5, 0.38, 0.26],
    rim: { direction: [-0.6, 0.35, -0.7], color: [0.4, 0.3, 0.22] },
    window: { direction: [-0.35, 0.4, -0.85], outer: 0.86, inner: 0.98, color: [2.2, 1.6, 0.9] },
    occlusion: { radius: 1.6, strength: 0.65 },
    haze: { color: [0.86, 0.68, 0.46], density: 0.0042, start: 30, most: 0.7, sun: [0.1, 0.06, 0.02] },
    exposure: 0.94,
    saturation: 0.98,
    vignette: 0.38,
    shine: 0,
    backdrop: { top: [0.42, 0.42, 0.42], middle: [0.86, 0.7, 0.48], bottom: [0.95, 0.78, 0.52], horizon: 0.5, glow: { x: 0.72, y: 0.2, radius: 0.5, color: [0.22, 0.14, 0.05] } },
  },
  year: 1900,
  night: false,
  road: { coat: [hex(0x9a876f), 'matte'], pavement: [hex(0xb09f84), 'felt'], line: null, glow: 0, wet: null, setts: true },
  walls: paints(0xd9c5a0, 0xcdb88f, 0xe0cfae, 0xc4b08a),
  wall: 'matte',
  trim: hex(0xe9dabb),
  glass: paints(0x3a3a38, 0x46433c, 0x2e2f30),
  frame: hex(0xd8cbb0),
  rail: hex(0x22201e),
  roof: { paints: paints(0x6e7276, 0x62676d, 0x787a7a), material: 'satin', high: 3.4, inset: 1.5 },
  house: { storey: 3.15, ground: 4.7, bay: 2.9, window: [1.25, 2.3], deep: 0.28, added: 0 },
  lit: { share: 0.1, glow: 0.7, paints: paints(0xffc873), shops: 0.75 },
  shops: { paints: paints(0x3c2a1c, 0x5a2a1e, 0x24382c, 0x4a3820, 0x2a2a30), awnings: 0.85, stripes: paints(0xb5472f, 0xc8b078, 0x5b7a5a, 0xc99a3f) },
  signs: { paints: paints(0xf0d490), glow: 0.15, hanging: false, words: { fr: ['CAFÉ', 'CHOCOLAT', 'GANTS', 'FLEURS', 'BRONZES', 'HÔTEL'], en: ['CAFE', 'CHOCOLATE', 'GLOVES', 'FLOWERS', 'BRONZES', 'HOTEL'] } },
  lamp: lantern(1, hex(0x23302a), 1.2),
  barrier: rails(hex(0x8a6238), TRICOLOUR),
  person: folk(0.45, 0.8, 1),
  crowd: { density: 1, paints: paints(0x2a2724, 0x4a3a30, 0xe2d5bd, 0x6a2f2a, 0x3a4650, 0xb79a72, 0x59523f, 0x8a6a6a) },
  extras: [flags(TRICOLOUR), kiosks(hex(0x1f4034)), cabs],
  clouds: { paint: [1, 0.86, 0.64], strength: 0.07 },
};
