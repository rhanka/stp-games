/** Straight (non-premultiplied) RGBA, each channel in 0..1. */
export type Color = readonly [r: number, g: number, b: number, a: number];

/** The pieces that the page lays around the board, for a site dressed for an age: --st-semantic-game-ivory-*, -brass-*, -focus-* and -radius-piece. */
export interface PieceColors {
  readonly ivory: { /** The light on the upper edge of a button. */ readonly glint: Color; readonly light: Color; readonly dark: Color; readonly edge: Color; readonly ring: Color; readonly text: Color };
  readonly brass: { /** The same, on brass. */ readonly shine: Color; readonly light: Color; readonly dark: Color; readonly edge: Color; readonly text: Color };
  /** A light line and its dark halo, for the keyboard: one of the two stands out on any ground. */
  readonly focus: { readonly line: Color; readonly halo: Color };
  /** Of the corners of a button, in CSS pixels. */
  readonly radius: number;
}

/** Colours resolved from the design system CSS variables. Light or dark, following the device. */
export interface Theme {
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
}

export interface RectOptions {
  /** Corner radius in logical units, clamped to half of the shorter side. */
  radius?: number;
  /** Clockwise rotation around the centre of the rectangle, in radians. */
  rotation?: number;
  /** When set, draws only an outline of this width, inside the edge. */
  stroke?: number;
}

export interface CircleOptions {
  /** When set, draws only a ring of this width, inside the edge. */
  stroke?: number;
  /** Light in the air: strong in the middle, nothing at the edge. The alpha of the colour is its strength, can go past 1, and enters the curve, that of `opacity` included; `stroke` is not read. One shape, where circles in circles would paint the same pixels twenty times. */
  halo?: true;
}

export interface TextOptions {
  /** Horizontal anchor of `x`. Default 'center'. */
  align?: 'left' | 'center' | 'right';
  /** Vertical anchor of `y`. Default 'middle'. */
  baseline?: 'top' | 'middle' | 'bottom';
  /**
   * Default 'normal'. 'title' and 'label' are written with the fonts of the games theme: the first one for a name or a result, never for a
   * sentence, the second one for what is touched, the scores and the numbers.
   */
  weight?: 'normal' | 'bold' | 'title' | 'label';
}

/**
 * Batched 2D drawing in logical units: origin top left, y down, angles clockwise.
 * Later calls draw over earlier ones. Valid only during `GameInstance.render`.
 */
export interface Renderer {
  readonly theme: Theme;
  /** Logical size of the box: `meta.view`, or the stage of a screen held flat for a game with `meta.wide`. */
  readonly width: number;
  readonly height: number;
  /** CSS pixels of a logical unit on this screen, 1 when missing: `readable` of readable.ts keeps texts and buttons large enough with it. */
  readonly pixels?: number;
  /** A screen wider than high, large enough that the page leaves all of it to a game with a scene: there is room beside the box, and none above it. */
  readonly wide?: boolean;
  /** True when the player asked for reduced motion: draw the end state of animations. */
  readonly reducedMotion: boolean;
  /** Multiplies every colour that follows in this frame, from 0 to 1. For a drawing that appears over a scene. */
  opacity(value: number): void;
  /** Fills the whole canvas. Default colour: `theme.background`. */
  clear(color?: Color): void;
  /** `x`, `y` is the top left corner before rotation. */
  rect(x: number, y: number, width: number, height: number, color: Color, options?: RectOptions): void;
  circle(cx: number, cy: number, radius: number, color: Color, options?: CircleOptions): void;
  /** Straight segment with round ends. */
  line(x1: number, y1: number, x2: number, y2: number, width: number, color: Color): void;
  /** Filled convex polygon: flat list x0, y0, x1, y1, ... in either winding order. */
  poly(points: readonly number[], color: Color): void;
  /** One line of text; `size` is the font size in logical units. */
  text(value: string, x: number, y: number, size: number, color: Color, options?: TextOptions): void;
  /** Width in logical units of the same text drawn by `text`. */
  measureText(value: string, size: number, options?: Pick<TextOptions, 'weight'>): number;
}
