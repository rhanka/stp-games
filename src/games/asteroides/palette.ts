/** Colours of both views, mixed once for each theme from those of the design system. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { Tone } from './effects';
import type { CometKind } from './sectors';

export interface CometColors {
  /** Three tones for the facets. */
  faces: readonly [Color, Color, Color];
  deep: Color;
  tail: Color;
  /** The ring around it, on the plane, then the soft disc inside. */
  ring: Color;
  disc: Color;
}

export interface Palette {
  sky: Color;
  shade: Color;
  /** Rings of the planet, from the nearest tone to the furthest. */
  bands: readonly Color[];
  rubble: readonly [Color, Color];
  field: Color;
  star: Color;
  sun: Color;
  halo: Color;
  planet: readonly [Color, Color, Color];
  air: Color;
  buoy: Color;
  lit: Color;
  comets: Record<CometKind, CometColors>;
  /** Light inside a hollow comet. */
  lantern: Color;
  gold: Color;
  goldLight: Color;
  goldDeep: Color;
  goldGlow: Color;
  hull: Color;
  hullDark: Color;
  trim: Color;
  metal: Color;
  glass: Color;
  flame: Color;
  flameCore: Color;
  shield: Color;
  shieldRim: Color;
  white: Color;
  black: Color;
  scarf: Color;
  craft: Color;
  craftDark: Color;
  feather: Color;
  warn: Color;
  shot: Color;
  shotGlow: Color;
  rope: Color;
  aim: Color;
  sparks: Record<Tone, Color>;
}

/** The same colour, further from grey. */
export function vivid(color: Color, amount: number): Color {
  const grey = color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11;
  const at = (i: 0 | 1 | 2) => Math.min(1, Math.max(0, grey + (color[i] - grey) * amount));
  return [at(0), at(1), at(2), color[3]];
}

/** For what gives light: even its sides turned away from the star stay bright. */
const glow = ([r, g, b, a]: Color): Color => [r * 1.5, g * 1.5, b * 1.5, a];
/** The same without shading: a flat drawing takes channels from 0 to 1 only. */
const flatGlow = ([r, g, b, a]: Color): Color => [Math.min(1, r * 1.5), Math.min(1, g * 1.5), Math.min(1, b * 1.5), a];

/** `flat` is for the 2D view. */
export function createPalette(theme: Theme, flat = false): Palette {
  const glowing = flat ? flatGlow : glow;
  const { dark } = theme;
  const ink = dark ? theme.background : theme.inverse;
  const bright = dark ? theme.inverse : theme.background;
  const [blue, orange, red, teal, green, yellow, purple, pink] = theme.pieces.map((color) => vivid(color, 1.35));
  const shade = (color: Color, amount: number) => mix(color, ink, amount);
  const light = (color: Color, amount: number) => mix(color, bright, amount);
  const violet = vivid(mix(blue, purple, 0.45), 2);
  const night = dark ? 0.7 : 0.42;
  const comet = (a: Color, b: Color, c: Color, deep: Color): CometColors => ({
    faces: [a, b, c], deep, tail: withAlpha(a, 0.24), ring: light(a, 0.25), disc: withAlpha(a, 0.13),
  });
  const gold = vivid(yellow, 1.15);
  const ice = vivid(mix(teal, blue, 0.35), 1.3);
  const clay = mix(orange, red, 0.3);
  const hollow = vivid(mix(purple, pink, 0.25), 1.25);
  return {
    sky: shade(violet, dark ? 0.86 : 0.7),
    shade: withAlpha(shade(violet, 0.94), dark ? 0.6 : 0.5),
    bands: [
      shade(mix(violet, teal, 0.35), night), shade(violet, night + 0.05), shade(mix(violet, pink, 0.3), night - 0.04),
      shade(mix(violet, blue, 0.6), night + 0.02), shade(mix(violet, pink, 0.45), night + 0.08), shade(mix(violet, teal, 0.55), night - 0.06),
    ],
    rubble: [shade(mix(violet, teal, 0.3), night - 0.3), light(shade(mix(violet, pink, 0.4), night - 0.36), 0.1)],
    field: shade(violet, night),
    star: glowing(light(yellow, 0.7)),
    sun: glowing(light(gold, 0.55)),
    halo: withAlpha(glowing(light(gold, 0.2)), 0.1),
    planet: [shade(mix(pink, orange, 0.5), dark ? 0.25 : 0.08), light(shade(mix(pink, orange, 0.3), dark ? 0.2 : 0), 0.35), shade(mix(pink, purple, 0.6), dark ? 0.4 : 0.22)],
    air: withAlpha(light(pink, 0.4), 0.14),
    buoy: mix(light(ice, 0.35), shade(violet, night), 0.35),
    lit: light(ice, 0.75),
    comets: {
      ice: comet(light(ice, 0.62), light(ice, 0.8), light(ice, 0.4), shade(ice, 0.25)),
      clay: comet(clay, light(clay, 0.2), shade(clay, 0.18), shade(clay, 0.5)),
      hollow: comet(hollow, light(hollow, 0.22), shade(hollow, 0.2), shade(hollow, 0.68)),
    },
    lantern: glowing(light(green, 0.4)),
    gold,
    goldLight: light(gold, 0.6),
    goldDeep: shade(gold, 0.35),
    goldGlow: withAlpha(light(gold, 0.3), 0.28),
    hull: vivid(red, 1.15),
    hullDark: shade(red, 0.4),
    trim: light(yellow, 0.8),
    metal: mix(theme.borderStrong, ink, dark ? 0.05 : 0.3),
    glass: withAlpha(light(ice, 0.75), 0.24),
    flame: glowing(vivid(orange, 1.2)),
    flameCore: glowing(light(gold, 0.55)),
    shield: withAlpha(light(ice, 0.5), 0.17),
    shieldRim: light(ice, 0.6),
    white: light(theme.borderStrong, 0.88),
    black: shade(theme.borderStrong, 0.92),
    scarf: vivid(green, 1.1),
    craft: vivid(teal, 1.1),
    craftDark: shade(teal, 0.45),
    feather: light(vivid(blue, 1.4), 0.15),
    warn: light(vivid(red, 1.3), 0.15),
    shot: glowing(light(gold, 0.75)),
    shotGlow: withAlpha(vivid(orange, 1.2), 0.45),
    rope: light(orange, 0.65),
    aim: light(gold, 0.5),
    sparks: { ice: light(ice, 0.7), clay: light(clay, 0.15), hollow: light(hollow, 0.35), gold: light(gold, 0.3), flame: light(vivid(orange, 1.2), 0.2), hull: vivid(red, 1.2) },
  };
}

/** Keeps the palette of the last theme, so that a frame mixes nothing. */
export function createPaletteCache(flat = false): (theme: Theme) => Palette {
  let last: Theme | null = null;
  let palette: Palette;
  return (theme) => {
    if (theme !== last) [last, palette] = [theme, createPalette(theme, flat)];
    return palette;
  };
}

/** Always the same number, from 0 to 1, for a thing: its shape and its turn are its own. */
export const own = (id: number, salt: number): number => {
  const value = Math.sin(id * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
};
