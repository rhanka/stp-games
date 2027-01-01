/** A theme is data: paints, light, sizes, words, and the names of the bricks that it uses. It places nothing. */
import type { Material, Mood, Renderer3D } from './engine';
import type { Mason, Paint, V } from './mason';
import type { Barrier, Extra, Glow, Lamp, Person } from './street';

export type Language = 'fr' | 'en';
type Color = [red: number, green: number, blue: number, alpha: number];
type Coat = readonly [paint: Paint, material: Material];

export interface Theme {
  readonly id: string;
  /** The light and the air: the game gives it to the look of its scene. */
  readonly mood: Mood;
  /** What was built after this year gives its place to a house of the time. */
  readonly year: number;
  /** Only the windows with a light are drawn from afar. */
  readonly night: boolean;
  readonly road: { readonly coat: Coat; readonly pavement: Coat; readonly line: Paint | null; readonly glow: number;
    /** Two colours along both edges of the road, in place of a line. */
    readonly kerbs?: readonly [Paint, Paint];
    /** Stones near the eye, each with its tone. */
    readonly setts?: boolean;
    /** A wet road shows what shines, upside down: how much of the road hides it, from 0 to 1. Null: a dry road. */
    readonly wet: number | null };
  /** Paints of what no town has: sand, sea, rock. A place outside of a town says which names it needs. */
  readonly nature?: Readonly<Record<string, Paint>>;
  readonly walls: readonly Paint[];
  readonly wall: Material;
  readonly trim: Paint;
  readonly glass: readonly Paint[];
  readonly frame: Paint;
  readonly rail: Paint;
  readonly roof: { readonly paints: readonly Paint[]; readonly material: Material; readonly high: number; readonly inset: number };
  /** Metres: a storey, the ground floor, from one window to the next, width and height of a window, how deep it is set. */
  readonly house: { readonly storey: number; readonly ground: number; readonly bay: number; readonly window: readonly [number, number]; readonly deep: number;
    /** Storeys that a later age has put on top, set back: how many at most. */
    readonly added: number };
  readonly lit: { readonly share: number; readonly glow: number; readonly paints: readonly Paint[]; readonly shops: number };
  readonly shops: { readonly paints: readonly Paint[]; readonly awnings: number; readonly stripes: readonly Paint[] };
  readonly signs: { readonly paints: readonly Paint[]; readonly glow: number;
    /** Signs that stand out over the pavement, for each front of 13 metres, and light under the balconies. */
    readonly hanging: boolean; readonly words: Readonly<Record<Language, readonly string[]>> };
  readonly lamp: Lamp;
  readonly barrier: Barrier;
  readonly person: Person;
  readonly crowd: { readonly density: number; readonly paints: readonly Paint[] };
  readonly extras: readonly Extra[];
  /** Soft clouds over the horizon: their colour, and how strong each lump is. */
  readonly clouds?: { readonly paint: Paint; readonly strength: number };
  /** What is in the sky, once for the whole city. `middle` is the one of the circuit. */
  readonly sky?: (m: Mason, middle: V, glows?: Glow[]) => void;
  /** A town as one sees it today: open shops, shade under the balconies, chimneys. */
  readonly real?: boolean;
  /** What goes with the eye, drawn in each frame: `AIR` triangles at most. */
  readonly air?: (r3: Renderer3D, eye: { readonly x: number; readonly z: number }, s: number, at: (s: number, d: number, y: number) => V) => void;
  /** What the simplest drawing has in place of the haze of the mood: a colour of the screen, from one distance to another. */
  readonly fog?: { readonly near: number; readonly far: number; readonly color: Color };
}
