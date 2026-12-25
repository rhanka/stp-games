/** Colours of both views, mixed once for each theme from those of the design system. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { skyOf } from '../../gl/vivid';
import type { PilotId } from './rules';
import type { Scenery } from './tracks';

export interface PilotColors {
  /** The vehicle, then its darker parts. */
  body: Color;
  trim: Color;
  /** The driver, then the ears, the beak or the shell. */
  skin: Color;
  mark: Color;
}

export interface Palette {
  sky: Color;
  /** Two close shades, laid like a chequerboard: the ground is seen to move. */
  ground: readonly [Color, Color];
  road: Color;
  /** Lines across the road. */
  seam: Color;
  /** Kerbs, one light and one dark in turn. */
  kerb: readonly [Color, Color];
  post: Color;
  leaf: Color;
  leafDark: Color;
  leafLight: Color;
  wood: Color;
  woodDark: Color;
  stone: Color;
  snow: Color;
  hot: Color;
  sun: Color;
  sea: Color;
  soft: Color;
  ink: Color;
  bright: Color;
  shadow: Color;
  glow: Color;
  confetti: readonly Color[];
  pilots: Record<PilotId, PilotColors>;
}

export function createPalette(theme: Theme, scenery: Scenery): Palette {
  const dark = theme.dark ? theme.background : theme.inverse;
  const bright = theme.dark ? theme.inverse : theme.background;
  const [blue, orange, red, teal, green, yellow, purple, pink] = theme.vivid;
  const base = theme.background;
  const air = skyOf(theme.dark);
  const shade = (color: Color, amount: number) => mix(color, dark, amount);
  const light = (color: Color, amount: number) => mix(color, bright, amount);
  const grey = theme.borderStrong;
  const pair = (color: Color, amount: number) => [mix(color, base, amount), shade(mix(color, base, amount), 0.045)] as const;
  const sand = mix(yellow, orange, 0.3);
  const land = {
    garden: { ground: pair(green, 0.42), road: mix(shade(sand, 0.12), base, 0.5), sky: air },
    beach: { ground: pair(sand, 0.58), road: mix(shade(orange, 0.45), base, 0.42), sky: mix(teal, air, 0.7) },
    mountain: { ground: pair(mix(blue, teal, 0.6), 0.76), road: mix(grey, base, 0.12), sky: mix(purple, air, 0.82) },
  }[scenery];
  return {
    ...land,
    seam: shade(land.road, 0.1),
    kerb: [light(land.road, 0.8), shade({ garden: red, beach: blue, mountain: purple }[scenery], 0.12)],
    post: light(sand, 0.45),
    leaf: shade(green, 0.18),
    leafDark: shade(green, 0.42),
    leafLight: light(green, 0.25),
    wood: shade(orange, 0.38),
    woodDark: shade(orange, 0.62),
    stone: grey,
    snow: light(grey, 0.85),
    hot: orange,
    sun: yellow,
    sea: blue,
    soft: pink,
    ink: dark,
    bright,
    shadow: withAlpha(dark, 0.22),
    glow: withAlpha(light(yellow, 0.4), 0.5),
    confetti: [yellow, pink, blue, orange],
    pilots: {
      loir: { body: red, trim: shade(red, 0.4), skin: light(grey, 0.15), mark: pink },
      oie: { body: blue, trim: light(blue, 0.7), skin: light(grey, 0.9), mark: orange },
      taupe: { body: teal, trim: shade(teal, 0.45), skin: shade(purple, 0.62), mark: pink },
      escargot: { body: light(shade(sand, 0.15), 0.1), trim: shade(orange, 0.5), skin: light(pink, 0.35), mark: purple },
      grenouille: { body: orange, trim: shade(green, 0.35), skin: green, mark: light(green, 0.6) },
    },
  };
}

/** Keeps the palette of the last theme, so that a frame mixes nothing. */
export function paletteOf(scenery: Scenery): (theme: Theme) => Palette {
  let last: Theme | null = null;
  let palette: Palette;
  return (theme) => {
    if (theme !== last) {
      last = theme;
      palette = createPalette(theme, scenery);
    }
    return palette;
  };
}

/** Petals behind a drifting kart: their number tells the charge. */
export const petals = (charge: number): number => (charge === 1 ? 3 : charge >= 0.5 ? 2 : 1);
