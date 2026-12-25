/**
 * Colours of the festival, mixed once for each theme. The scene keeps its own light: a violet dusk in the light theme, a deep
 * night in the dark one. The eight colours of the theme tell the ships apart, and each ship also has its own outline.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { Kind } from './waves';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
export const WHITE: Color = [1, 1, 1, 1];

/** Paper of a ship: its colour, lit from inside, then in the shade. */
export interface Paper { body: Color; light: Color; dark: Color; pale: Color }

export interface Palette {
  /** From the horizon to the top of the sky. */
  sky: readonly Color[];
  /** From the quay to the horizon. */
  sea: readonly Color[];
  hills: readonly Color[];
  lane: Color;
  aim: Color;
  dot: Color;
  star: Color;
  moon: Color;
  crater: Color;
  ink: Color;
  glow: Color;
  ripple: Color;
  under: Color;
  papers: Readonly<Record<Kind, Paper>>;
  skin: Color;
  skinDark: Color;
  eye: Color;
  wood: Color;
  woodDark: Color;
  woodLight: Color;
  plank: readonly Color[];
  brass: Color;
  fur: Color;
  furDark: Color;
  furPale: Color;
  out: Color;
  lamp: Color;
  lampPale: Color;
  screen: readonly Color[];
  screenEdge: Color;
  wind: Color;
  windPale: Color;
  danger: Color;
  dangerSoft: Color;
  rocket: Color;
  trail: readonly Color[];
  roof: Color;
  wall: Color;
  leaf: Color;
  /** Bits of paper. */
  confetti: readonly Color[];
  bouquet: Color;
  ghost: Color;
}

const ramp = (from: Color, to: Color, count: number): Color[] => Array.from({ length: count }, (_, i) => mix(from, to, i / (count - 1)));

export function createPalette(theme: Theme): Palette {
  const { dark, pieces } = theme;
  const horizon = hex(dark ? 0x4a3f7a : 0xf2a07b);
  const middle = hex(dark ? 0x232655 : 0x9a5f9c);
  const zenith = hex(dark ? 0x0d1230 : 0x3a3a7c);
  const ink = hex(0x1c1838);
  const paper = (color: Color): Paper => ({
    body: mix(color, hex(0xff8a3c), 0.12), light: mix(color, hex(0xfff0b8), 0.55), dark: mix(color, ink, 0.45), pale: mix(color, WHITE, 0.72),
  });
  const wood = hex(0x9a5f38);
  const lamp = hex(0xffb545);
  const red = hex(0xff5b4a);
  return {
    sky: [...ramp(horizon, middle, 14), ...ramp(middle, zenith, 17).slice(1)],
    sea: ramp(hex(dark ? 0x12304f : 0x2a5d86), mix(horizon, hex(0x2a4f86), 0.45), 9),
    hills: [mix(middle, ink, 0.25), mix(middle, ink, 0.5)],
    lane: [0.75, 0.9, 1, dark ? 0.07 : 0.1],
    aim: [1, 0.88, 0.5, 0.2],
    dot: [1, 0.93, 0.66, 0.85],
    star: hex(0xfff3cf),
    moon: hex(0xffeec4),
    crater: hex(0xf0d79c),
    ink,
    glow: [1, 0.78, 0.4, dark ? 0.42 : 0.36],
    ripple: withAlpha(hex(0xbfe4ff), dark ? 0.2 : 0.3),
    under: withAlpha(hex(0x0a1230), 0.38),
    papers: {
      plain: paper(pieces[1]), shield: paper(pieces[3]), diver: paper(mix(pieces[0], WHITE, 0.3)), twin: paper(pieces[6]), half: paper(pieces[6]),
      dancer: paper(pieces[7]), big: paper(pieces[4]), golden: paper(hex(0xffcf3f)),
    },
    skin: hex(0xb8f0c4),
    skinDark: hex(0x5fb886),
    eye: ink,
    wood,
    woodDark: mix(wood, ink, 0.5),
    woodLight: mix(wood, hex(0xffe2ad), 0.45),
    plank: [0, 0.1, 0.2, 0.05].map((amount) => mix(hex(dark ? 0x6d4a3c : 0x9c6b4c), ink, amount)),
    brass: hex(0xe9b955),
    fur: hex(0xc9552c),
    furDark: hex(0x5a2a25),
    furPale: hex(0xffe6cc),
    out: hex(0x6b6a7c),
    lamp,
    lampPale: hex(0xfff0b0),
    screen: [mix(pieces[2], WHITE, 0.35), mix(pieces[5], WHITE, 0.45), mix(pieces[3], WHITE, 0.4)],
    screenEdge: mix(wood, ink, 0.3),
    wind: withAlpha(hex(0xd9f4ff), 0.82),
    windPale: withAlpha(hex(0xf6fdff), 0.95),
    danger: red,
    dangerSoft: withAlpha(red, 0.34),
    rocket: hex(0xfff1b5),
    trail: [0.75, 0.5, 0.32, 0.18].map((alpha) => withAlpha(lamp, alpha)),
    roof: hex(dark ? 0x3d2c52 : 0x7a3f5c),
    wall: hex(dark ? 0x6a5560 : 0xd9ab8b),
    leaf: hex(dark ? 0x23503f : 0x3f7a55),
    confetti: [pieces[1], pieces[2], pieces[3], pieces[5], pieces[6], pieces[7], lamp, pieces[4]].map((color) => mix(color, WHITE, 0.2)),
    bouquet: withAlpha(hex(0xffe9a0), 0.24),
    ghost: withAlpha(WHITE, 0.6),
  };
}
