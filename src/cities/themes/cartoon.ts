/** Noon, high colours, everything round and large. */
import { ball, ballLamp, flags, folk, trees, tube } from './bricksDay';
import { hex, paints } from '../mason';
import type { Theme } from '../theme';

const BRIGHT = paints(0xd01a12, 0x0f6fd0, 0xf5a80c, 0x23a050);
export const CARTOON: Theme = {
  id: 'cartoon',
  mood: {
    key: { direction: [-0.42, 0.78, 0.5], color: [2.3, 2.05, 1.65], soft: 0.3 },
    shadow: 0.55,
    sky: [0.74, 0.78, 0.92],
    bounce: [0.72, 0.6, 0.56],
    rim: { direction: [0.6, 0.35, -0.7], color: [0.5, 0.5, 0.6] },
    window: { direction: [0.35, 0.5, -0.8], outer: 0.9, inner: 0.95, color: [2.2, 2.4, 2.6] },
    occlusion: { radius: 1.6, strength: 0.5 },
    haze: { color: [0.62, 0.84, 0.98], density: 0.0013, start: 90, most: 0.45, sun: [0, 0, 0] },
    exposure: 0.86,
    saturation: 1.28,
    vignette: 0.08,
    shine: 0,
    backdrop: { top: [0.02, 0.26, 0.78], middle: [0.2, 0.66, 0.98], bottom: [0.75, 0.93, 0.96], horizon: 0.6 },
  },
  year: 9999,
  night: false,
  road: { coat: [hex(0x5b6480), 'matte'], pavement: [hex(0xf0d9a8), 'matte'], line: hex(0xffffff), glow: 0, wet: null, kerbs: [hex(0xd8231b), hex(0xf4f4f4)] },
  walls: paints(0xffb84d, 0xff8a66, 0xffe9b0, 0x6fd3ba, 0xf78fb0, 0x7db8f2, 0xffd45e),
  wall: 'matte',
  trim: hex(0xfffaf0),
  glass: paints(0x2f6f9f, 0x3a86b8, 0x2a5f8c),
  frame: hex(0xffffff),
  rail: hex(0x34406a),
  roof: { paints: paints(0x2f7fb5, 0xe2573f, 0x6a5ac0, 0x1f9a8a), material: 'satin', high: 6, inset: 2.2 },
  house: { storey: 5.2, ground: 6, bay: 4.6, window: [2.3, 3.3], deep: 0.5, added: 0 },
  lit: { share: 0.12, glow: 0.5, paints: paints(0xffe37a), shops: 0.6 },
  shops: { paints: paints(0xd8433c, 0x2a8f7c, 0x3a64c0, 0xe58a1f, 0x8a4fb8), awnings: 1, stripes: paints(0xe5483f, 0x2f9fd0, 0xf5a623, 0x3fb27f) },
  signs: { paints: paints(0xffffff), glow: 0.2, hanging: false, words: { fr: ['CAFÉ', 'PAIN', 'GLACES', 'MIEL', 'LIVRES'], en: ['CAFE', 'BREAD', 'ICES', 'HONEY', 'BOOKS'] } },
  lamp: ballLamp,
  barrier: tube(hex(0xd8231b), hex(0xf4f4f4)),
  person: folk(0.2, 0.1, 1.6),
  crowd: { density: 0.9, paints: paints(0xf2563f, 0x2f9fe0, 0xffc93c, 0x3fba7f, 0xa663cc, 0xff8fb0) },
  extras: [flags(BRIGHT, true), trees(paints(0x2fae45, 0x58c23a, 0x1f9a5e), 18)],
  sky(m, [x, , z]) {
    m.use('matte', 0.25);
    for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) {
      const angle = (i / 9) * Math.PI * 2 + 0.1 + k * 0.045;
      ball(m, hex(0xffffff), [x + Math.sin(angle) * 900, 175 + (i % 3) * 45 + Math.sin(k * 2) * 6, z - Math.cos(angle) * 900], 26 + 14 * Math.sin(((k + 0.5) / 4) * Math.PI), 7, 0.7);
    }
    // Balloons over the opera, the avenue and the gardens.
    for (const [bx, y, bz, i] of [[-26, 62, -330, 0], [34, 78, -400, 1], [-330, 70, 60, 2], [-250, 66, 520, 3], [60, 70, 330, 0]]) {
      m.use('satin');
      m.turn((_, side) => BRIGHT[side % 4 < 2 ? i : (i + 2) % 4], [bx, y, bz], [[0, -9], [2.5, -7.6], [7, -1.5], [7.6, 2], [5.4, 6], [0, 8]], 16);
      m.use('straw');
      m.box(hex(0xb5793c), [bx, y - 11.5, bz], [2, 1.6, 2], 0, 'lrufb');
    }
  },
};
