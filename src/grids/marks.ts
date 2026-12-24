/** The marks of a grid, the same in every game: the cell under the finger, those of a hint, those that cannot stay so. Each has its own shape. */
import { roundOf } from '../gl/options';
import type { Color, Renderer } from '../gl/types';
import { drawMarkBox, woodsOf } from '../gl/wood';
import { SIGNAL } from '../gl3d/places/table';
import type { Renderer3D } from '../gl3d/types';
import type { Sheet } from './game';
import { cellRect } from './layout';
import type { Puzzle } from './logic';

const DARK: Color = [0.12, 0.08, 0.07, 1];
export const WRONG: Color = [0.86, 0.13, 0.08, 1];
const LIGHT: Color = [1, 0.96, 0.86, 1];

/** Four bars around a place, whose outside is `width` x `depth`. */
export function solidFrame(r3: Renderer3D, x: number, y: number, z: number, width: number, depth: number, thick: number, color: Color, tall = 0.05): void {
  for (const way of [-1, 1]) {
    r3.box(x, y + tall / 2, z + way * (depth - thick) / 2, width, tall, thick, color, 0);
    r3.box(x + way * (width - thick) / 2, y + tall / 2, z, thick, tall, depth - 2 * thick, color, 0);
  }
}

/** `heightOf`: of what stands on a cell. `cursor`: -1 for a game that shows it in its own way. */
export function drawSolidMarks<P extends Puzzle>(r3: Renderer3D, { board, cursor: at, hint, wrong, finish, puzzle: { columns } }: Sheet<P>, heightOf: (at: number) => number, cursor = at): void {
  if (finish >= 0) return;
  const place = (at: number, draw: (x: number, y: number, z: number) => void) => draw(board.x(at % columns), heightOf(at), board.z(Math.floor(at / columns)));
  r3.push();
  r3.material('matte');
  r3.glow(0.35);
  // Corners for what shows it, a whole frame for what changes.
  hint?.why?.forEach((at) => place(at, (x, y, z) => {
    for (const across of [-1, 1]) for (const down of [-1, 1]) {
      r3.box(x + across * 0.34, y + 0.03, z + down * 0.45, 0.24, 0.06, 0.08, LIGHT, 0);
      r3.box(x + across * 0.45, y + 0.03, z + down * 0.34, 0.08, 0.06, 0.24, LIGHT, 0);
    }
  }));
  hint?.cells.forEach(({ at }) => place(at, (x, y, z) => {
    solidFrame(r3, x, y, z, 0.98, 0.98, 0.14, DARK, 0.04);
    solidFrame(r3, x, y, z, 0.94, 0.94, 0.08, SIGNAL, 0.06);
  }));
  wrong?.cells?.forEach((at) => place(at, (x, y, z) => {
    solidFrame(r3, x, y, z, 0.98, 0.98, 0.16, LIGHT, 0.04);
    solidFrame(r3, x, y, z, 0.95, 0.95, 0.09, WRONG, 0.06);
  }));
  if (cursor >= 0) place(cursor, (x, y, z) => {
    solidFrame(r3, x, y, z, 1.04, 1.04, 0.16, DARK, 0.06);
    solidFrame(r3, x, y, z, 1, 1, 0.09, SIGNAL, 0.09);
  });
  r3.pop();
}

export function drawFlatMarks<P extends Puzzle>(r: Renderer, { board, cursor: at, hint, wrong, finish }: Sheet<P>, cursor = at): void {
  if (finish >= 0) return;
  const { mark, markRim } = woodsOf(r.theme);
  hint?.why?.forEach((at) => {
    const { x, y, width: s } = cellRect(board, at);
    const reach = s * 0.26;
    for (const [px, py, across, down] of [[x + 2, y + 2, 1, 1], [x + s - 2, y + 2, -1, 1], [x + 2, y + s - 2, 1, -1], [x + s - 2, y + s - 2, -1, -1]]) {
      for (const [wide, color] of [[5, markRim], [2.6, LIGHT]] as const) {
        r.line(px, py, px + across * reach, py, wide, color);
        r.line(px, py, px, py + down * reach, wide, color);
      }
    }
  });
  hint?.cells.forEach(({ at }) => {
    const { x, y, width: s } = cellRect(board, at);
    r.rect(x + 0.5, y + 0.5, s - 1, s - 1, markRim, roundOf(4, 4));
    r.rect(x + 1.5, y + 1.5, s - 3, s - 3, mark, roundOf(3, 2.2));
  });
  wrong?.cells?.forEach((at) => {
    const { x, y, width: s } = cellRect(board, at);
    r.rect(x + 0.5, y + 0.5, s - 1, s - 1, LIGHT, roundOf(4, 4.5));
    r.rect(x + 1.5, y + 1.5, s - 3, s - 3, WRONG, roundOf(3, 2.6));
  });
  if (cursor >= 0) {
    const { x, y, width: s } = cellRect(board, cursor);
    drawMarkBox(r, x + 1, y + 1, s - 2, s - 2, 5);
  }
}
