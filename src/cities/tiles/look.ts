import { hex, paints } from '../mason';
import type { Theme } from '../theme';
import { BELLE_EPOQUE } from '../themes/belleEpoque';
import { CYBERPUNK } from '../themes/cyberpunk';
import { TODAY } from '../themes/today';

/** Tile night keeps the pavement and architecture legible under the blue-violet light. */
const NIGHT: Theme = {
  ...CYBERPUNK,
  id: 'tiles-cyberpunk',
  mood: {
    ...CYBERPUNK.mood,
    key: { direction: [0.45, 0.55, 0.61], color: [0.32, 0.32, 0.58], soft: 0.29 },
    sky: [0.19, 0.21, 0.34],
    bounce: [0.21, 0.13, 0.19],
    rim: { direction: [0.15, 0.38, -0.88], color: [0.44, 0.21, 0.58] },
    vignette: 0.24,
    exposure: 1.18,
  },
  wall: 'matte',
  walls: paints(0x7d7891, 0x766174, 0x60677f),
  road: { ...CYBERPUNK.road, coat: [hex(0x282936), 'ceramic'], line: hex(0xb9a8ae) },
  lit: { ...CYBERPUNK.lit, share: 0.29, paints: paints(0xffbf84, 0xb9a1dc, 0xffd3a1, 0x92c2d5) },
  signs: { ...CYBERPUNK.signs, paints: paints(0xff626b, 0xffaa97), glow: 1.45 },
};

const DAY: Theme = {
  ...TODAY,
  walls: paints(0xe7dcc4, 0xc4aa87, 0xd6ba98),
  trim: hex(0xe8ddc9),
  road: { ...TODAY.road, coat: [hex(0x57524d), 'matte'], pavement: [hex(0x847e74), 'matte'] },
  mood: {
    ...TODAY.mood,
    key: { ...TODAY.mood.key, direction: [-0.57, 0.57, 0.58], color: [2.10, 1.93, 1.72] },
    sky: [0.35, 0.41, 0.55],
    bounce: [0.31, 0.34, 0.41],
    haze: { color: [0.58, 0.66, 0.77], density: 0.0025, start: 50, most: 0.55, sun: [0.10, 0.07, 0.03] },
    backdrop: { top: [0.25, 0.43, 0.65], middle: [0.60, 0.73, 0.84], bottom: [0.79, 0.82, 0.84], horizon: 0.53 },
  },
};
const EARLY: Theme = {
  ...BELLE_EPOQUE,
  walls: paints(0xe8e2d7, 0xdcd6ca, 0xeee8dc, 0xd9d3c7),
  trim: hex(0xeee7d9),
};
export const LOOKS = { day: DAY, cyberpunk: NIGHT, '1900': EARLY };
export type Look = keyof typeof LOOKS;
