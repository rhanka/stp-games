/**
 * What a table adds to the flat view: its colours, the picture of its floor and what moves on it. A table without one gets the plain one, so
 * that it can be played before anybody draws it. Places in units of the table. See section 3.3 of docs/PINBALL.md.
 */
import type { Color } from '../../gl/types';
import { Painter } from './kit';
import type { Flipper } from './physics';
import type { TableView } from './scenes/types';
import type { Place } from './tables/types';

/** Draws in units of the table. */
export interface Brush {
  disc(x: number, z: number, radius: number, color: Color, stroke?: number): void;
  line(x1: number, z1: number, x2: number, z2: number, width: number, color: Color): void;
  /** Convex. */
  poly(points: readonly number[], color: Color): void;
  /** As in src/gl/color.ts, but written in the same arrays at each frame: for the colours that change. */
  mix(from: Color, to: Color, amount: number): Color;
  withAlpha(color: Color, alpha: number): Color;
}
/** Keeps the shapes that a table paints on its floor in 3D, for the flat view: made once, then drawn with each frame. */
class Tracer extends Painter {
  readonly shapes: { readonly points: readonly number[]; readonly color: Color }[] = [];
  override rise() {}
  override fill(corners: readonly Place[], color: Color) {
    this.shapes.push({ points: corners.flat(), color });
  }
}
/** The same picture as in 3D, without its smallest things. Every shape must be convex. */
export function traced(paint: (p: Painter) => void): (b: Brush) => void {
  const p = new Tracer(2);
  paint(p);
  return (b) => {
    for (const { points, color } of p.shapes) b.poly(points, color);
  };
}
const corner: number[] = [];
/** A convex shape that stands somewhere, turned clockwise: its corners are to the right and up of its foot. */
export function shape(b: Brush, x: number, z: number, angle: number, corners: readonly number[], color: Color) {
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  corner.length = corners.length;
  for (let i = 0; i < corners.length; i += 2) {
    corner[i] = x + corners[i] * c + corners[i + 1] * s;
    corner[i + 1] = z + corners[i] * s - corners[i + 1] * c;
  }
  b.poly(corner, color);
}
/** A brush that puts what it draws somewhere, wider and taller, turned: `placing()(b, x, z, wide, tall, turn).poly(…)`. One for all, so that a frame makes nothing. */
export function placing() {
  const corners: number[] = [];
  let [b, x, z, wide, tall, s, c] = [undefined as unknown as Brush, 0, 0, 1, 1, 0, 1];
  const placed = {
    poly(points: readonly number[], color: Color) {
      corners.length = points.length;
      for (let i = 0; i < points.length; i += 2) {
        const across = points[i] * wide;
        const down = points[i + 1] * tall;
        corners[i] = x + across * c - down * s;
        corners[i + 1] = z + across * s + down * c;
      }
      b.poly(corners, color);
    },
  } as Brush;
  return (brush: Brush, atX: number, atZ: number, w = 1, t = w, turn = 0): Brush => {
    b = brush;
    x = atX;
    z = atZ;
    wide = w;
    tall = t;
    s = Math.sin(turn);
    c = Math.cos(turn);
    return placed;
  };
}
/** Tools that a table uses to draw its flat view, passed by the late file so they stay out of the main script. */
export interface FlatTools {
  readonly traced: typeof traced;
  readonly shape: typeof shape;
  readonly placing: typeof placing;
}
export const FLAT_TOOLS: FlatTools = { traced, shape, placing };
/** What moves in the picture of a table, with the moments of the view in 3D: `told` is in seconds, and -1 before. */
export interface FlatView extends Pick<TableView, 'time' | 'pace' | 'ball' | 'balls' | 'step' | 'since' | 'told' | 'on' | 'age' | 'left' | 'riding'> {
  reached?: TableView['reached'];
  /** 1 when the part has just been hit, then down to 0. */
  hit(id: string): number;
  /** The room is beside the table, and not over the arch. */
  wide: boolean;
  /** Place of the thing that carries the ball, from 0 at the start of its rail to 1 at its end. */
  carrier: number;
}
export interface FlatTable {
  /** Beyond the arch, around the cabinet, floor. */
  far: Color;
  around: Color;
  floor: Color;
  /** Dark line around the flat shapes. */
  ink: Color;
  frame: Color;
  trim: Color;
  shoulder: Color;
  wall: Color;
  target: Color;
  drop: Color;
  door: Color;
  bumper: Color;
  bumperTop: Color;
  sling: Color;
  flipper: Color;
  band: Color;
  ramp: Color;
  wire: Color;
  hole: Color;
  spot: Color;
  zone: Color;
  trail: Color;
  /** A ride whose place `carrier` follows, and the seconds that the thing needs to come back empty. */
  carries?: { readonly rail: string; readonly back: number };
  /** A ride that goes inside something: its ball is not seen. */
  inside?: string;
  /** Strips along a ramp, in the place of its colour, and the light of each one: 1 for all of it. */
  stripes?: { readonly colors: readonly Color[]; share(view: FlatView, strip: number): number };
  /** Its spinner is engraved or modelled below the ball by the table. */
  floorSpinners?: boolean;
  /** A flipper of the table's own, in the place of the plain one. */
  paddle?(b: Brush, f: Flipper): void;
  /** Beyond the arch: never over the floor. */
  behind?(b: Brush, view: FlatView): void;
  /** Painted on the floor. */
  ground?(b: Brush, view?: FlatView): void;
  /** Over the parts, under the ball: what is lower than a ball on the floor, or stands where none goes. */
  things?(b: Brush, view: FlatView): void;
  /** Higher than a ball on the floor: over it, and under one that is carried. `over.test.ts` compares with the bodies. */
  over?(b: Brush, view: FlatView): void;
  /** Draws a rail with its own combination of deck and wires. True when it was drawn. */
  drawRail?(b: Brush, id: string): boolean;
  /** Carriers and their cues above the fixed rails and below the riding ball. */
  carriers?(b: Brush, view: FlatView): void;
  /** Over the ball that comes down a ramp. */
  roofs?(b: Brush, view: FlatView): void;
}
