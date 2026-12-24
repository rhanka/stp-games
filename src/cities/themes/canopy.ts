/** Under great trees: green shade, gold where the sun comes through, warm mist. */
import { hex, paints } from '../mason';
import type { Theme } from '../theme';
import { rails } from './bricksDay';
import { SUNNY } from './seaside';

export const CANOPY: Theme = {
  ...SUNNY,
  id: 'canopy',
  mood: {
    ...SUNNY.mood,
    key: { direction: [0.45, 0.72, 0.5], color: [2.7, 2.1, 1.15], soft: 0.2 },
    sky: [0.44, 0.62, 0.5],
    bounce: [0.44, 0.46, 0.24],
    rim: { direction: [-0.6, 0.35, -0.7], color: [0.5, 0.46, 0.2] },
    haze: { color: [0.8, 0.88, 0.62], density: 0.0026, start: 50, most: 0.62, sun: [0.14, 0.1, 0.02] },
    exposure: 0.9,
    saturation: 1.14,
    vignette: 0.24,
    backdrop: { top: [0.12, 0.44, 0.56], middle: [0.52, 0.78, 0.66], bottom: [0.93, 0.93, 0.68], horizon: 0.55 },
  },
  road: { coat: [hex(0xb8683c), 'matte'], pavement: [hex(0x8a5a34), 'matte'], line: null, glow: 0, wet: null, kerbs: [hex(0xf6b722), hex(0x33261c)] },
  nature: {
    earth: hex(0xc4713f), rut: hex(0x8d4a2a), floor: hex(0x5f7a34), moss: hex(0x7fa03a), rock: hex(0x7c7a5e), stone: hex(0xb9ad85), water: hex(0x35a894), deep: hex(0x1c6f6a), foam: hex(0xf4fff4),
    wood: hex(0xa9794a), bark: hex(0x7a563a), leaf: hex(0x3f9b3a), bright: hex(0x8fd03c), dark: hex(0x1f6238), hill: hex(0x4f8f5c), flower: hex(0xf2542d), gold: hex(0xffd36a),
  },
  shops: { ...SUNNY.shops, stripes: paints(0xf6b722, 0xe4572e, 0x2f8f6a) },
  barrier: rails(hex(0xd79a55), paints(0xf6b722, 0xe4572e)),
  crowd: { density: 0.75, paints: paints(0xe9d3a0, 0xc9a266, 0xf6b722, 0xe4572e, 0x6f8f4f) },
};
