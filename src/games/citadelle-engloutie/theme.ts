/** The theme `games-sunken-ruin`, as data. No colour of the game is written elsewhere. */
import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Mood } from '../../gl3d/moods';

export const RUIN = {
  name: 'games-sunken-ruin',
  colors: {
    deep: 0x0a1a20, wall: 0x17323a, wallShade: 0x102329, waterDeep: 0x0e3f4e, lit: 0x4a3d2b, outline: 0x06121a,
    stone: 0xb9c2b0, stoneEdge: 0xe6ead8, ledgeWet: 0x8fb3a4, bronze: 0xb39a63, patina: 0x62c2a5, crack: 0xf0e2b6,
    coat: 0xf5893e, boots: 0xa0a282, scarf: 0xffe08a, skin: 0xf0c4a0, urchin: 0xff7fb0, spine: 0x6a2452, jet: 0xc9f2ff,
    waterLine: 0x7fe3ee, foam: 0xe9fbf7, lantern: 0xffc45a, ink: 0xfbf6e6,
  },
} as const;
export type Tone = keyof typeof RUIN.colors;
export const INK = Object.fromEntries(Object.entries(RUIN.colors).map(([name, color]) => [name, hex(color)])) as Readonly<Record<Tone, Color>>;
/** The level that the water has to reach, wherever it is marked. Where the water is now is `waterLine`. */
export const GOAL = INK.lantern;
/** How much the water hides of what is behind it. */
export const VEIL = 0.4;
/** Light of its own for the brass that one has to find (wheel, chain, door): in the air, and under the water, that takes most of it. */
export const BRASS = { air: 0.95, water: 2.2 } as const;
/** The same colour, darker or lighter. */
export const tone = (color: Color, by: number): Color => [Math.min(1, color[0] * by), Math.min(1, color[1] * by), Math.min(1, color[2] * by), color[3]];
export const faint = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];

/** A vault by night, open somewhere above: a cold light falls from there, and hers is the only warm one. Linear light. */
export const VAULT: Mood = {
  key: { direction: [0.34, 0.78, 0.52], color: [0.95, 1.12, 1.16], soft: 0.09 },
  shadow: 0.9,
  sky: [0.2, 0.25, 0.27],
  bounce: [0.08, 0.11, 0.1],
  rim: { direction: [-0.55, 0.5, -0.67], color: [0.75, 1.4, 1.55] },
  window: { direction: [0.25, 0.72, 0.65], outer: 0.93, inner: 0.985, color: [1.5, 2.4, 2.6] },
  occlusion: { radius: 0.7, strength: 0.85 },
  exposure: 1.12,
  saturation: 0.98,
  vignette: 0.4,
  shine: 0.3,
  backdrop: { top: [0.004, 0.012, 0.017], middle: [0.005, 0.016, 0.022], bottom: [0.002, 0.006, 0.009], horizon: 0.5 },
};
