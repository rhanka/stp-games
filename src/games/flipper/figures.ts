/** Figures drawn by hand, kept as letters by docs/design/pinball/figures.mjs: flat ones for a painter, or outlines to cut in clay or in wood. */
import type { Color } from '../../gl/types';
import { type Point2, triangulate } from '../../gl3d/faces';
import { type Painter, times } from './kit';
import type { Place } from './tables/types';

export type At = (x: number, z: number) => Place;
/** Its feet at 0, z down. The faces are triangles, for any brush. */
export const cut = (corners: readonly Place[]) => {
  const area = corners.reduce((sum, [a, b], i) => sum + a * corners[(i + 1) % corners.length][1] - b * corners[(i + 1) % corners.length][0], 0);
  const outline: readonly Point2[] = area > 0 ? corners : [...corners].reverse();
  return { outline: outline as readonly Place[], faces: triangulate(outline).map((face) => face.map((i) => outline[i] as Place)) };
};
export type Figure = readonly (ReturnType<typeof cut> & { readonly color: Color })[];
/** `colors`: by the first letter of each shape. */
export const figureOf = (letters: string, colors: Readonly<Record<string, Color>>): Figure => letters.split(' ').map((shape) => ({
  color: colors[shape[0]], ...cut(times((shape.length - 1) / 2, (i): Place => [(shape.charCodeAt(2 * i + 1) - 80) / 20, (80 - shape.charCodeAt(2 * i + 2)) / 20])),
}));
export const paintAll = (p: Painter, figure: Figure, at: At, color?: Color) => {
  for (const shape of figure) for (const face of shape.faces) p.fill(face.map(([x, z]) => at(x, z)), color ?? shape.color);
};
