/** Midnight, neon, a wet road. */
import { hex, paints } from '../mason';
import { cables, coats, drones, lightRail, mast } from './bricksNight';
import type { Theme } from '../theme';

export const CYBERPUNK: Theme = {
  id: 'cyberpunk',
  mood: {
    key: { direction: [0.45, 0.6, 0.55], color: [0.12, 0.17, 0.42], soft: 0.3 },
    shadow: 0.8,
    sky: [0.05, 0.055, 0.14],
    bounce: [0.11, 0.045, 0.12],
    rim: { direction: [0.1, 0.35, -0.9], color: [0.55, 0.14, 0.6] },
    window: { direction: [0, 0.35, -0.95], outer: 0.8, inner: 0.98, color: [0.5, 0.3, 1.1] },
    occlusion: { radius: 1.6, strength: 0.6 },
    haze: { color: [0.13, 0.05, 0.22], density: 0.0032, start: 25, most: 0.6, sun: [0, 0, 0] },
    exposure: 1.1,
    saturation: 1.2,
    vignette: 0.4,
    shine: 0,
    backdrop: { top: [0.006, 0.006, 0.035], middle: [0.17, 0.035, 0.23], bottom: [0.03, 0.008, 0.05], horizon: 0.52, glow: { x: 0.5, y: 0.42, radius: 0.5, color: [0.14, 0.03, 0.16] } },
  },
  year: 9999,
  night: true,
  road: { coat: [hex(0x1a1c2a), 'ceramic'], pavement: [hex(0x2a2b3c), 'felt'], line: hex(0x22e6ff), glow: 1.1, wet: 0.74 },
  walls: paints(0x4a4a62, 0x55506a, 0x3e4258, 0x5c5670),
  wall: 'stone',
  trim: hex(0x6c6888),
  glass: paints(0x0c1020, 0x11142a, 0x090c18),
  frame: hex(0x24263a),
  rail: hex(0x10111a),
  roof: { paints: paints(0x23263a, 0x2a2c44), material: 'satin', high: 3.4, inset: 1.5 },
  house: { storey: 3.15, ground: 4.7, bay: 2.9, window: [1.25, 2.3], deep: 0.28, added: 10 },
  lit: { share: 0.42, glow: 1.5, paints: paints(0xffb45a, 0x4fd8ff, 0xff5fb0, 0xffd9a0, 0x8a7bff), shops: 1.8 },
  shops: { paints: paints(0x18182a, 0x201830, 0x102030), awnings: 0.2, stripes: paints(0xff2d87, 0x17c9e8) },
  signs: {
    paints: paints(0xff2d87, 0x18e0ff, 0xffb020, 0x9b5cff, 0x2dffa0), glow: 2.2, hanging: true,
    words: { fr: ['NUIT', 'HÔTEL', 'CAFÉ', 'OPÉRA', 'BAR', 'RADIO', 'CINÉMA', 'NÉON'], en: ['NIGHT', 'HOTEL', 'CAFE', 'OPERA', 'BAR', 'RADIO', 'CINEMA', 'NEON'] },
  },
  lamp: mast,
  barrier: lightRail,
  person: coats,
  crowd: { density: 0.9, paints: paints(0x1c1e2c, 0x2a2238, 0x20303c, 0x38243c) },
  extras: [cables, drones],
};
