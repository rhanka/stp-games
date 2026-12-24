/** The board of the fox in 3D: two crossed floors of planks, and a hollow ringed with light wood at each place. */
import { TABLE_TOP, columnX, rowZ } from '../../gl3d/board/board';
import type { Renderer3D } from '../../gl3d/types';
import { PLACES, SIZE } from './rules';
import { EDGE, HOLLOW, PATH, PATHS, PLANK } from './view';

export function drawSolid(r3: Renderer3D, rim: number): void {
  const xOf = (cell: number) => columnX(SIZE, cell % 7);
  const zOf = (cell: number) => rowZ(SIZE, Math.floor(cell / 7));
  r3.push();
  r3.material('wood', 5);
  for (const [wide, deep, low] of [[3, 7, 0], [7, 3, 0.004]]) r3.box(0, (TABLE_TOP - 0.05) / 2 - low, 0, wide + 2 * rim, -TABLE_TOP - 0.05, deep + 2 * rim, EDGE, 0.05);
  for (let row = 0; row < 7; row++) {
    const wide = row > 1 && row < 5 ? 7 : 3;
    r3.material('wood', 3 + 7 * row);
    r3.box(0, -0.04, row - 3, wide, 0.08, 0.985, PLANK, 0.02);
  }
  r3.material('matte');
  for (const [from, to] of PATHS) r3.box((xOf(from) + xOf(to)) / 2, 0, (zOf(from) + zOf(to)) / 2, to - from === 1 ? 1 : 0.07, 0.01, to - from === 1 ? 0.07 : 1, PATH, 0);
  for (const cell of PLACES) {
    r3.cylinder(xOf(cell), 0, zOf(cell), 0.18, 0.014, PATH);
    r3.cylinder(xOf(cell), 0.002, zOf(cell), 0.125, 0.014, HOLLOW);
  }
  r3.pop();
}
