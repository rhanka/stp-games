/** The theme `games-sunken-ruin`, as data. No colour of the game is written elsewhere. */
import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';

export const RUIN = {
  name: 'games-sunken-ruin',
  colors: {
    deep: 0x0a1a20, wall: 0x17323a, wallShade: 0x102329, waterDeep: 0x0e3f4e, lit: 0x4a3d2b, outline: 0x06121a,
    stone: 0xb9c2b0, stoneEdge: 0xe6ead8, ledgeWet: 0x8fb3a4, bronze: 0xd79a55, patina: 0x62c2a5, crack: 0xf0e2b6,
    coat: 0xff8a5c, scarf: 0xffe08a, skin: 0xf0c4a0, urchin: 0xff7fb0, jet: 0xc9f2ff,
    waterLine: 0x7fe3ee, foam: 0xe9fbf7, lantern: 0xffc45a, ink: 0xfbf6e6,
  },
} as const;
export type Tone = keyof typeof RUIN.colors;
export const INK = Object.fromEntries(Object.entries(RUIN.colors).map(([name, color]) => [name, hex(color)])) as Readonly<Record<Tone, Color>>;
