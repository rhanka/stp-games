/** The board of the mill in 3D: the same slab, with a stud of brass at each point. */
import type { BoardTones } from '../../boards/types';
import { drawSlab } from '../../boards/view3d';
import { columnX, rowZ } from '../../gl3d/board/board';
import { WOODS } from '../../gl3d/places/table';
import type { Renderer3D } from '../../gl3d/types';
import { LINES, POINTS, SIZE } from './rules';
import { CUT, STONE } from './view';

export function drawSolid(r3: Renderer3D, rim: number, tones?: BoardTones): void {
  drawSlab(r3, SIZE, rim, tones?.slab.color ?? STONE, tones?.slab.material ?? 'matte');
  const cut = tones?.line.color ?? CUT;
  const xOf = (cell: number) => columnX(SIZE, cell % SIZE.columns);
  const zOf = (cell: number) => rowZ(SIZE, Math.floor(cell / SIZE.columns));
  r3.push();
  r3.material(tones?.line.material ?? 'matte');
  for (const [from, , to] of LINES) {
    const [a, b] = [POINTS[from], POINTS[to]];
    const [wide, deep] = [Math.abs(xOf(a) - xOf(b)), Math.abs(zOf(a) - zOf(b))];
    r3.box((xOf(a) + xOf(b)) / 2, 0, (zOf(a) + zOf(b)) / 2, wide + 0.07, 0.01, deep + 0.07, cut);
  }
  for (const cell of POINTS) {
    r3.cylinder(xOf(cell), 0, zOf(cell), 0.17, 0.014, cut);
    r3.cylinder(xOf(cell), 0.002, zOf(cell), 0.1, 0.014, tones?.slab.color ?? WOODS.brass);
  }
  r3.pop();
}
