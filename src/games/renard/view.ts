/** The board of the fox in 2D: a cross of dark planks laid on the snow, a hollow at each place, and the paths between them. */
import type { Layout } from '../../boards/types';
import { centreOf } from '../../boards/view';
import { hex } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Renderer } from '../../gl/types';
import { PLACES, SIZE, isPlace } from './rules';

export const PLANK = hex(0x4c3a38);
export const EDGE = hex(0x2e2020);
export const PATH = hex(0xb9a48e);
export const HOLLOW = hex(0x2a1f20);

/** Each path once: from a place to the next one on its right, and to the one below. */
export const PATHS: readonly (readonly [number, number])[] = PLACES.flatMap((cell) =>
  [cell % 7 < 6 ? cell + 1 : -1, cell + 7].filter(isPlace).map((next) => [cell, next] as const));

export function drawFlat(r: Renderer, layout: Layout): void {
  const { cell } = layout;
  const [x, y] = [layout.x + 3 * cell, layout.y + 3 * cell];
  for (const [more, down, color] of [[9, 5, [0, 0, 0, 0.25]], [9, 0, EDGE], [0, 0, PLANK]] as const) {
    for (const [wide, high] of [[3, 7], [7, 3]]) {
      const [width, height] = [wide * cell + 2 * more, high * cell + 2 * more];
      r.rect(x - width / 2, y - height / 2 + down, width, height, color, roundOf(more ? 10 : 4));
    }
  }
  for (const [from, to] of PATHS) {
    const [a, b] = [centreOf(SIZE, layout, from), centreOf(SIZE, layout, to)];
    r.line(a.x, a.y, b.x, b.y, 3, PATH);
  }
  for (const place of PLACES) {
    const at = centreOf(SIZE, layout, place);
    r.circle(at.x, at.y, 8, PATH);
    r.circle(at.x, at.y, 5.5, HOLLOW);
  }
}
