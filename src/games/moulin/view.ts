/** The board of the mill in 2D: a slab of grey stone, its lines cut in it, and a hollow at each point. */
import type { Layout } from '../../boards/types';
import { centreOf, drawPanel } from '../../boards/view';
import type { Color, Renderer } from '../../gl/types';
import { LINES, POINTS, SIZE } from './rules';

/** Between the two sides: the light pieces and the dark ones both stand out on it. */
export const STONE: Color = [0.451, 0.435, 0.388, 1];
export const CUT: Color = [0.15, 0.12, 0.1, 1];
const LIGHT: Color = [1, 0.99, 0.94, 0.22];

export function drawFlat(r: Renderer, layout: Layout): void {
  drawPanel(r, SIZE, layout, STONE);
  for (const [color, down] of [[LIGHT, 1.6], [CUT, 0]] as const) {
    for (const [from, , to] of LINES) {
      const [a, b] = [centreOf(SIZE, layout, POINTS[from]), centreOf(SIZE, layout, POINTS[to])];
      r.line(a.x, a.y + down, b.x, b.y + down, 3, color);
    }
    for (const cell of POINTS) {
      const { x, y } = centreOf(SIZE, layout, cell);
      r.circle(x, y + down, 7, color);
    }
  }
}
