/** Colours of both views: the lagoon at sunset, or at nightfall with a dark theme. The creatures keep theirs, day and night. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const WHITE = hex(0xffffff);
const INK = hex(0x14213d);

export interface CreatureColors {
  body: Color;
  /** Belly, stripes or dots. */
  mark: Color;
  /** Legs, fins and lines. */
  dark: Color;
  /** Bubble around it: the disc behind the creature, its edge, and the glass before it. */
  glass: Color;
  rim: Color;
  film: Color;
}

const creature = (body: number, mark: number, dark: number, tint = body): CreatureColors => {
  const color = hex(tint);
  return {
    body: hex(body), mark: hex(mark), dark: hex(dark),
    glass: withAlpha(mix(color, WHITE, 0.78), 0.86), rim: mix(color, WHITE, 0.12), film: withAlpha(mix(color, WHITE, 0.6), 0.13),
  };
};

/** Crab, starfish, jellyfish, fish, turtle, urchin, then the clam. */
export const CREATURES: readonly CreatureColors[] = [
  creature(0xf0452e, 0xffd9c2, 0xa82418),
  creature(0xffb81c, 0xe0670f, 0xc4760a),
  creature(0xa95cf0, 0xf6e3ff, 0x6f2fb8),
  creature(0x1f7fe8, 0xffffff, 0x0f4a9c),
  creature(0x2fae5c, 0xd6ec86, 0x14663a),
  creature(0x2a2d5c, 0xff86b0, 0x171938, 0x6c78b8),
  creature(0x9c8b7c, 0xe9dccb, 0x5c4e44),
];

export interface Palette {
  /** From the horizon to the top. */
  sky: readonly Color[];
  /** From the horizon to the boat. */
  water: readonly Color[];
  sun: Color;
  halo: Color;
  glitter: Color;
  cloud: Color;
  cloudDark: Color;
  /** Islands, from the furthest to the nearest. */
  hills: readonly Color[];
  sand: Color;
  leaf: Color;
  leafLight: Color;
  trunk: Color;
  rock: Color;
  rockLight: Color;
  corals: readonly Color[];
  pole: Color;
  poleBand: Color;
  wood: Color;
  woodLight: Color;
  woodDark: Color;
  rope: Color;
  basket: Color;
  basketDark: Color;
  fur: Color;
  furLight: Color;
  furDark: Color;
  scarf: Color;
  straw: Color;
  foam: Color;
  current: Color;
  currentMark: Color;
  shadow: Color;
  white: Color;
  ink: Color;
  /** Behind the texts, and the texts. */
  panel: Color;
  text: Color;
  textSoft: Color;
  gold: Color;
}

function createPalette({ dark }: Theme): Palette {
  const night = (color: number, amount = 0.26): Color => (dark ? mix(hex(color), hex(0x101a48), amount) : hex(color));
  return {
    sky: (dark
      ? [0xf08a62, 0xc9607a, 0x8a4a86, 0x54407f, 0x2f3470, 0x1a2356, 0x101842]
      : [0xffdf9e, 0xffbf7d, 0xff9c78, 0xec7f88, 0xb56ca0, 0x7763ac, 0x4a58a4]).map(hex),
    water: (dark
      ? [0xc46a78, 0x7a5a90, 0x3a5a92, 0x1f5486, 0x154474, 0x103660]
      : [0xffc48c, 0xe3a48f, 0x8fb0a8, 0x3fa0a8, 0x1f8a9c, 0x14748c]).map(hex),
    sun: hex(dark ? 0xffd2a0 : 0xfff6d0),
    halo: withAlpha(hex(dark ? 0xff9a68 : 0xffe9a0), 0.2),
    glitter: hex(dark ? 0xffb98a : 0xfff0bc),
    cloud: hex(dark ? 0xb4688e : 0xffd3bd),
    cloudDark: hex(dark ? 0x6d4a86 : 0xe08d9c),
    hills: (dark ? [0x7d5088, 0x4c4478, 0x2c3a62] : [0xd68c96, 0x9a7ba0, 0x5c7c8c]).map(hex),
    sand: night(0xf6d79a),
    leaf: night(0x2f8f5a),
    leafLight: night(0x62b85c),
    trunk: night(0x8a5a3a),
    rock: night(0x7a6a86),
    rockLight: night(0xa48fa4),
    corals: [night(0xff7f7a, 0.16), night(0xffb35c, 0.16), night(0xe06ab0, 0.16), night(0x4fc4b4, 0.16), night(0xf7e08a, 0.16)],
    pole: night(0xd9b25c, 0.2),
    poleBand: night(0x9a6a30, 0.2),
    wood: night(0xb06c3c),
    woodLight: night(0xd8965a),
    woodDark: night(0x74431f),
    rope: night(0xf4e2b8, 0.14),
    basket: night(0xe0ad62),
    basketDark: night(0xa87436),
    fur: night(0x8c5a3a, 0.12),
    furLight: night(0xf3d9b4, 0.1),
    furDark: night(0x5c3822, 0.12),
    scarf: night(0xe8413c, 0.08),
    straw: night(0xf7cf6b, 0.1),
    foam: hex(0xffffff),
    current: withAlpha(hex(dark ? 0x9fe4ff : 0xe4fbff), 0.2),
    currentMark: hex(dark ? 0xc4f0ff : 0xffffff),
    shadow: withAlpha(hex(dark ? 0x060c26 : 0x0b3a52), 0.3),
    white: WHITE,
    ink: INK,
    panel: withAlpha(INK, 0.8),
    text: WHITE,
    textSoft: hex(0xd3def2),
    gold: hex(0xffd65c),
  };
}

let last: Theme | null = null;
let palette: Palette;
/** Mixed once for each theme, never in a frame. */
export function paletteOf(theme: Theme): Palette {
  if (theme !== last) {
    last = theme;
    palette = createPalette(theme);
  }
  return palette;
}

/** Colour at `t`, from 0 to 1, along a list of colours. */
export function along(colors: readonly Color[], t: number): Color {
  const place = Math.min(1, Math.max(0, t)) * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(place));
  return mix(colors[i], colors[i + 1], place - i);
}
