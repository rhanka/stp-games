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
  walls: paints(0x666278, 0x70687f, 0x55576e, 0x766778),
  road: { ...CYBERPUNK.road, coat: [hex(0x282936), 'ceramic'], line: hex(0xb9a8ae) },
  lit: { ...CYBERPUNK.lit, share: 0.29, paints: paints(0xffbf84, 0xb9a1dc, 0xffd3a1, 0x92c2d5) },
  signs: { ...CYBERPUNK.signs, paints: paints(0xff626b, 0xffaa97), glow: 1.45 },
};

export const LOOKS = { day: TODAY, cyberpunk: NIGHT, '1900': BELLE_EPOQUE };
export type Look = keyof typeof LOOKS;
