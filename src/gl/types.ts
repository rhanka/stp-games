// The drawing contracts come from @sentropic/scene; the colours of the site stay here.
import type { Renderer as FlatRenderer } from '@sentropic/scene/flat';
import type { Color } from '@sentropic/scene/types';

export type { Color } from '@sentropic/scene/types';
export type { CircleOptions, RectOptions, TextOptions } from '@sentropic/scene/flat';

/** The pieces that the page lays around the board, for a site dressed for an age: --st-semantic-game-ivory-*, -brass-*, -focus-* and -radius-piece. */
export type PieceColors = {
  readonly ivory: { /** The light on the upper edge of a button. */ readonly glint: Color; readonly light: Color; readonly dark: Color; readonly edge: Color; readonly ring: Color; readonly text: Color };
  readonly brass: { /** The same, on brass. */ readonly shine: Color; readonly light: Color; readonly dark: Color; readonly edge: Color; readonly text: Color };
  /** A light line and its dark halo, for the keyboard: one of the two stands out on any ground. */
  readonly focus: { readonly line: Color; readonly halo: Color };
  /** Of the corners of a button, in CSS pixels. */
  readonly radius: number;
};

/** Colours resolved from the design system CSS variables. Light or dark, following the device. */
export type Theme = {
  readonly dark: boolean;
  /** Only for an age that has its own look. Without it, the pieces are those of the house: src/gl/ivory.ts. */
  readonly pageButtons?: PieceColors;
  /** Page background: --st-semantic-surface-default. */
  readonly background: Color;
  /** Quiet zone, such as a board: --st-semantic-surface-subtle. */
  readonly surface: Color;
  /** Raised element, such as a card or a tile: --st-semantic-surface-raised. */
  readonly raised: Color;
  /** Strongest contrast surface: --st-semantic-surface-inverse. */
  readonly inverse: Color;
  readonly text: Color;
  readonly textSecondary: Color;
  readonly textMuted: Color;
  /** Text on `inverse`. */
  readonly textInverse: Color;
  readonly border: Color;
  readonly borderStrong: Color;
  /** Primary action, cursor and focus: --st-semantic-action-primary. */
  readonly accent: Color;
  /** Text on `accent`. */
  readonly accentText: Color;
  readonly success: Color;
  readonly warning: Color;
  readonly error: Color;
  readonly info: Color;
  /**
   * Eight colours for pieces and signs on ivory or on paper, from --st-semantic-data-category1 to 8, in this order: blue, orange (a brown by day),
   * red, teal, green, yellow (a gold by day), purple, pink. Always pair one with a shape, a letter or a pattern.
   */
  readonly pieces: readonly [Color, Color, Color, Color, Color, Color, Color, Color];
  /** The same eight hues, lighter, for the things of a scene on a ground of its own: grass, sky, water. */
  readonly vivid: readonly [Color, Color, Color, Color, Color, Color, Color, Color];
  /** CSS font family list used by `text`. */
  readonly fontFamily: string;
  /** Those of the weights 'title' and 'label': the two fonts of the games theme. */
  readonly titleFamily: string;
  readonly labelFamily: string;
};

/**
 * Batched 2D drawing in logical units: origin top left, y down, angles clockwise.
 * Later calls draw over earlier ones. Valid only during `GameInstance.render`.
 */
export interface Renderer extends Omit<FlatRenderer, 'theme'> {
  readonly theme: Theme;
}
