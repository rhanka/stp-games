/**
 * The light of a scene. Every colour here is linear light, not a colour of the screen: 1 is a white wall in full light.
 * `shade` is the formula of the fragment shader, for the tests that measure what a player reads.
 */
import type { Color, Theme } from '../gl/types';
import { DEFAULT_MATERIAL, type Material, SURFACES } from './materials';
import type { SceneLook, Vec3 } from './types';

/** Linear red, green and blue. They can be above 1. */
export type Light = Vec3;

/** What is seen behind the scene, on the whole canvas. Heights and radii are shares of the height of the canvas, from its top. */
export interface Backdrop {
  /** Three colours from the top to the bottom, and the height of the middle one. */
  top: Light;
  middle: Light;
  bottom: Light;
  horizon: number;
  /** A halo: a lamp, or a low sun. `x` is a share of the width. */
  glow?: { x: number; y: number; radius: number; color: Light };
  /** A window with a cross, out of focus. As for `lights`, in logical units of the view: it stays with the scene. */
  window?: { x: number; y: number; halfWidth: number; halfHeight: number; top: Light; bottom: Light };
  /** At most `BACKDROP_LIGHTS` discs of light out of focus, or with `soft` halos that fade from their middle. */
  lights?: readonly { x: number; y: number; radius: number; color: Light; soft?: boolean }[];
}

export interface Mood {
  /** The main light. `direction` goes to the light, `soft` is the radius of the edge of a shadow in metres. */
  key: { direction: Vec3; color: Light; soft: number };
  /** Share of the main light that a shadow takes away, from 0 to 1. */
  shadow: number;
  /** The main light is a lamp over the origin: full up to `full` metres, then less, down to the share `rest` at `end`. */
  pool?: { full: number; end: number; rest: number };
  /** Light from above, then the one sent back by the ground. */
  sky: Light;
  bounce: Light;
  /** Light from behind, which draws the edges. */
  rim: { direction: Vec3; color: Light };
  /** What glossy things reflect. `outer` and `inner` are the cosines of its edges. */
  window: { direction: Vec3; outer: number; inner: number; color: Light };
  /** Corners and gaps go dark: up to how many metres, and how much. */
  occlusion: { radius: number; strength: number };
  /** `sun` is added towards the main light. */
  haze?: { color: Light; density: number; start: number; most: number; sun: Light };
  exposure: number;
  saturation: number;
  vignette: number;
  /** From 0 to 1: how much of what the tone curve takes away from a colour is given back to it. At 1, a level face keeps its colour. */
  shine: number;
  /** Default: made from `background` of the look. */
  backdrop?: Backdrop;
}

const SUN: Vec3 = [-0.62, 0.5, -0.6];

/** The table, dark theme. */
export const EVENING: Mood = {
  key: { direction: [-0.52, 0.74, -0.42], color: [2.45, 1.72, 1.06], soft: 0.07 },
  shadow: 1,
  pool: { full: 3.8, end: 12, rest: 0.1 },
  sky: [0.24, 0.265, 0.36],
  bounce: [0.3, 0.19, 0.12],
  rim: { direction: [0.66, 0.3, -0.68], color: [0.95, 1.35, 2.3] },
  window: { direction: [0.2, 0.7, -0.69], outer: 0.952, inner: 0.988, color: [1.5, 1.9, 2.7] },
  occlusion: { radius: 0.5, strength: 0.85 },
  exposure: 1.04,
  saturation: 1.04,
  vignette: 0.35,
  shine: 0,
  backdrop: {
    top: [0.03, 0.021, 0.026], middle: [0.105, 0.06, 0.04], bottom: [0.06, 0.036, 0.026], horizon: 0.36,
    glow: { x: 0.28, y: 0.22, radius: 0.34, color: [0.475, 0.25, 0.095] },
  },
};

/** The table, light theme. */
export const DAY: Mood = {
  key: { direction: [-0.56, 0.7, -0.44], color: [2.5, 2.28, 1.92], soft: 0.12 },
  shadow: 1,
  pool: { full: 6, end: 16, rest: 0.7 },
  sky: [0.44, 0.5, 0.6],
  bounce: [0.42, 0.34, 0.26],
  rim: { direction: [0.66, 0.3, -0.68], color: [0.35, 0.38, 0.42] },
  window: { direction: [-0.42, 0.62, -0.66], outer: 0.94, inner: 0.98, color: [2.6, 2.7, 2.8] },
  occlusion: { radius: 0.5, strength: 0.8 },
  exposure: 0.92,
  saturation: 1.05,
  vignette: 0.18,
  shine: 0,
  backdrop: { top: [0.4, 0.42, 0.44], middle: [0.62, 0.58, 0.52], bottom: [0.5, 0.45, 0.39], horizon: 0.36 },
};

/** The garden. */
export const GOLDEN: Mood = {
  key: { direction: SUN, color: [2.35, 1.42, 0.66], soft: 0.1 },
  shadow: 1,
  sky: [0.34, 0.4, 0.74],
  bounce: [0.24, 0.2, 0.12],
  rim: { direction: [0.5, 0.5, -0.7], color: [0.5, 0.36, 0.42] },
  window: { direction: SUN, outer: 0.9, inner: 0.995, color: [3.2, 2, 0.95] },
  occlusion: { radius: 0.5, strength: 0.85 },
  haze: { color: [0.8, 0.52, 0.46], density: 0.034, start: 12, most: 0.82, sun: [0.62, 0.36, 0.06] },
  exposure: 1,
  saturation: 1.06,
  vignette: 0.24,
  shine: 0,
  backdrop: {
    top: [0.078, 0.162, 0.434], middle: [0.784, 0.323, 0.27], bottom: [1, 0.623, 0.274], horizon: 0.28,
    glow: { x: 0.17, y: 0.18, radius: 0.1, color: [1.6, 0.9, 0.35] },
  },
};

/** Games not adapted yet, both themes: a level face in the light keeps the colour of the theme. */
export const NEUTRAL: Mood = {
  key: { direction: [-0.5, 0.78, -0.38], color: [0.897, 0.846, 0.769], soft: 0.07 },
  shadow: 0.55, // two colours that a rule tells apart must stay so in a shadow
  sky: [0.3, 0.34, 0.4],
  bounce: [0.27, 0.25, 0.23],
  rim: { direction: [0.66, 0.3, -0.68], color: [0.25, 0.28, 0.34] },
  window: { direction: [-0.35, 0.66, -0.66], outer: 0.94, inner: 0.98, color: [0.9, 0.95, 1] },
  occlusion: { radius: 0.5, strength: 0.8 },
  exposure: 1,
  saturation: 1.03,
  vignette: 0.12,
  shine: 1,
};

export const MOODS = { evening: EVENING, day: DAY, golden: GOLDEN, neutral: NEUTRAL } as const;

/** The mood of a look. A game that chose only the direction of its light keeps it, and a level face stays as bright as before. */
export function moodOf(look: SceneLook | undefined): Mood {
  const mood = look?.mood ?? NEUTRAL;
  if (!look?.light) return mood;
  const direction = unit(look.light);
  const gain = unit(mood.key.direction)[1] / Math.max(direction[1], 0.35);
  const [r, g, b] = mood.key.color;
  return { ...mood, key: { ...mood.key, direction, color: [r * gain, g * gain, b * gain] } };
}

/** What lies behind a scene. `light` is false when the colours are already those of the screen: texts are written on them. */
export interface Behind extends Backdrop { light: boolean }

export function backdropOf(look: SceneLook | undefined, theme: Theme): Behind {
  const chosen = look?.backdrop ?? look?.mood?.backdrop;
  if (chosen) return { ...chosen, light: true };
  const [r, g, b] = look?.background ?? theme.background;
  /** Towards black below 0, towards white above. */
  const towards = (amount: number): Light =>
    amount < 0 ? [r * (1 + amount), g * (1 + amount), b * (1 + amount)] : [r + (1 - r) * amount, g + (1 - g) * amount, b + (1 - b) * amount];
  // Small steps: a text of the theme must stay as easy to read all over it, also on a background of a middle tone.
  return { top: towards(-0.05), middle: towards(0.03), bottom: towards(-0.05), horizon: 0.4, light: false };
}

/**
 * The one colour behind a scene for the simple rendering, which draws no backdrop: that of its horizon. Near what `develop` gives, without its shoulder: every game in 3D loads this.
 * A game that says a `background` keeps it, and the paper of the page is only for a scene that says nothing. Written in `into`: this is asked at each frame.
 */
export function skyColorOf(look: SceneLook | undefined, theme: Theme, into: [number, number, number, number]): Color {
  const middle = (look?.backdrop ?? look?.mood?.backdrop)?.middle;
  const said = look?.background ?? (middle ? null : theme.background);
  const low = middle ? Math.max(0, Math.min(middle[0], middle[1], middle[2])) : 0;
  const away = low < 0.08 ? low - 6.25 * low * low : 0.04;
  for (let i = 0; i < 3; i++) into[i] = said ? said[i] : Math.min(1, Math.max(0, middle![i] - away)) ** 0.45;
  into[3] = 1;
  return into;
}

// The formula of the shader ----------------------------------------------------------------------------------------

export const toLinear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const toScreen = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function unit(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** From linear light to the screen: exposure, saturation, the tone curve "Khronos PBR Neutral", then sRGB. No vignette. */
export function develop(mood: Mood, light: Light): Color {
  const exposed = light.map((value) => value * mood.exposure);
  const grey = 0.2126 * exposed[0] + 0.7152 * exposed[1] + 0.0722 * exposed[2];
  let color = exposed.map((value) => Math.max(0, grey + (value - grey) * mood.saturation));
  const low = Math.min(...color);
  const offset = low < 0.08 ? low - 6.25 * low * low : 0.04;
  color = color.map((value) => value - offset);
  const peak = Math.max(...color);
  if (peak > 0.76) {
    const top = 1 - 0.0576 / (peak - 0.52);
    const white = 1 - 1 / (0.15 * (peak - top) + 1);
    color = color.map((value) => ((value * top) / peak) * (1 - white) + top * white);
  }
  const [r, g, b] = color.map((value) => Math.min(1, toScreen(value)));
  return [r, g, b, 1];
}

/**
 * What the tone curve takes away from a colour whose darkest channel is `low`: 0.04, and less near black. The curve itself reads
 * the lit colour; this is its answer for a face in full light.
 */
export const takenAway = (low: number): number => (low < 0.04 ? 0.4 * Math.sqrt(low) - low : 0.04);

/** Direction to an eye at 46 degrees over the horizon. */
const SEATED: Vec3 = [0, 0.7193, 0.6947];

export interface Place {
  /** Direction to the eye. */
  view?: Vec3;
  /** Share of the main light: 0 in a shadow. */
  lit?: number;
  /** Share of the light around: less in a corner. */
  air?: number;
  /** Its grain and the light through leaves are left out. */
  material?: Material;
  /** Of the haze between the eye and the face, from 0 to 1. The sun in it is left out. */
  mist?: number;
}

/** A light seen through this share of the haze. */
export const misty = ({ haze }: Mood, light: readonly number[], share: number) =>
  light.map((value, i) => value + ((haze?.color[i] ?? value) - value) * share) as unknown as Light;

/** Colour on the screen of a face, as the fragment shader computes it. `color` is a colour of the theme. */
export function shade(mood: Mood, normal: Vec3, color: Color, { view = SEATED, lit = 1, air = 1, material = DEFAULT_MATERIAL, mist = 0 }: Place = {}): Color {
  const { gloss, sharpness, metal = 0, sheen = 0 } = SURFACES[material];
  const n = unit(normal);
  const v = unit(view);
  const towards = unit(mood.key.direction);
  const facing = Math.max(0, dot(n, towards));
  const edge = 1 - Math.min(1, Math.max(0, dot(n, v)));
  const direct = 1 - mood.shadow * (1 - lit);
  const behind = Math.max(0, dot(n, unit(mood.rim.direction))) * (0.25 + 0.75 * edge * edge) * air;
  const up = n[1] * 0.5 + 0.5;
  const shine = mood.shine * takenAway(toLinear(Math.min(color[0], color[1], color[2])));
  const half = Math.max(0, dot(n, unit([towards[0] + v[0], towards[1] + v[1], towards[2] + v[2]])));
  const spot = facing > 0 ? half ** sharpness * (sharpness + 8) * 0.04 * direct * gloss : 0;
  const seen = dot(n, v);
  const mirrored: Vec3 = [2 * seen * n[0] - v[0], 2 * seen * n[1] - v[1], 2 * seen * n[2] - v[2]];
  const inWindow = smoothstep(mood.window.outer, mood.window.inner, dot(mirrored, unit(mood.window.direction)));
  const high = Math.min(1, Math.max(0, mirrored[1] * 0.8 + 0.35));
  const light = [0, 1, 2].map((i) => {
    const base = toLinear(color[i]);
    const f0 = 0.045 + (base - 0.045) * metal;
    const room = (mood.bounce[i] * 0.8 * (1 - high) + mood.sky[i] * 1.3 * high) * smoothstep(0.3, 0.5, gloss) + mood.window.color[i] * inWindow;
    const mirror = f0 + (Math.max(gloss, f0) - f0) * edge ** 5 * 0.9;
    const coat = gloss > 0
      ? f0 * mood.key.color[i] * spot + mirror * room * (0.35 + 0.65 * air) * (0.35 + 0.65 * gloss) * (1 + 0.35 * metal) : 0;
    const cloth = (base + 0.06) * sheen * edge ** 3 * air * (mood.sky[i] + mood.key.color[i] * direct * 0.5);
    const around = (mood.bounce[i] + (mood.sky[i] - mood.bounce[i]) * up) * air;
    return (base + shine) * (1 - metal) * (mood.key.color[i] * facing * direct + around) + (base * 0.7 + 0.12) * mood.rim.color[i] * behind + coat + cloth;
  });
  return develop(mood, misty(mood, light, mist));
}
