/** Paris around 1900, on a clear morning: inspired by the time, not a record of it. */
import { pavement, promenade } from './bricks1900';
import { lantern, rails } from './bricksTown';
import { hex, paints } from '../mason';
import type { Theme } from '../theme';

const TRICOLOUR = paints(0x23408e, 0xf2efe6, 0xc8302c);
export const BELLE_EPOQUE: Theme = {
  id: '1900',
  mood: {
    key: { direction: [0.62, 0.6, 0.5], color: [2.45, 2.2, 1.85], soft: 0.16 },
    shadow: 0.94,
    sky: [0.5, 0.56, 0.66],
    bounce: [0.46, 0.4, 0.32],
    rim: { direction: [-0.6, 0.35, -0.7], color: [0.3, 0.32, 0.36] },
    window: { direction: [-0.35, 0.4, -0.85], outer: 0.86, inner: 0.98, color: [1.8, 1.8, 1.8] },
    occlusion: { radius: 1.6, strength: 0.65 },
    haze: { color: [0.8, 0.84, 0.88], density: 0.002, start: 60, most: 0.6, sun: [0.1, 0.08, 0.04] },
    exposure: 0.88,
    saturation: 1.08,
    vignette: 0.2,
    shine: 0,
    backdrop: { top: [0.2, 0.4, 0.66], middle: [0.62, 0.77, 0.88], bottom: [0.9, 0.88, 0.8], horizon: 0.52 },
  },
  year: 1900,
  night: false,
  road: { coat: [hex(0xaaa599), 'matte'], pavement: [hex(0xc4bdae), 'felt'], line: null, glow: 0, wet: null, setts: true },
  walls: paints(0xdccfb4, 0xd0c1a2, 0xe4d8c0, 0xc9b99a),
  wall: 'matte',
  trim: hex(0xe9dabb),
  glass: paints(0x3a3a38, 0x46433c, 0x2e2f30),
  frame: hex(0xd8cbb0),
  rail: hex(0x22201e),
  roof: { paints: paints(0x6e7276, 0x62676d, 0x787a7a), material: 'satin', high: 3.4, inset: 1.5 },
  house: { storey: 3.15, ground: 4.7, bay: 2.9, window: [1.25, 2.3], deep: 0.28, added: 0 },
  lit: { share: 0.03, glow: 0.4, paints: paints(0xffdf9e), shops: 0.4 },
  shops: { paints: paints(0x3c2a1c, 0x5a2a1e, 0x24382c, 0x4a3820, 0x2a2a30), awnings: 0.85, stripes: paints(0xb5472f, 0xc8b078, 0x5b7a5a, 0xc99a3f) },
  signs: { paints: paints(0xf0d490), glow: 0.15, hanging: false, words: { fr: ['BOULANGERIE', 'MODES', 'CHAPEAUX', 'CAFÉ', 'FLEURS', 'GANTS'], en: ['BAKERY', 'FASHION', 'HATS', 'CAFE', 'FLOWERS', 'GLOVES'] } },
  lamp: lantern(1, hex(0x23302a), 0.3),
  barrier: rails(hex(0x8a6238), TRICOLOUR),
  person: promenade,
  crowd: { density: 1, paints: paints(0x4a4038, 0x6b7f94, 0xe9dcc2, 0x9a4a3c, 0x3f5468, 0xc7a870, 0x7c8a68, 0xb98a8a) },
  extras: [pavement],
  clouds: { paint: [1, 1, 1], strength: 0.08 },
};
