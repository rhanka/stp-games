/** Figures written as data: one list of parts, seen from above in 2D and with volumes in 3D. */
import type { Color } from '../../gl/types';
import { plate, type Mesh, type Point2 } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import type { Figure, FigureColors, Pen, Pose } from './cast';

/** Distances are in cells: to the right, ahead, then up. */
interface Common {
  paint: string;
  /** Drawn on both sides. */
  both?: boolean;
  /** Its own light, from 0 to 1, in 3D. */
  glow?: number;
  /** Seen only in one of the views: a detail that lies over or under the others. */
  only?: 'flat' | 'solid';
  /** Only when this is so: awake or asleep, whole or curled. */
  when?: 'awake' | 'asleep' | 'whole' | 'curled';
}
export interface Ball extends Common { ball: readonly [right: number, ahead: number, up: number]; size: readonly [wide: number, long: number, high: number] }
/** A thin part held at one place, which it turns and lifts around. Its outline is convex, for its right side. */
export interface Fin extends Common {
  fin: readonly Point2[];
  at: readonly [right: number, ahead: number, up: number];
  /** Of the spread fin: 0 straight aside, more turns it ahead. Then, when it is folded. */
  angle?: number;
  folded?: number;
  /** How far it lifts: at rest, with each beat, and when it is folded. */
  lift?: readonly [rest: number, beat: number, folded: number];
  /** How far each beat turns it. */
  sway?: number;
  /** Colour of a fine edge all around. */
  edge?: string;
}
export type Part = Ball | Fin;

/** Narrow where it is held, round at its end: 1 long and 1 wide. */
export const blade = (length: number, width: number, full = 1.7): Point2[] => [1, -1].flatMap((side) => Array.from({ length: 8 }, (_, i): Point2 => {
  const t = (1 - side * Math.cos((i / 8) * Math.PI)) / 2;
  return [t * length, (side * Math.sin(Math.PI * t ** full) ** 0.8 * width) / 2];
}));

const EDGE = 0.011;
const THICK = 0.012;
/** Worked out once: the edge of each fin in 2D, and the place of its points in the picture being drawn. `Pen` keeps none of them. */
const edges = new Map<readonly Point2[], Point2[]>();
const placed = new Map<readonly Point2[], [number, number][]>();
const once = <T>(known: Map<readonly Point2[], T>, points: readonly Point2[], make: () => T): T => {
  let made = known.get(points);
  if (made === undefined) known.set(points, (made = make()));
  return made;
};
const meshes = new Map<readonly Point2[], [Mesh, Mesh]>();
/** The same outline, wider all around. */
function wider(points: readonly Point2[], by: number): Point2[] {
  const middle = [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
  return points.map(([x, y]) => {
    const far = Math.hypot(x - middle[0], y - middle[1]);
    return [x + ((x - middle[0]) / far) * by, y + ((y - middle[1]) / far) * by];
  });
}

type Any = Pose & { awake?: boolean; curled?: boolean };
const shown = ({ when }: Part, { awake, curled }: Any) =>
  !when || (when === 'awake' ? awake !== false : when === 'asleep' ? awake === false : when === 'curled' ? curled === true : curled !== true);

export function figureOf<P extends Pose>(parts: readonly Part[], colorsOf: (colors: FigureColors, pose: P) => Record<string, Color>): Figure<P> {
  const turned = ({ angle = 0, folded = angle, sway = 0 }: Fin, { open, beat }: Pose) => folded + (angle - folded) * open + sway * beat;
  const lifted = ({ lift: [rest, beat, folded] = [0, 0, 0] }: Fin, pose: Pose) => folded + (rest - folded) * pose.open + beat * pose.beat * pose.open;
  return {
    flat(pen: Pen, colors, pose) {
      const paints = colorsOf(colors, pose);
      for (const part of parts) {
        if (part.only === 'solid' || !shown(part, pose)) continue;
        for (const side of part.both ? [-1, 1] : [1]) {
          if ('ball' in part) {
            pen.oval(side * part.ball[0], part.ball[1], part.size[0], part.size[1], paints[part.paint]);
            continue;
          }
          const [turn, narrow] = [turned(part, pose), side * Math.cos(lifted(part, pose))];
          const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
          const put = (points: readonly Point2[], color: Color) => {
            const at = once(placed, points, () => points.map((): [number, number] => [0, 0]));
            for (let i = 0; i < points.length; i++) {
              const [u, v] = points[i];
              at[i][0] = side * part.at[0] + (u * cos - v * sin) * narrow;
              at[i][1] = part.at[1] + u * sin + v * cos;
            }
            pen.poly(at, color);
          };
          if (part.edge) put(once(edges, part.fin, () => wider(part.fin, EDGE)), paints[part.edge]);
          put(part.fin, paints[part.paint]);
        }
      }
    },
    solid(r3: Renderer3D, colors, pose) {
      const paints = colorsOf(colors, pose);
      for (const part of parts) {
        if (part.only === 'flat' || !shown(part, pose)) continue;
        for (const side of part.both ? [-1, 1] : [1]) {
          r3.push();
          r3.glow(part.glow ?? 0);
          if ('ball' in part) {
            const [right, ahead, up] = part.ball;
            r3.translate(side * right, up, -ahead);
            r3.scale(part.size[0], part.size[2], part.size[1]);
            r3.sphere(0, 0, 0, 1, paints[part.paint]);
          } else {
            let pair = meshes.get(part.fin);
            if (!pair) meshes.set(part.fin, (pair = [plate(part.fin, THICK, THICK / 4), plate(wider(part.fin, EDGE), THICK * 0.6, THICK / 5)]));
            r3.translate(side * part.at[0], part.at[2], -part.at[1]);
            r3.rotateZ(side * lifted(part, pose));
            // The left side is the right one turned over: a thin plate looks the same from both of its faces.
            if (side < 0) r3.rotateZ(Math.PI);
            r3.rotateY(turned(part, pose));
            r3.rotateX(-Math.PI / 2);
            r3.mesh(pair[0], 0, 0, 0, paints[part.paint]);
            r3.glow(0.55);
            if (part.edge) r3.mesh(pair[1], 0, 0, side < 0 ? THICK / 2 : -THICK / 2, paints[part.edge]);
          }
          r3.pop();
        }
      }
    },
  };
}
